import { TrainingStyle, type TrainingExperience } from './types'
import { isRegressionFor } from './periodization'
import { MACHINE_VERSIONS } from './exercise-machine-versions'
import { exerciseAliasFor, plainNameKey, SEARCH_WORDS } from './exercise-aliases'

export type MovementPattern =
  | 'horizontal_push'
  | 'horizontal_pull'
  | 'vertical_push'
  | 'vertical_pull'
  | 'hip_hinge'
  | 'knee_dominant'
  | 'single_leg'
  | 'carry'
  | 'isolation_bicep'
  | 'isolation_tricep'
  | 'isolation_shoulder'
  // Upper-trap work (shrugs) — scapular ELEVATION, which is functionally a
  // pulling movement. Split out of 'isolation_shoulder', where it sat
  // alongside lateral raises and let a shrug fill a push day's shoulder
  // accessory slot: measured, 31 of 59 shrug placements landed on a pressing
  // day. The file already knew the tag was wrong — load-prescription.ts's
  // categorize() has carried a name-matched `shrug` special case, and a
  // comment explaining it, for as long as both have shared this pattern
  // ("shrugs track deadlift; lateral raises track bench"). That workaround
  // fixed the WEIGHT and never the placement.
  | 'isolation_trap'
  | 'isolation_quad'
  | 'isolation_hamstring'
  | 'isolation_calf'
  // Hip abduction and adduction (the lead's QA walker, 11 Dec 2026): the two machines were tagged 'hip_hinge', so a
  // groin machine counted as the week's hinge and was offered as a swap for a Cable Pull-Through ahead of an RDL.
  // Neither is a hinge: the hip moves sideways, not through flexion and extension.
  | 'isolation_hip'
  | 'cardio'
  | 'core'
  | 'activation'

/**
 * DEFINITION — angle_vector tracks TORSO ORIENTATION, not the implement's
 * literal path through the room. 'horizontal' = torso lying flat/prone
 * (flat bench, push-ups). 'diagonal' = torso pitched ~30-60° from vertical
 * (incline press, a standing hip-hinge with real forward lean). 'vertical'
 * = torso upright/axial (overhead press, dips) OR, for floor-based work
 * with no meaningful torso angle at all (Glute Bridge), the direction the
 * load/hips travel instead — the same fallback dips/overhead-press use for
 * axial movement.
 *
 * The disambiguator that settles it: a flat bench press moves the bar
 * VERTICALLY in room coordinates, yet it's 'horizontal' — because the
 * torso is lying flat. Load path alone doesn't explain that; torso
 * orientation does, consistently, across every pressing entry in this
 * file. Applied to hip-hinge: any standing hinge with real forward lean
 * (Deadlifts, Trap Bar Deadlift, Romanian Deadlifts, Kettlebell Swing
 * Heavy) is 'diagonal', not 'vertical' — none of them have an upright
 * torso. Only Good Morning/Bodyweight Good Morning earn 'horizontal'
 * (explicit "torso parallel to floor" form cue). Glute Bridge stays
 * 'vertical' as the floor-based exception described above.
 */
export type AngleVector = 'horizontal' | 'vertical' | 'diagonal' | 'rotational' | 'anti_extension' | 'anti_rotation' | 'lateral' | 'none'

export type MechanicsTier = 'tier1_compound' | 'tier2_compound' | 'tier3_isolation' | 'cardio' | 'primer'

/**
 * How this exercise is actually dosed — distinct from movement_pattern
 * (which describes the MOVEMENT, not the unit it's prescribed in). Two
 * exercises can share a movement_pattern (Farmer Squat Hold and Farmer's
 * Walk are both 'carry') while needing entirely different units (a hold has
 * no distance; a walk has no meaningful "30-45s" — it just walks until the
 * distance is covered). Getting this wrong is how an isometric hold ends up
 * prescribed in meters and a dynamic ab exercise ends up prescribed as a
 * timed hold — both real bugs an LLM coach review caught.
 *
 *  - 'reps'          strength/isolation work: N sets x rep range
 *  - 'time'          isometric/controlled-continuous holds: N sets x duration
 *  - 'distance_load' loaded carries: N sets x distance, with an explicit kg load
 *  - 'intervals'     conditioning modalities: rounds x work:rest, never a rep count
 *  - 'steady_state'  continuous machine cardio: one unbroken block, no rounds and
 *                    no rest — added after Elliptical was found sharing 'intervals'
 *                    despite having no interval structure at all (no rounds, no
 *                    work:rest split); see fixedUnitPrescription's 'steady_state'
 *                    case for how its single duration is sized.
 */
export type PrescriptionType = 'reps' | 'time' | 'distance_load' | 'intervals' | 'steady_state'

/**
 * A hard capability gate distinct from SKILL_DEMAND's generic ceiling
 * (experience-config.ts). SKILL_DEMAND's 3-level 'low'/'moderate'/'high'
 * ceiling can't express "novice ceiling is 'high', but Archer Push-Ups and
 * Pistol Squats — both genuinely 'high' — still shouldn't reach a novice."
 * capability_requirement is a specific minimum tier per exercise, checked in
 * addition to (not instead of) the general skill-demand ceiling, with a
 * named regression so a beginner/novice below the gate has somewhere to
 * land instead of the pattern just disappearing. An LLM coach review caught
 * this directly: a novice handed 5-7 sets of unassisted pull-ups, archer
 * push-ups, and pistol squats, none of which most novices can perform for a
 * single clean rep.
 */
export interface CapabilityRequirement {
  minExperience: TrainingExperience
  /** The exercise name selection should substitute for anyone below minExperience. */
  regression: string
}

export interface ExerciseEntry {
  name: string
  /**
   * Stable identity key for logging and history (C0 Part 2). Every log row
   * carries this so a future rename of `name` can't sever a trainee's
   * history (discovery landmine L7). Always the slug of the name at the time
   * the entry was added — verified collision-free across the database; if a
   * future entry's slug collides, hand-dedupe it here (the literal wins over
   * the slugifier, which is why these are written out rather than computed).
   */
  id: string
  movement_pattern: MovementPattern
  mechanics_tier: MechanicsTier
  prescription_type: PrescriptionType
  angle_vector: AngleVector
  primary_muscles: string[]
  /**
   * Muscles that do real assisting or stabilising work and are NOT already
   * in `primary_muscles` — display only (the muscle map's paler tint and its
   * "Also:" line); no volume count, plan rule or prescription reads it. Absent
   * means there is nothing honest to add (a bench press's whole prime-mover
   * set is already primary), never "unknown". Spelled from the same
   * vocabulary as `primary_muscles`; `test:exercise-demo` holds both.
   */
  secondary_muscles?: string[]
  equipment: string[]
  /**
   * When true, `equipment` lists INTERCHANGEABLE implements — having any
   * ONE of them is enough (T-Bar Rows: "straddle bar or use landmine").
   * Absent/false (the default, and every entry's historical behaviour)
   * means every listed item is required together (Barbell Bench Press
   * genuinely needs both a barbell AND a bench). Getting this wrong in
   * either direction is real: treating an AND entry as OR would offer
   * Barbell Bench Press to someone with a bench and no barbell; treating
   * an OR entry as AND (the bug this field fixes) hides Goblet Squats from
   * anyone who owns a kettlebell but not a dumbbell. Read by
   * isEquipmentAllowed/stageEquipmentFilter (exercise-plan.ts), nowhere
   * else — every other equipment check goes through those two.
   */
  equipment_alternatives?: boolean
  joint_stress: 'low' | 'moderate' | 'high'
  form_cues: string[]
  coach_note_swap?: string
  /**
   * The note above is written FOR SOMEONE WITH THAT INJURY ("after a sprain", "a tennis-elbow tendon", "back pain").
   * Shown as a reason only when one of this exercise's joints is on the person's injuries list (why-in-plan.ts); a
   * catalogue field, not a word list, because a regex missed "tendon" and "stops hurting" (the lead's review, 3 Dec 2026).
   */
  coach_note_for_injury?: true
  /**
   * Which joints this movement LOADS — i.e. participates. This is an
   * anatomical fact, not a safety verdict.
   *
   * It used to be both: the injury filter excluded anything whose
   * loads_joints matched an injured joint, which conflated "this joint
   * participates" with "this is dangerous for that injury." They are
   * different questions, and conflating them made the filter blunt enough
   * to remove rotator-cuff REHAB movements from a user with a rotator-cuff
   * injury (Band Pull-Aparts, Wall Slides, Prone Y-T Raises...). See
   * contraindicated_joints / indicated_joints below for the split.
   */
  loads_joints: string[]
  /**
   * Joints for which this movement is genuinely CONTRAINDICATED when
   * injured — the filter's real input. Absent means "same as loads_joints,"
   * which preserves the historical behaviour for every entry that hasn't
   * been explicitly reviewed, so this split is additive rather than a
   * silent relaxation of every exercise at once.
   *
   * An explicit empty array means "participates, but safe to keep" — use it
   * for movements where the joint is along for the ride rather than under
   * load through range.
   */
  contraindicated_joints?: string[]
  /**
   * Joints for which this movement is actively INDICATED when injured —
   * the prep/rehab work a physio would prescribe FOR that joint. These are
   * not merely tolerated: the plan should deliberately include them when
   * the matching injury is present, which is the whole reason this is a
   * third state rather than a boolean.
   */
  indicated_joints?: string[]
  style_tags: TrainingStyle[]
  /** Hard experience gate + regression — see CapabilityRequirement. Absent means no gate beyond the generic SKILL_DEMAND ceiling. */
  capability_requirement?: CapabilityRequirement
  /**
   * How much weight this movement takes relative to a weighted PULL-UP, which
   * is the 1.0 baseline. Absent means 1.0.
   *
   * A dip is genuinely the stronger movement — a trainee adding 15kg to a
   * pull-up will usually manage more on the bars — and the upright,
   * tricep-emphasis dip sits between the two, because the triceps are the
   * limiter rather than the larger chest musculature. Ashley's ruling was to
   * take the real step up but stay well inside the safety ceiling rather than
   * matching the strength charts outright: these are estimates for someone
   * the app has never watched do a single rep, on a movement this very entry
   * marks joint_stress 'high' and loads_joints ['shoulder'].
   *
   * Only read alongside accepts_added_load; meaningless without it.
   */
  added_load_scale?: number
  /**
   * True when a trainee can hang real weight on this movement — a dip belt,
   * a dumbbell between the feet, a loaded backpack. Pull-ups, chin-ups and
   * dips are the whole set; everything else on the "bodyweight" list
   * progresses by LEVERAGE instead (a deficit push-up, a straighter hanging
   * leg raise), and an assisted pull-up loads the other way entirely.
   *
   * Exists to keep the tempo prescription honest. Tempo is the progression
   * lever for a lift with no weight to add — and for a chin-up that premise
   * is false. Showing no weight on a chin-up is a GAP IN THIS APP, not a
   * fact about the exercise, and prescribing a slow eccentric there would
   * paper over the gap rather than close it. See BACKLOG: the real fix is
   * prescribing the added load, which is its own round of work.
   */
  accepts_added_load?: boolean
  /**
   * (3 Nov 2026, docs/plans/variant-pricing.md) The share of its CATEGORY'S price this exercise takes, strictly
   * between 0 and 1: a lighter variant priced as a fraction of the lift its category stands for (a front squat at
   * 0.8 of the back squat). Applied to the estimate only, never to the person's own logged figure for this exercise,
   * and read through `variantPriceFraction`, which ignores anything outside (0, 1), so it can only ever lower a
   * number. Never on an isolation entry.
   */
  price_fraction?: number
  /**
   * (3 Nov 2026, her ruling "Searchable, log-only"; docs/plans/log-only-near-copies.md) A NEAR-COPY: the same lift as
   * `parent` with another grip, angle, stance, tempo or setup. Never prescribed, never offered as a swap or an addition;
   * found by the logging search and logged under its own name. Built from exercise-near-copies.ts, every other field
   * copied from the parent, and kept OUT of EXERCISE_DATABASE so no pool, rotation or shortlist can ever see one.
   */
  log_only?: boolean
  /**
   * The catalogue lift this one is a version of, by name: a near-copy (with `log_only`) or, since 4 Nov 2026 (her
   * ruling "Machines swappable only"), a MACHINE VERSION (without it), which a swap or an addition may choose and the
   * generator never does (exercise-machine-versions.ts).
   */
  parent?: string
  substitution_group: string
  unilateral: boolean
  avg_duration_seconds: number
  /**
   * Primer-tier only. What training pattern(s) this primer suits — read only
   * by selectExercisesForTrack's primer filter (exercise-plan.ts), matched
   * against a track's own primer_patterns. Deliberately NOT movement_pattern
   * itself: every primer's movement_pattern is 'activation' (see the type
   * comment on MovementPattern), and quality-score.ts's weekly pattern-
   * coverage checks (pushSets/pullSets/hasSquat/hasHinge, day-label-mismatch)
   * read movement_pattern directly — repurposing it here would make a 2x8
   * primer set silently count as real weekly pattern volume and could mask
   * genuine imbalance. This field is additive and has no other reader.
   */
  primer_pattern_affinity?: MovementPattern[]
  /**
   * True for an entry retired from new selection. The entry (and its
   * stable `id`) stays in the database on purpose — historical
   * exercise_set_logs rows and already-generated future mesocycle weeks
   * reference exercises by name/id as plain denormalized data, never a
   * foreign key, so removing the entry outright would silently degrade
   * metadata lookups (progression, load prescription, plate calculator)
   * for anything still pointing at it. `getConstrainedPool` and
   * `generateExercisePlan`'s pool-build both filter this out at the
   * source, so it never reaches a NEW plan; `getExerciseEntry`/
   * `getExerciseId` deliberately do NOT check it, so old references keep
   * resolving. Absent/false means active.
   */
  retired?: boolean
  /**
   * Present only for exercises loaded by REMOVING resistance rather than
   * adding it (an assisted pull-up machine's counterweight, a resistance
   * band). Getting stronger means this number goes DOWN, the opposite of
   * every other loaded exercise — see load-prescription.ts's
   * prescribeAssistance and AssistanceChip.tsx, which both key off this
   * field's presence to switch to the inverted-progress framing. 'kg' is
   * the only populated unit today (Pull-Ups (Assisted)'s machine
   * counterweight); 'band_tier' is reserved for a future band-resisted
   * exercise, ordered easiest-to-hardest in band_tiers.
   */
  assistance?: { unit: 'kg' | 'band_tier'; band_tiers?: string[] }
  /**
   * A YOUTUBE VIDEO ID — eleven characters, not a URL.
   *
   * Ashley, 5 Sep 2026, asking for demonstrations in the app: a muscle map on
   * every exercise, plus a video on the ones we have checked. An id rather
   * than a URL on purpose: a URL field can carry any host, and this one must
   * only ever reach the player embedded in ExerciseDetailDialog.
   *
   * ABSENT ON PURPOSE, NOT UNFINISHED. The "Watch demonstration" button
   * renders only where this is set, so an exercise without one shows no
   * control at all rather than a control that fails. VISION.md: "The app
   * never offers a style, a mode, or an audience it cannot genuinely serve
   * yet." Nothing anywhere requires a minimum count — an empty field across
   * the whole catalogue is a valid, honest state.
   *
   * FILLED BY A PERSON WHO WATCHED IT. A video teaches a lift correctly or it
   * teaches someone to hurt themselves, and that is not a judgement any
   * automated pass can make. Every id here means a human watched it through
   * and vouched for it. `demo_video_credit` names whose video it is, and is
   * shown beside the player — the app is borrowing this teaching, not
   * claiming it.
   */
  demo_video_id?: string
  /** Whose video it is — channel or coach name. Required wherever demo_video_id is set. */
  demo_video_credit?: string
  /**
   * A still or looping demonstration of the movement, as a FILENAME under
   * public/exercise-demos/ — never a URL.
   *
   * Ashley, 7 Sep 2026: "the anatomical body in the summary tab showing which
   * muscles are targeted are not at all what I had in mind. I asked for
   * exercise demos and more realistic images." Her ruling when the options
   * and their prices were put to her: wire it up ready, and decide on the set
   * separately. This is the socket; the images are a purchase.
   *
   * A FILENAME, AND SELF-HOSTED, for the reason the 5 Sep decision cited when
   * it chose a hand-rolled muscle map instead: the service worker never
   * caches anything cross-origin (public/sw.js:70), so an image fetched from
   * a vendor's CDN is a blank rectangle in a basement gym with no signal —
   * which is exactly where VISION says the app has to work. Served from our
   * own origin it lands in ASSET_CACHE on first view with no precache step
   * and no install bloat. A filename field cannot carry a host; a URL field
   * could, and would eventually.
   *
   * ABSENT ON PURPOSE, NOT UNFINISHED — same contract as demo_video_id above.
   * The image renders only where this is set. Zero of them across the whole
   * catalogue is a valid, honest state, and is the state on the day this
   * shipped.
   */
  demo_image?: string
  /** Whose artwork it is, where the licence asks for it. Shown beside the image. */
  demo_image_credit?: string
}

/** Kettlebell Deadlift's share of a barbell deadlift's price (batch 3, 10 Nov 2026). MEASURED: at 0.28 it lands at about
 * the goblet squat's weight (33 / 8 / 24 / 15 kg for four of the gate's people; the bell's 48 kg cap for a big lifter),
 * at or above the heavy swing (a slow grind takes more than a ballistic swing) and under the Romanian deadlift on the
 * body (64 / 16 / 48 / 28). */
const PRICE_FRACTION_KB_DEADLIFT = 0.28

export const EXERCISE_DATABASE: ExerciseEntry[] = [
  // HORIZONTAL PUSH
  {
    name: 'Barbell Bench Press',
    id: 'barbell-bench-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps'],
    equipment: ['barbell', 'bench'],
    joint_stress: 'moderate',
    form_cues: ['Retract shoulder blades', 'Arch upper back slightly', 'Drive feet into floor', 'Touch chest at nipple line', 'Press up and slightly back'],
    coach_note_swap: 'The king of pressing movements for raw chest strength.',
    loads_joints: ['shoulder', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    // MACHINE FLOOR (1 Sep 2026): busy-machine substitutes for a standard
    // commercial gym, added on Ashley's report of using whatever machine was
    // free and having nowhere to record it. Joint tags mirror the named
    // free-weight sibling and deviate only where the implement genuinely
    // differs — each deviation is commented at the field. Every entry is
    // gym-only by equipment (no home tier lists these implements), which is
    // also what keeps them out of the thin home-tier pools whose duration
    // budgets are tightest (see the depth-cost note above the preacher
    // curls).
    //
    // Guided bar, same joints as Barbell Bench Press — the bar path is
    // fixed, not the load. Tier 2: the smith version is the machine
    // regression of the free lift, like every other machine press here.
    name: 'Smith Machine Bench Press',
    id: 'smith-machine-bench-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps'],
    equipment: ['smith machine', 'bench'],
    joint_stress: 'moderate',
    form_cues: ['Set the bench so the bar meets mid-chest', 'Retract shoulder blades', 'Rotate the bar to unhook', 'Press straight up along the rails'],
    coach_note_swap: 'Barbell bench pattern on a guided bar — no spotter needed.',
    loads_joints: ['shoulder', 'wrist'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Dumbbell Bench Press',
    id: 'dumbbell-bench-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps'],
    equipment: ['dumbbells', 'bench'],
    joint_stress: 'low',
    form_cues: ['Keep elbows at 45 degrees', 'Lower until stretch in pecs', 'Press dumbbells together at top', 'Control the eccentric phase'],
    coach_note_swap: 'Greater range of motion than barbell with less shoulder stress.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  // ---------------------------------------------------------------------
  // Shoulder-friendly pressing and rowing variants.
  //
  // Added to close a real gap: the injury filter correctly rules out every
  // standard press and vertical pull for a shoulder injury, and the database
  // then had NO pressing variant left at all -- so a plan rebuilt around a
  // shoulder injury contained no upper-body pushing of any kind. That was a
  // content gap, not a filter gap.
  //
  // All of these LOAD the shoulder (they are pressing and rowing movements;
  // loads_joints says so honestly) but are not CONTRAINDICATED by it: the
  // floor limits the press before the deep-stretch position that impinges,
  // a neutral grip keeps the humerus out of internal rotation, the landmine
  // path stays in the scapular plane, and a chest-supported row removes the
  // torso swing. They are TOLERATED, not prescribed -- none is marked
  // indicated_joints, because unlike the band/scapular work these are not
  // rehab, they are ordinary training that happens to be gentler.
  //
  // This does not change the red-flag path: sharp/worsening/one-sided pain
  // still routes to a professional and never reaches exercise selection.
  // ---------------------------------------------------------------------
  {
    name: 'Barbell Floor Press',
    id: 'barbell-floor-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps', 'anterior deltoid'],
    equipment: ['barbell'],
    joint_stress: 'low',
    form_cues: ['Lie flat on the floor, knees bent', 'Lower until the upper arms touch down', 'Pause briefly, then press', 'The floor sets the depth'],
    coach_note_swap: 'The floor stops the press before the range that irritates most shoulders.',
    loads_joints: ['shoulder', 'wrist'],
    contraindicated_joints: ['wrist'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Dumbbell Floor Press',
    id: 'dumbbell-floor-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps', 'anterior deltoid'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: ['Lie flat on the floor, knees bent', 'Elbows tucked to about 45 degrees', 'Touch the upper arms down, pause, press', 'Keep the wrists stacked over the elbows'],
    coach_note_swap: 'Floor-limited range with a dumbbell path the shoulder can choose.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Neutral-Grip Dumbbell Press',
    id: 'neutral-grip-dumbbell-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps', 'anterior deltoid'],
    equipment: ['dumbbells', 'bench'],
    joint_stress: 'low',
    form_cues: ['Palms facing each other throughout', 'Elbows travel close to the ribs', 'Lower to a comfortable stretch, not the deepest one', 'Press without letting the palms rotate'],
    coach_note_swap: 'Palms-in keeps the shoulder out of the internally rotated position that pinches.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Landmine Press',
    id: 'landmine-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['anterior deltoid', 'chest', 'triceps'],
    secondary_muscles: ['core'],
    equipment: ['barbell'],
    joint_stress: 'low',
    form_cues: ['Press up and slightly forward, not straight overhead', 'Ribs down, do not arch to finish the rep', 'Follow the bar path the landmine gives you', 'Stop short of a hard lockout'],
    coach_note_swap: 'Presses in the scapular plane rather than straight overhead.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    style_tags: ['functional', 'combat', 'hybrid', 'bodybuilding'],
    substitution_group: 'overhead_press',
    unilateral: true,
    avg_duration_seconds: 40,
  },
  {
    name: 'Chest-Supported Row',
    id: 'chest-supported-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'mid traps', 'biceps'],
    secondary_muscles: ['rear deltoid', 'forearms'],
    equipment: ['dumbbells', 'incline bench'],
    joint_stress: 'low',
    form_cues: ['Chest stays on the pad the whole set', 'Lead with the elbows, not the hands', 'Squeeze the shoulder blades together at the top', 'No body English, the pad is there to stop it'],
    coach_note_swap: 'The pad removes torso swing, so the mid-back works and the shoulder is not stabilising a moving trunk.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Neutral-Grip Seated Cable Row',
    id: 'neutral-grip-seated-cable-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'mid traps', 'biceps'],
    secondary_muscles: ['rear deltoid', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Palms facing each other on the close handle', 'Sit tall, pull to the navel', 'Let the shoulder blades travel', 'Control the return rather than letting it snap out'],
    coach_note_swap: 'Neutral grip and a supported seated position, comfortable for most irritable shoulders.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Incline Dumbbell Press',
    id: 'incline-dumbbell-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['upper chest', 'anterior deltoid', 'triceps'],
    equipment: ['dumbbells', 'incline bench'],
    joint_stress: 'low',
    form_cues: ['Set bench to 30-45 degrees', 'Keep chest up', 'Lower to upper chest level', 'Drive through palms'],
    coach_note_swap: 'Targets the clavicular head of the pec for upper chest development.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Incline Machine Press',
    id: 'incline-machine-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['upper chest', 'anterior deltoid', 'triceps'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Adjust seat so handles align with upper chest', 'Press forward, not up', 'Squeeze at peak contraction'],
    coach_note_swap: 'Machine-guided path reduces stabilizer fatigue for pure pressing volume.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Cable Flyes',
    id: 'cable-flyes',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest'],
    secondary_muscles: ['anterior deltoid', 'biceps'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Slight bend in elbows', 'Arc hands together', 'Squeeze at midline', 'Control the stretch'],
    coach_note_swap: 'Constant tension through the full range targets the pec fibers directly.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'fly_isolation',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Pec Deck Machine',
    id: 'pec-deck-machine',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest'],
    secondary_muscles: ['anterior deltoid'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Sit with back flat against pad', 'Keep slight elbow bend', 'Squeeze pads together', 'Slow eccentric'],
    coach_note_swap: 'Guided isolation that removes coordination demands.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'fly_isolation',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix: Cable Flyes and Pec Deck Machine were each other's ONLY
  // swap option (both cable-station/machine-bound) -- a busy pec deck left
  // a busy cable stack as the sole alternative. Dumbbell Flyes is the
  // off-machine escape.
  {
    name: 'Dumbbell Flyes',
    id: 'dumbbell-flyes',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest'],
    secondary_muscles: ['anterior deltoid', 'biceps'],
    equipment: ['dumbbells', 'bench'],
    joint_stress: 'low',
    form_cues: ['Lie flat, slight bend in elbows', 'Lower until stretch in chest', 'Arc dumbbells together over chest', 'Control the descent'],
    coach_note_swap: 'Free-weight fly with a real stretch at the bottom — no machine or cable station needed.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'fly_isolation',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'Push-Ups',
    id: 'push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Hands shoulder-width', 'Body forms a straight line', 'Lower until chest near floor', 'Drive through palms'],
    coach_note_swap: 'Bodyweight pressing with natural scapular movement.',
    loads_joints: ['shoulder', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Incline Push-Ups',
    id: 'incline-push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Hands on a raised surface (bench, step, wall)', 'Body forms a straight line', 'Lower chest toward the surface', 'Drive back up'],
    coach_note_swap: 'The easier end of the push-up leverage ladder — reduces the fraction of bodyweight being pressed.',
    loads_joints: ['shoulder', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Deficit Push-Ups',
    id: 'deficit-push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Hands on blocks/steps for extra range', 'Lower chest below hand level', 'Body forms a straight line', 'Drive back up through full range'],
    coach_note_swap: 'Extends the range of motion on the same bodyweight leverage — more stimulus without adding load.',
    loads_joints: ['shoulder', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'novice', regression: 'Push-Ups' },
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'Archer Push-Ups',
    id: 'archer-push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Wide hand placement', 'Shift weight over one hand as you lower', 'Other arm stays straight out to the side', 'Push back to center'],
    coach_note_swap: 'Shifts most of the load to one arm — the far end of the push-up leverage ladder before a true one-arm push-up.',
    loads_joints: ['shoulder', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Push-Ups' },
    substitution_group: 'bench_press',
    unilateral: true,
    avg_duration_seconds: 35,
  },
  {
    name: 'Chest Dips',
    id: 'chest-dips',
    movement_pattern: 'horizontal_push',
    contraindicated_joints: ['elbow', 'shoulder'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lower chest', 'triceps', 'anterior deltoid'],
    equipment: ['dip bars'],
    joint_stress: 'high',
    form_cues: ['Lean forward 30 degrees', 'Lower until stretch in chest', 'Elbows flare slightly', 'Drive up powerfully'],
    coach_note_swap: 'Heavy loaded stretch on the lower pecs and triceps.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Tricep Dips' },
    added_load_scale: 1.4,
    accepts_added_load: true,
    substitution_group: 'dip',
    unilateral: false,
    avg_duration_seconds: 35,
  },

  // Swap-depth fix, and the one a real gym session found: a busy machine
  // sent the trainee looking for another machine that was physically in
  // front of her, and the app had no flat machine press at all. The
  // catalogue held Incline Machine Press and Pec Deck Machine but not the
  // most-used chest machine on any commercial floor. Name matters here
  // beyond labelling: categorize() (load-prescription.ts) matches
  // 'chest press' and anchors this to the BENCH standard — a machine named
  // e.g. "Seated Press" would miss every substring and fall through to the
  // pattern default instead.
  {
    name: 'Chest Press Machine',
    id: 'chest-press-machine',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: [
      'Set the seat so the handles sit level with mid-chest',
      'Shoulder blades stay back against the pad',
      'Press straight forward, not up',
      'Stop just short of locking the elbows',
    ],
    coach_note_swap: 'A fixed path lets you push close to failure without a spotter.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Cable Crossover',
    id: 'cable-crossover',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest'],
    secondary_muscles: ['anterior deltoid', 'biceps'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: [
      'Set both pulleys above shoulder height',
      'Keep a soft bend in the elbows and hold it',
      'Bring the hands together in front of the hips',
      'Resist the stretch on the way back',
    ],
    coach_note_swap: 'Cable tension stays on the chest exactly where a dumbbell fly goes slack.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'chest_fly',
    unilateral: false,
    avg_duration_seconds: 28,
  },

  // HORIZONTAL PULL
  {
    name: 'Barbell Rows',
    id: 'barbell-rows',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'erectors', 'forearms'],
    equipment: ['barbell'],
    joint_stress: 'moderate',
    form_cues: ['Hinge at hips 45 degrees', 'Pull to lower ribcage', 'Squeeze shoulder blades', 'Control the descent'],
    coach_note_swap: 'Heavy compound pulling for thick back development.',
    // Wrist tag was over-broad: gripping a bar through a hinge is a static
    // hold, not the active wrist-extension load a push-up or bench press
    // creates. Relaxed for wrist only -- lower_back_axial stays excluded,
    // the spinal-loading concern from the hinge position is real.
    loads_joints: ['lower_back_axial', 'wrist'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Cable Rows',
    id: 'cable-rows',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Sit upright', 'Pull to navel', 'Squeeze shoulder blades together', 'Extend arms fully on eccentric'],
    coach_note_swap: 'Constant cable tension with adjustable angle.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 30,
    // Retired — identical to Seated Cable Row on every scoring-relevant
    // field (pattern, angle_vector, equipment, muscles); redundant with it
    // in the catalogue. Entry/id kept in place, see `retired`'s doc
    // comment on ExerciseEntry.
    retired: true,
  },
  {
    name: 'Seated Cable Row',
    id: 'seated-cable-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'erectors', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Maintain upright torso', 'Pull handles to lower chest', 'Retract scapulae', 'Avoid using momentum'],
    coach_note_swap: 'Stable seated position isolates the back without lower-back fatigue.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Dumbbell Rows',
    id: 'dumbbell-rows',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'biceps'],
    secondary_muscles: ['rear deltoid', 'mid traps', 'forearms'],
    equipment: ['dumbbells', 'bench'],
    joint_stress: 'low',
    form_cues: ['Support on bench with one hand', 'Pull dumbbell to hip', 'Drive elbow past torso', 'Lower with control'],
    coach_note_swap: 'Unilateral pulling corrects imbalances with excellent lat stretch.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: true,
    avg_duration_seconds: 30,
  },
  // THE DUMBBELL PACK (3 Nov 2026, CSCS delegation; docs/plans/dumbbell-pack.md). Measured: a home trainee with
  // dumbbells and no bench had no loaded row at all (Towel and Table Rows only), and dumbbells-and-bench with a
  // shoulder flag had no triceps isolation. Each entry below fills one measured gap.
  {
    name: 'Bent-Over Dumbbell Row',
    id: 'bent-over-dumbbell-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'erectors', 'forearms'],
    equipment: ['dumbbells'],
    joint_stress: 'moderate',
    form_cues: ['Hinge at the hips until your chest is about 45 degrees', 'Dumbbells hang under the shoulders, back flat', 'Pull both elbows back towards the hips', 'Lower under control without rounding'],
    coach_note_swap: 'A loaded two-arm row that needs no bench: the hinge is the support.',
    // The hinge loads the lower back the way a barbell row does, so it carries the same tag and exclusion.
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'T-Bar Rows',
    id: 't-bar-rows',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'erectors', 'forearms'],
    equipment: ['t-bar', 'barbell'],
    // "Straddle bar or use landmine" -- either implement does this, not both.
    equipment_alternatives: true,
    joint_stress: 'moderate',
    form_cues: ['Straddle bar or use landmine', 'Hinge forward 45 degrees', 'Pull to chest', 'Squeeze at top'],
    coach_note_swap: 'Neutral grip row that loads the mid-back heavily.',
    // Same wrist-tag relaxation as Barbell Rows -- a static grip hold
    // through a hinge, not active wrist extension. lower_back_axial stays.
    loads_joints: ['lower_back_axial', 'wrist'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    // MACHINE FLOOR: joint tags mirror T-Bar Rows exactly — same hinged
    // torso, same static grip hold. Equipment pair mirrors it too: a
    // landmine attachment or a barbell wedged in a corner, either works.
    name: 'Landmine Row',
    id: 'landmine-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'erectors', 'forearms'],
    equipment: ['t-bar', 'barbell'],
    equipment_alternatives: true,
    joint_stress: 'moderate',
    form_cues: ['Stand beside the bar, hinge forward', 'Grip behind the collar with one or both hands', 'Pull to the hip', 'Keep the lower back set'],
    coach_note_swap: 'Row off the landmine — the T-bar pattern when the T-bar station is taken.',
    loads_joints: ['lower_back_axial', 'wrist'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Inverted Row',
    id: 'inverted-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'core', 'forearms'],
    equipment: ['pull-up bar'],
    joint_stress: 'low',
    form_cues: ['Set a bar or rings at hip height', 'Body forms a straight line under it', 'Pull chest to the bar', 'Lower with control'],
    coach_note_swap: 'The horizontal-pull equivalent of a push-up — feet position (bent knees vs. straight legs) is the difficulty dial.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'Towel Row',
    id: 'towel-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'biceps'],
    secondary_muscles: ['rear deltoid', 'forearms'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Loop a towel around a sturdy doorframe or pole', 'Lean back with straight arms', 'Pull chest toward your hands', 'Control the return'],
    coach_note_swap: 'A genuine horizontal pull that needs nothing but a towel and a doorframe — no pull-up bar required.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Backpack Row',
    id: 'backpack-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'biceps'],
    secondary_muscles: ['rear deltoid', 'erectors', 'forearms'],
    // 'weighted backpack' (not just 'bodyweight') so this actually gets a
    // real load prescription — reviews flagged both this and Loaded
    // Backpack Walk as tagged "load: Bodyweight" with zero weight and zero
    // progression despite the coach_note_swap literally instructing "pack
    // it with books to progress." A backpack IS an external load; the
    // equipment tag now says so.
    equipment: ['bodyweight', 'weighted backpack'],
    joint_stress: 'low',
    form_cues: ['Support on a bench or sturdy surface with one hand', 'Pull a loaded backpack to your hip', 'Drive the elbow past the torso', 'Lower with control'],
    coach_note_swap: 'A real loaded row for a bodyweight-only trainee — pack it with books to progress past what your own bodyweight can offer.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  // Swap-depth fix (measured, not assumed): at bodyweight-only equipment,
  // Backpack Row had zero swap options — Inverted Row and Towel Row are
  // both REGRESSION_VARIATIONS (periodization.ts), so an intermediate+
  // trainee who isn't on a regression can't swap into them. This is a
  // genuine peer, not an easier on-ramp.
  {
    name: 'Table Row',
    id: 'table-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'biceps'],
    secondary_muscles: ['mid traps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Lie under a sturdy, heavy table', 'Grip the edge, body straight, heels on the floor', 'Pull chest to the table edge', 'Lower with control'],
    coach_note_swap: 'The same straight-body horizontal pull as an inverted row, using a table instead of a bar — no pull-up bar required.',
    loads_joints: ['shoulder'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'Face Pulls',
    id: 'face-pulls',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['rear deltoid', 'rotator cuff', 'rhomboids'],
    secondary_muscles: ['mid traps'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Set cable at face height', 'Pull rope to ears', 'Externally rotate at end', 'Squeeze rear delts'],
    coach_note_swap: 'Critical for shoulder health and rear delt/rotator cuff strength.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    indicated_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'rear_delt',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Reverse Pec Deck',
    id: 'reverse-pec-deck',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['rear deltoid', 'rhomboids'],
    secondary_muscles: ['mid traps'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Face the pad', 'Slight elbow bend', 'Open arms wide', 'Squeeze rear delts at peak'],
    coach_note_swap: 'Machine-guided rear delt isolation for balanced shoulder development.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'rear_delt',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Rear Delt Flyes',
    id: 'rear-delt-flyes',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['rear deltoid'],
    secondary_muscles: ['mid traps'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: ['Bend at hips', 'Arms hang below', 'Raise to sides', 'Squeeze rear delts at top'],
    coach_note_swap: 'Free-weight rear delt isolation for posture balance.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    indicated_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'rear_delt',
    unilateral: false,
    avg_duration_seconds: 28,
  },

  // Swap-depth fix: every row in the catalogue was a cable, a barbell, a
  // dumbbell or bodyweight — no plate-loaded machine row, which is standard
  // kit on any commercial floor and the obvious fallback when the cable
  // station is occupied.
  {
    name: 'Seated Machine Row',
    id: 'seated-machine-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'mid traps', 'biceps'],
    secondary_muscles: ['rear deltoid', 'forearms'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: [
      'Chest stays against the pad the whole set',
      'Drive the elbows back, not down',
      'Squeeze the shoulder blades at the finish',
      'Let the weight stretch the lats before the next rep',
    ],
    coach_note_swap: 'Chest support takes the lower back out of it entirely.',
    loads_joints: ['shoulder', 'elbow'],
    contraindicated_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // MACHINE FLOOR, 23 Sep 2026 — Ashley's "more machines to select from" ask.
  // The plate-loaded, chest-supported T-bar row machine — distinct
  // equipment from 'T-Bar Rows' above (a straddle-bar or landmine setup
  // with a free-standing hinge). Tagged like Seated Machine Row just above,
  // its closer mechanical sibling: the chest pad removes the hip-hinge hold
  // entirely, so this carries none of the free-standing T-bar's lower-back
  // tag, and style_tags follow Seated Machine Row's narrower set rather
  // than the free-standing version's — full support removes exactly the
  // standing-stability demand that earns 'functional'/'combat' there.
  {
    name: 'T-Bar Row Machine',
    id: 't-bar-row-machine',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'forearms'],
    equipment: ['t-bar row machine'],
    joint_stress: 'low',
    form_cues: ['Chest against the pad, grip the handles', 'Pull the handles to the torso', 'Squeeze the shoulder blades together', 'Return under control, arms fully extended'],
    coach_note_swap: 'Chest support removes the lower-back hold of a free-standing T-bar row.',
    loads_joints: ['shoulder', 'elbow'],
    contraindicated_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 32,
  },

  // VERTICAL PULL
  {
    name: 'Lat Pulldown',
    id: 'lat-pulldown',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps', 'teres major'],
    secondary_muscles: ['rhomboids', 'lower trapezius', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Grip slightly wider than shoulders', 'Pull to upper chest', 'Lead with elbows', 'Lean back slightly'],
    coach_note_swap: 'Scalable vertical pulling for lat width development.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'vertical_pull',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // ATTACHMENT FLOOR, 23 Sep 2026 — same "build cable attachments" ask, and
  // the one genuine gap in this group: nothing UNILATERAL existed anywhere
  // in vertical pulling. A single D-handle on the lat pulldown tower is a
  // real, commonly-programmed variant — same joint verdict as Lat Pulldown
  // (the pattern and the shoulder load are identical, one arm at a time),
  // and the same "corrects imbalances" reasoning Dumbbell Rows already
  // carries for horizontal pulling.
  {
    name: 'Single-Arm Lat Pulldown',
    id: 'single-arm-lat-pulldown',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps', 'teres major'],
    secondary_muscles: ['rhomboids', 'lower trapezius', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Single D-handle, kneel or sit side-on to the tower', 'Pull the elbow down and back, past the hip', 'Resist rotating the torso toward the working side', 'Control the stretch back up'],
    coach_note_swap: 'Unilateral pulling corrects side-to-side imbalances and adds a real anti-rotation core demand.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'vertical_pull',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  // Swap-depth fix, and the same content gap the catalogue-thinness audit
  // found: at home_gym/minimalist, the only vertical_pull option a
  // beginner/novice could reach was Pull-Ups itself gated to intermediate+
  // (no cable machine, and the assisted pull-up machine isn't available
  // either) -- a busy pull-up bar left NOTHING. A band anchored high and
  // pulled down mimics the lat-pulldown pattern with equipment already in
  // both the home_gym and minimalist sets, and needs no prior pulling
  // strength.
  {
    name: 'Kneeling Band Lat Pulldown',
    id: 'kneeling-band-lat-pulldown',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'rhomboids', 'biceps'],
    secondary_muscles: ['teres major', 'lower trapezius', 'forearms'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Anchor a band high overhead, kneel facing the anchor', 'Grip wide, arms extended', 'Pull the band down to the upper chest, leading with the elbows', 'Control the return to full stretch'],
    coach_note_swap: 'The lat-pulldown pattern with a band and an overhead anchor — no cable machine, no pull-up strength required.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'vertical_pull',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Pull-Ups',
    id: 'pull-ups',
    movement_pattern: 'vertical_pull',
    contraindicated_joints: ['elbow', 'shoulder'],
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps', 'teres major', 'core'],
    secondary_muscles: ['rhomboids', 'lower trapezius', 'forearms', 'rear deltoid'],
    equipment: ['pull-up bar'],
    joint_stress: 'moderate',
    form_cues: ['Grip shoulder-width or wider', 'Dead hang start', 'Pull chin over bar', 'Control the descent'],
    coach_note_swap: 'The gold standard for relative upper-body pulling strength.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Pull-Ups (Assisted)' },
    accepts_added_load: true,
    substitution_group: 'vertical_pull',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  // Swap-depth fix (measured): at bodyweight-only equipment, Pull-Ups had
  // zero swap options for an intermediate+ trainee — Pull-Ups (Assisted)
  // is its own named regression (REGRESSION_VARIATIONS, periodization.ts)
  // and gets excluded as a candidate the same way. A genuine peer
  // movement, not an easier variant, gated the same as Pull-Ups so it
  // never becomes the unearned option for someone who hasn't earned
  // Pull-Ups itself.
  {
    name: 'Chin-Ups',
    id: 'chin-ups',
    movement_pattern: 'vertical_pull',
    contraindicated_joints: ['elbow', 'shoulder'],
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps', 'teres major', 'core'],
    secondary_muscles: ['rhomboids', 'lower trapezius', 'forearms', 'brachialis'],
    equipment: ['pull-up bar'],
    joint_stress: 'moderate',
    form_cues: ['Underhand, shoulder-width grip', 'Dead hang start', 'Pull chin over bar', 'Control the descent'],
    coach_note_swap: 'Same vertical pull as a pull-up, underhand grip — more bicep involvement, same bar.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Pull-Ups (Assisted)' },
    accepts_added_load: true,
    substitution_group: 'vertical_pull',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Pull-Ups (Assisted)',
    id: 'pull-ups-assisted',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps', 'teres major'],
    secondary_muscles: ['rhomboids', 'lower trapezius', 'forearms'],
    equipment: ['assisted pull-up machine'],
    joint_stress: 'low',
    form_cues: ['Same form as regular pull-up', 'Select appropriate counterweight', 'Full range of motion'],
    coach_note_swap: 'Builds pulling strength progressively toward unassisted pull-ups.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'vertical_pull',
    unilateral: false,
    avg_duration_seconds: 30,
    assistance: { unit: 'kg' },
  },
  {
    name: 'Close-Grip Lat Pulldown',
    id: 'close-grip-lat-pulldown',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps', 'rhomboids'],
    secondary_muscles: ['teres major', 'lower trapezius', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Use V-bar or neutral grip handle', 'Pull to sternum', 'Squeeze lats at bottom', 'Full stretch at top'],
    coach_note_swap: 'Neutral grip shifts emphasis to lower lats and rhomboids.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Straight-Arm Pulldown',
    id: 'straight-arm-pulldown',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['lats', 'teres major'],
    secondary_muscles: ['triceps', 'core'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Stand back from cable', 'Arms nearly straight', 'Push bar down in arc to thighs', 'Squeeze lats at bottom'],
    coach_note_swap: 'Isolates the lats without bicep involvement.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'lat_isolation',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    // MACHINE FLOOR: the classic dumbbell stand-in when the cable stack is
    // taken — same lat-isolation role as Straight-Arm Pulldown, same
    // shoulder-only joint picture. joint_stress steps UP from the sibling's
    // 'low' on purpose: the loaded stretch at the bottom is a deep overhead
    // shoulder position the standing pulldown never reaches.
    name: 'Dumbbell Pullover',
    id: 'dumbbell-pullover',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'chest', 'serratus anterior'],
    secondary_muscles: ['triceps', 'core'],
    equipment: ['dumbbell', 'bench'],
    joint_stress: 'moderate',
    form_cues: ['Lie across or along the bench', 'Both hands under one dumbbell', 'Lower behind the head with slightly bent elbows', 'Pull back over the chest with the lats', 'Ribs down — do not arch to gain range'],
    coach_note_swap: 'Deep lat stretch with just a dumbbell and a bench.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'lat_isolation',
    unilateral: false,
    avg_duration_seconds: 30,
  },

  // VERTICAL PUSH
  {
    name: 'Overhead Press',
    id: 'overhead-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps', 'core'],
    secondary_muscles: ['upper traps', 'glutes'],
    equipment: ['barbell'],
    joint_stress: 'moderate',
    form_cues: ['Bar at collarbone height', 'Press straight up', 'Move head through at top', 'Brace core throughout'],
    coach_note_swap: 'Foundational overhead strength builder.',
    loads_joints: ['lower_back_axial', 'shoulder', 'wrist', 'neck'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 38,
  },
  {
    name: 'Dumbbell Shoulder Press',
    id: 'dumbbell-shoulder-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps'],
    secondary_muscles: ['upper traps', 'upper chest'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: ['Start at ear height', 'Press up and slightly in', 'Lock out at top', 'Control the descent'],
    coach_note_swap: 'Freer path than barbell — better for shoulders with mobility limitations.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    // MACHINE FLOOR: written as the SEATED smith press, which is how the
    // machine is actually set up for shoulders. Joint tags therefore mirror
    // Dumbbell Shoulder Press (shoulder only) rather than the standing
    // barbell Overhead Press — the back pad takes the axial load and the
    // fixed bar never travels past the face, so lower_back_axial and neck
    // both drop; wrist stays because the grip is locked to the bar's fixed
    // path. 'shoulder press' in the name is load-bearing: it anchors
    // categorize() to the overhead standard, not bench (see Landmine Press's
    // note in load-prescription.ts).
    name: 'Smith Machine Shoulder Press',
    id: 'smith-machine-shoulder-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps'],
    secondary_muscles: ['upper traps', 'upper chest'],
    equipment: ['smith machine', 'bench'],
    joint_stress: 'moderate',
    form_cues: ['Set an upright bench under the bar', 'Bar starts at chin height', 'Press straight up along the rails', 'Lower to the chin, not the chest'],
    coach_note_swap: 'Guided overhead pressing when the shoulder press machine is taken.',
    loads_joints: ['shoulder', 'wrist'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Arnold Press',
    id: 'arnold-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps'],
    secondary_muscles: ['upper traps', 'upper chest'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: ['Start palms facing you', 'Rotate as you press up', 'Finish palms forward', 'Reverse on descent'],
    coach_note_swap: 'Rotational path hits all three delt heads through one rep.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: true,
    avg_duration_seconds: 35,
  },
  // Swap-depth fix: Dumbbell Shoulder Press and Arnold Press were each
  // other's only swap at the minimalist tier. A band press adds a third,
  // using equipment already in that tier.
  {
    name: 'Band Shoulder Press',
    id: 'band-shoulder-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps'],
    secondary_muscles: ['upper traps', 'upper chest'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Stand on the band, one handle at each shoulder', 'Press straight overhead', 'Lock out without shrugging', 'Control the descent'],
    coach_note_swap: 'Overhead press with accommodating band resistance — heaviest at lockout, easiest at the bottom.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'Lateral Raises',
    id: 'lateral-raises',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['lateral deltoid'],
    secondary_muscles: ['upper traps', 'rotator cuff'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: ['Slight elbow bend', 'Raise to shoulder height', 'Lead with elbows', 'Slow eccentric'],
    coach_note_swap: 'Targets the medial delt for wider shoulders.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'lateral_delt',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Cable Lateral Raises',
    id: 'cable-lateral-raises',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['lateral deltoid'],
    secondary_muscles: ['upper traps'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Stand sideways to cable', 'Raise arm to shoulder height', 'Constant tension throughout', 'Control both phases'],
    coach_note_swap: 'Continuous cable tension eliminates the dead zone at the bottom.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'lateral_delt',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  {
    name: 'Shrugs',
    id: 'shrugs',
    movement_pattern: 'isolation_trap',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['upper trapezius'],
    secondary_muscles: ['mid traps', 'forearms'],
    // THE BARBELL SHRUG (4 Dec 2026, the lead's ruling). It listed a bar OR dumbbells, so it was always priced and
    // labelled as a pair: a lifter on a bar typed the bar's total into a per-hand box, and the next session read it
    // back per hand, double. Dumbbell Shrugs is the pair lift; this is the bar, so the name says which implement a
    // logged number belongs to. Old "Shrugs" logs now read as bar totals (no live users; a dumbbell one reads light).
    equipment: ['barbell'],
    joint_stress: 'low',
    form_cues: ['Elevate shoulders straight up', 'Hold at top 1 second', 'Do not roll shoulders', 'Full depression at bottom'],
    coach_note_swap: 'Direct trap work for neck and yoke thickness.',
    // Wrist tag was over-broad: arms hang straight down in a static grip
    // hold while the shoulders elevate -- the wrist itself does no active
    // work through range. Relaxed for wrist only -- neck stays excluded.
    loads_joints: ['neck', 'wrist'],
    contraindicated_joints: ['neck'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'shrug',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Dumbbell Shrugs',
    id: 'dumbbell-shrugs',
    movement_pattern: 'isolation_trap',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['upper trapezius'],
    secondary_muscles: ['mid traps', 'forearms'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: ['Arms at sides', 'Shrug straight up', 'Hold briefly', 'Control descent'],
    coach_note_swap: 'Neutral grip reduces wrist strain compared to barbell shrugs.',
    loads_joints: ['neck'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'shrug',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    // MACHINE FLOOR: joint tags mirror Dumbbell Shrugs — neutral machine
    // handles, so the wrist relaxation holds and neck stays the whole story.
    name: 'Machine Shrug',
    id: 'machine-shrug',
    movement_pattern: 'isolation_trap',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['upper trapezius'],
    secondary_muscles: ['mid traps', 'forearms'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Stand tall in the machine', 'Shrug straight up', 'Hold at the top', 'No shoulder rolling'],
    coach_note_swap: 'Shrugs off a stack when the dumbbell rack is picked clean.',
    loads_joints: ['neck'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'shrug',
    unilateral: false,
    avg_duration_seconds: 28,
  },

  // Swap-depth fix, and the widest gap the coverage audit found: overhead
  // pressing held FIVE movements and not one machine — two barbell, two
  // dumbbell, one band. A trainee whose shoulder press station was busy had
  // only free-weight options, every one of them harder to self-spot.
  // 'shoulder press' in the name is load-bearing: it anchors this to the
  // OVERHEAD standard rather than the materially heavier bench one. See the
  // Landmine Press note in load-prescription.ts for what that fallback cost
  // last time it was missed.
  {
    name: 'Shoulder Press Machine',
    id: 'shoulder-press-machine',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps'],
    secondary_muscles: ['upper traps', 'upper chest'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: [
      'Set the seat so the handles start at ear height',
      'Press up without shrugging the shoulders',
      'Keep the ribs down rather than arching the back',
      'Lower under control to the starting height',
    ],
    coach_note_swap: 'Guided overhead pressing when a bar overhead is the part that is limiting you.',
    loads_joints: ['shoulder', 'elbow'],
    contraindicated_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 30,
  },

  // Swap-depth fix, measured: isolation_shoulder and isolation_trap were the
  // two thinnest patterns in the whole catalogue — ONE alternative each, at
  // every equipment tier. Thin enough that at home_gym and minimalist the
  // same-pattern list came back empty and NEAREST_PATTERN_FALLBACK took over,
  // handing a trainee who wanted a lateral raise a list of overhead presses.
  // Not a dead end (the fallback is doing its job) but not a real choice
  // either, which is a distinction worth keeping: see report:swap-coverage,
  // whose first cut reported this as a dead end and was wrong.
  //
  // Machine Lateral Raise below was briefly deleted and then restored, and
  // the reason is worth keeping. It put the constraint audit 56 failures
  // red against what was then a 25kg isolation_shoulder ceiling — and the
  // entry was correct all along. prescribeLoad stores a dumbbell pair PER
  // HAND and a machine as a TOTAL, so this movement's honest 40kg total
  // (identical real load to the dumbbell version's 20kg per hand) was being
  // compared against a ceiling calibrated in per-hand units. A sweep of the
  // whole population puts the heaviest per-hand lateral raise the app ever
  // prescribes at 20kg, inside 25. The ceiling table now states its unit
  // and the check normalises both sides; see SAFETY_CEILING_KG_TOTAL.
  // HOME-GYM AND MINIMALIST DEPTH, measured rather than guessed
  // (report:swap-coverage). isolation_shoulder held exactly one movement a
  // home trainee could reach — Lateral Raises — and Cable/Machine variants
  // need a gym, so the same-pattern list came back EMPTY and
  // NEAREST_PATTERN_FALLBACK handed them overhead presses instead. Not a dead
  // end, but being offered a compound press when you wanted a side-delt
  // isolation is not a real choice. Both entries below are reachable at
  // home_gym AND minimalist (dumbbells and a band are in both equipment
  // sets), which is the whole point of choosing these two implements.
  //
  // Neither carries a load-ceiling risk: a band is not in LOADED_EQUIPMENT so
  // no kilogram figure is prescribed at all, and Front Raises is a per-side
  // dumbbell pair like the Lateral Raises it sits beside — same category,
  // same unit, well inside the ceiling test:ceiling-units now guards.
  {
    name: 'Front Raises',
    id: 'front-raises',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid'],
    secondary_muscles: ['upper chest', 'upper traps'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: [
      'Start with the weights against the thighs',
      'Raise to shoulder height, no higher',
      'Keep the elbows almost straight',
      'Do not lean back to get them up',
    ],
    coach_note_swap: 'Hits the front of the shoulder, which pressing works but rarely finishes off.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'front_delt',
    unilateral: false,
    avg_duration_seconds: 26,
  },
  {
    name: 'Band Lateral Raise',
    id: 'band-lateral-raise',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['lateral deltoid'],
    secondary_muscles: ['upper traps'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: [
      'Stand on the middle of the band',
      'Raise the arms out to the sides to shoulder height',
      'The band gets harder as you go — slow down, do not swing',
      'Resist all the way back down',
    ],
    coach_note_swap: 'The band is hardest at the top, exactly where a lateral raise is weakest.',
    loads_joints: ['shoulder'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'lateral_delt',
    unilateral: false,
    avg_duration_seconds: 26,
  },
  {
    name: 'Machine Lateral Raise',
    id: 'machine-lateral-raise',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['lateral deltoid'],
    secondary_muscles: ['upper traps'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: [
      'Set the pads against the outside of the upper arms',
      'Lead with the elbows, not the hands',
      'Stop at shoulder height',
      'Lower slowly rather than letting the stack drop',
    ],
    coach_note_swap: 'The pad keeps the load on the side delt when a dumbbell would start swinging.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'lateral_delt',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Band Shrug',
    id: 'band-shrug',
    movement_pattern: 'isolation_trap',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['upper traps'],
    secondary_muscles: ['mid traps', 'forearms'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: [
      'Stand on the band with the handles at your sides',
      'Shrug straight up, no rolling',
      'Pause at the top',
      'Let the shoulders travel all the way down',
    ],
    coach_note_swap: 'Trap work without needing a heavy bar or a cable stack.',
    loads_joints: ['shoulder', 'neck'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'shrug',
    unilateral: false,
    avg_duration_seconds: 24,
  },
  {
    name: 'Cable Shrug',
    id: 'cable-shrug',
    movement_pattern: 'isolation_trap',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['upper traps'],
    secondary_muscles: ['mid traps', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: [
      'Stand tall with the cable in front of the thighs',
      'Shrug straight up, no rolling',
      'Hold the top for a beat',
      'Let the shoulders travel all the way down',
    ],
    coach_note_swap: 'Constant tension through the whole shrug, including the bottom.',
    loads_joints: ['shoulder', 'neck'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'shrug',
    unilateral: false,
    avg_duration_seconds: 26,
  },

  // HIP HINGE
  {
    name: 'Deadlifts',
    id: 'deadlifts',
    movement_pattern: 'hip_hinge',
    contraindicated_joints: ['hip', 'knee', 'lower_back_axial', 'wrist'],
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    // Torso orientation, not bar path (see AngleVector's doc comment): a
    // conventional deadlift has real forward lean at the bottom, not an
    // upright torso — 'diagonal', matching every other standing hip-hinge
    // with genuine forward lean (Trap Bar Deadlift, Romanian Deadlifts,
    // Kettlebell Swing Heavy).
    angle_vector: 'diagonal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors', 'lats'],
    secondary_muscles: ['quads', 'traps', 'forearms'],
    equipment: ['barbell'],
    joint_stress: 'high',
    form_cues: ['Bar over mid-foot', 'Hinge at hips', 'Neutral spine', 'Drive through heels', 'Lock out at top'],
    coach_note_swap: 'The ultimate posterior chain builder — maximum systemic load.',
    loads_joints: ['lower_back_axial', 'knee', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 45,
  },
  {
    name: 'Trap Bar Deadlift',
    id: 'trap-bar-deadlift',
    movement_pattern: 'hip_hinge',
    contraindicated_joints: ['hip', 'knee', 'lower_back_axial'],
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    // 'diagonal', not 'vertical' — the trap bar reduces forward lean
    // relative to a straight-bar deadlift, but it's still a real hip-hinge
    // with meaningful torso pitch, not an upright torso. See Deadlifts'
    // comment and AngleVector's doc comment for the definition.
    angle_vector: 'diagonal',
    primary_muscles: ['hamstrings', 'glutes', 'quads', 'erectors'],
    secondary_muscles: ['traps', 'forearms', 'lats'],
    equipment: ['trap bar'],
    joint_stress: 'moderate',
    form_cues: ['Stand in center', 'Hinge and grip handles', 'Neutral spine', 'Stand up powerfully'],
    coach_note_swap: 'Reduces lower-back shear while maintaining heavy hip-hinge loading.',
    loads_joints: ['lower_back_axial', 'knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Romanian Deadlifts',
    id: 'romanian-deadlifts',
    movement_pattern: 'hip_hinge',
    contraindicated_joints: ['hip', 'lower_back_axial', 'wrist'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    // 'diagonal', not 'vertical' — form cues describe a pronounced hinge
    // (bar slides down the thighs to mid-shin), real forward torso lean,
    // not an upright torso. See AngleVector's doc comment for the
    // definition this now matches.
    angle_vector: 'diagonal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors'],
    secondary_muscles: ['lats', 'forearms'],
    equipment: ['barbell', 'dumbbells'],
    // Either implement hinges the same way -- not both required.
    equipment_alternatives: true,
    joint_stress: 'moderate',
    form_cues: ['Soft knees', 'Push hips back', 'Bar slides down thighs', 'Stop at mid-shin', 'Squeeze glutes up'],
    coach_note_swap: 'Eccentric-focused hamstring builder with excellent stretch.',
    loads_joints: ['lower_back_axial', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 38,
  },
  {
    // MACHINE FLOOR: the cable hinge when the barbell or the RDL station is
    // taken. Joint tags mirror Romanian Deadlifts MINUS wrist on both lists
    // — a rope held between the legs is a slack grip, not the static
    // loaded hold that keeps wrist on the RDL. Tier 3 on purpose: this is
    // programmed as a light glute finisher (12-15 reps), and the isolation
    // tier is also what prices it at the leg-curl fraction of a deadlift
    // instead of hinge_accessory's 0.55 — a pull-through at 55% of a
    // deadlift is not a weight anyone does the movement with.
    name: 'Cable Pull-Through',
    id: 'cable-pull-through',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'hamstrings', 'erectors'],
    secondary_muscles: ['core'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Face away, rope between the legs', 'Walk out until the stack lifts', 'Push hips back, soft knees', 'Stand tall by squeezing the glutes — do not pull with the arms'],
    coach_note_swap: 'Teaches the hinge with the load pulling from behind — very hard to do wrong.',
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: ['hip', 'lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Good Mornings',
    id: 'good-mornings',
    movement_pattern: 'hip_hinge',
    contraindicated_joints: ['hip', 'lower_back_axial'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors'],
    secondary_muscles: ['core'],
    equipment: ['barbell'],
    joint_stress: 'moderate',
    form_cues: ['Bar on upper traps', 'Push hips back', 'Torso parallel to floor', 'Drive hips forward to stand'],
    coach_note_swap: 'A classic posterior chain builder that strengthens the hip hinge pattern under load.',
    loads_joints: ['lower_back_axial'],
    // WAS PRICED AS A ROMANIAN DEADLIFT (26 Dec 2026, the coaches' re-mark): 77.5 kg beside an 85 kg squat. The bar sits on the
    // back at the far end of the hinge, so a coach loads 35-50% of the squat; 0.52 of this category's price is that at every level.
    price_fraction: 0.52,
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  // MACHINE FLOOR, 23 Sep 2026 — Ashley's "more machines to select from" ask.
  // A lever/pad hyperextension machine — the loaded version of a
  // Roman-chair back extension. Tagged like Good Mornings above: real
  // spinal-erector loading through the hip hinge, contraindicated when the
  // lower back or hip is injured, same as its free-weight sibling.
  {
    name: 'Back Extension Machine',
    id: 'back-extension-machine',
    movement_pattern: 'hip_hinge',
    contraindicated_joints: ['hip', 'lower_back_axial'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['erectors', 'glutes', 'hamstrings'],
    equipment: ['back extension machine'],
    joint_stress: 'moderate',
    form_cues: ['Hips on the pad, ankles secured', 'Lower under control to a flat back, not rounded', 'Drive the hips forward to rise', 'Stop at torso parallel — do not hyperextend past it'],
    coach_note_swap: 'Builds the spinal erectors directly — the loaded version of a bodyweight hyperextension.',
    loads_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  // MACHINE FLOOR, 23 Sep 2026 — same ask. The reverse hyperextension: hips
  // unsupported, legs swing freely below a pad while the torso stays fixed.
  // DELIBERATE tag deviation from Back Extension/Good Mornings above: this
  // is the specific machine S&C practice singles out as spine-friendly
  // hip-extension work (the reverse hyper's original design brief), because
  // the spine stays passive and under mild traction rather than loaded in
  // extension — the same reasoning Hip Thrust's tags already carry ("almost
  // nothing on the spine", below). No lower_back_axial tag for that reason:
  // this is genuinely usable posterior-chain work for someone whose lower
  // back is off-limits to Good Mornings or a barbell hip hinge.
  {
    name: 'Reverse Hyper Machine',
    id: 'reverse-hyper-machine',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings', 'erectors'],
    secondary_muscles: ['core'],
    equipment: ['reverse hyper machine'],
    joint_stress: 'low',
    form_cues: ['Torso flat and fixed on the pad, hips at the edge', 'Legs hang free at the start', 'Swing the legs up to torso height, squeezing the glutes', 'Lower under control — no swinging momentum'],
    coach_note_swap: 'Loads the glutes and hamstrings with the spine passive, not compressed — a genuine option when a hinge is off the table.',
    loads_joints: ['hip'],
    // 21 Nov 2026 (his "yes fix all four", CSCS): the load rests on the shoulders/spine or swings the lower back
    // under load, so a bad back is kept off it (belt squat, leg press, seated calf raise and pull-through instead).
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Kettlebell Swing (Heavy)',
    id: 'kettlebell-swing-heavy',
    movement_pattern: 'hip_hinge',
    contraindicated_joints: ['hip', 'lower_back_axial'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'hamstrings', 'core'],
    secondary_muscles: ['erectors', 'forearms', 'lats'],
    equipment: ['kettlebell'],
    joint_stress: 'low',
    form_cues: ['Hinge explosively', 'Snap hips forward', 'Float bell to chest height', 'Brace at top'],
    coach_note_swap: 'Ballistic hinge for power endurance and posterior chain conditioning.',
    loads_joints: ['lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 25,
  },
  {
    name: 'Glute Bridge',
    id: 'glute-bridge',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['erectors', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Feet flat, knees bent', 'Drive hips up by squeezing glutes', 'Hold briefly at the top', 'Lower with control'],
    coach_note_swap: 'No-equipment hip hinge — teaches glute-driven hip extension without any spinal loading.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Single-Leg RDL (Bodyweight)',
    id: 'single-leg-rdl-bodyweight',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    // Was 'vertical' (matching Glute Bridge) — corrected to 'horizontal' to
    // match Bodyweight Good Morning: both are a standing torso-hinge
    // hip-hinge, the torso pitching toward horizontal, not a vertical hip
    // drive off the floor like Glute Bridge. This now diverges from
    // Romanian Deadlifts (its loaded namesake, 'diagonal') on purpose —
    // this variant's own coach_note_swap describes a deeper torso pitch
    // ("genuine balance and hamstring-stretch demand") than the loaded
    // RDL's moderate hinge. Both readings are consistent under
    // AngleVector's torso-orientation definition; they just describe
    // different depths of the same movement family.
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors'],
    secondary_muscles: ['glute medius', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand on one leg, soft knee', 'Hinge forward as the free leg extends behind', 'Keep hips square', 'Return to standing with control'],
    coach_note_swap: 'Unilateral hinge with a genuine balance and hamstring-stretch demand even without load.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  {
    name: 'Bodyweight Good Morning',
    id: 'bodyweight-good-morning',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors'],
    secondary_muscles: ['core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Hands behind head or crossed on chest', 'Push hips back with a soft knee bend', 'Torso lowers toward parallel', 'Drive hips forward to stand'],
    coach_note_swap: 'Teaches the hip-hinge pattern under bodyweight-only load before it ever needs a bar.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // Sliding Leg Curl / Lying Leg Curl: same knee-tag split as the shoulder
  // review. Both genuinely load the knee (loads_joints says so honestly),
  // but a controlled, low-range hamstring curl is a standard knee-rehab
  // tool, not a contraindication — unlike Nordic Hamstring Curl just below,
  // whose large eccentric knee-flexor demand keeps it excluded. Marked
  // indicated_joints (not just tolerated) because these are genuinely the
  // kind of accessory a physio prescribes FOR a knee injury, the same
  // reasoning that put Band Pull-Aparts in the shoulder-indicated set.
  {
    name: 'Sliding Leg Curl',
    id: 'sliding-leg-curl',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['glutes', 'calves'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Lie back, heels on a towel or slider', 'Bridge the hips up', 'Curl heels toward glutes, hips staying elevated', 'Extend back out with control'],
    coach_note_swap: 'A genuine Nordic-curl regression — real hamstring loading with none of the skill demand.',
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'leg_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix (measured after the first pass, not assumed): Seated
  // Band Leg Curl below needs a resistance band, which the bodyweight-only
  // equipment tier doesn't have — so Sliding Leg Curl was STILL the only
  // isolation_hamstring option there, the single worst remaining gap after
  // this session's first round of additions. Same equipment, same
  // mechanism, but genuinely harder (full weight on one leg) — a real
  // progression, not a duplicate.
  {
    name: 'Single-Leg Sliding Leg Curl',
    id: 'single-leg-sliding-leg-curl',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['glutes', 'calves'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Lie back, one heel on a towel or slider, other leg lifted', 'Bridge the hips up on the working leg', 'Curl the heel toward the glute, hips staying elevated', 'Extend back out with control'],
    coach_note_swap: 'Same slider curl, one leg at a time — the working leg takes your full hip weight instead of sharing it.',
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'leg_curl',
    unilateral: true,
    avg_duration_seconds: 30,
  },
  // Swap-depth fix (measured): Sliding Leg Curl was the ONLY knee-indicated
  // hamstring isolation exercise at home_gym/minimalist equipment — anyone
  // without a slider-friendly floor had exactly one option. A band gives
  // the same short-range, low-shear knee-flexion work from different
  // equipment.
  {
    name: 'Seated Band Leg Curl',
    id: 'seated-band-leg-curl',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['calves'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Sit on a chair or the floor, band anchored in front', 'Loop the band around one ankle', 'Curl the heel toward the glute', 'Control the return, no jerking'],
    coach_note_swap: 'Short-range, controlled knee-flexion work with a band — the same low-shear hamstring loading a slider gives, for anyone without a smooth floor.',
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'leg_curl',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  {
    name: 'Lying Leg Curl',
    id: 'lying-leg-curl',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['calves'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Pad above ankles', 'Curl heels toward glutes', 'Squeeze at top', 'Slow negative'],
    coach_note_swap: 'Isolated knee-flexion work for hamstring hypertrophy.',
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'leg_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Nordic Hamstring Curl',
    id: 'nordic-hamstring-curl',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['glutes', 'calves'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Kneel with ankles anchored', 'Lower torso forward slowly', 'Resist with hamstrings', 'Push off floor to return'],
    coach_note_swap: 'Eccentric hamstring strength — reduces injury risk significantly.',
    loads_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'advanced', regression: 'Sliding Leg Curl' },
    substitution_group: 'leg_curl',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // Swap-depth fix: Lying Leg Curl (machine) had zero swap options at all --
  // a busy leg-curl station left nothing. These two give it a loaded,
  // off-machine alternative.
  // ASHLEY, 10 SEP 2026, mid-session: she went to swap the dumbbell leg curl
  // for the iso-lateral kneeling machine and it was not in the app. Six leg
  // curls existed and not one of them was a PER-LEG machine — the shape she
  // actually trains. Asked which movement she does, she chose "machine, one
  // leg at a time".
  //
  // unilateral + 'machine' (which is in STACK_MACHINE_EQUIPMENT) is what makes
  // isPerSideLoad true, so the estimate is halved and captioned per leg — the
  // right arithmetic when one leg works at a time. Lying Leg Curl prescribes
  // ~27.5kg for both legs, so this lands near ~14kg for one.
  {
    name: 'Iso-Lateral Kneeling Leg Curl',
    id: 'iso-lateral-kneeling-leg-curl',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['calves'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Kneel on the pad, hips against the support', 'Curl one heel toward your glute', 'Squeeze at the top', 'Lower under control, then swap legs'],
    coach_note_swap: 'One leg at a time, so the weaker side cannot hide behind the stronger one.',
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'leg_curl',
    unilateral: true,
    avg_duration_seconds: 34,
  },
  {
    name: 'Seated Leg Curl',
    id: 'seated-leg-curl',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['calves'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Pad above ankles, seated upright', 'Curl heels down and under', 'Squeeze at bottom', 'Control the return'],
    coach_note_swap: 'Same isolated knee-flexion work as the lying version, from a different machine.',
    loads_joints: ['knee'],
    // NOT CONTRAINDICATED FOR A KNEE, since 15 Nov 2026 (his ruling, after Marcus's knee surgery): a supported machine whose
    // load the person sets is the usual way back to loaded leg work; it stays in a knee-flagged plan, priced lighter
    // (load-prescription.ts, flaggedJointLoadFactor). Free-weight squats, lunges and jumps stay out.
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'leg_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Dumbbell Leg Curl',
    id: 'dumbbell-leg-curl',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['calves'],
    // ONE dumbbell, clamped between the feet — read the form cue below, which
    // has said so since the entry was written. The PLURAL is what loadingMode
    // reads (load-prescription.ts:657): 'dumbbells' means a pair, so the whole
    // estimate was halved and captioned "per hand". Ashley, 10 Sep 2026, from
    // her phone: "~12kg per hand" on a movement where no hand holds anything.
    // She was being shown half the weight the plan meant, under a caption
    // telling her to double it.
    equipment: ['dumbbell'],
    // PRICED AS A MACHINE LEG CURL UNTIL 18 NOV 2026: up to 48 kg, and 16 kg at the median, for a dumbbell gripped
    // between the feet (read off 160 people's plans). What limits this lift is holding the bell, and it is hardest
    // where the hamstrings are weakest, so it takes a third of the machine's price: about 6 kg at the median, and 22 kg
    // for an advanced 95 kg lifter (0.4 was tried first and still gave him 26).
    price_fraction: 0.33,
    joint_stress: 'low',
    form_cues: ['Lie face down, dumbbell held between feet', 'Curl heels toward glutes', 'Squeeze at top', 'Lower with control'],
    coach_note_swap: 'A real loaded leg curl with nothing but a dumbbell and a floor — no machine required.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'leg_curl',
    unilateral: false,
    avg_duration_seconds: 30,
  },

  // No hip thrust existed anywhere in the catalogue — glute work was carried
  // entirely by hinges and single-leg movements. LOAD NOTE, deliberate and
  // flagged rather than discovered later: the name matches none of
  // categorize()'s substrings, so it falls through to the hip_hinge pattern
  // default and is priced as 'hinge_accessory' (0.55x deadlift 1RM). A real
  // hip thrust is usually HEAVIER than an RDL, so this under-prescribes. That
  // is the safe direction and it is left deliberately conservative — a
  // trainee adding plates is a better failure than a trainee pinned under
  // them on the first session.
  {
    name: 'Hip Thrust',
    id: 'hip-thrust',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['quads', 'adductors'],
    equipment: ['barbell', 'bench'],
    joint_stress: 'low',
    form_cues: [
      'Shoulder blades on the bench, feet flat and shins vertical at the top',
      'Drive through the heels',
      'Squeeze the glutes at the top, ribs down',
      'Do not arch the lower back to gain height',
    ],
    coach_note_swap: 'Loads the glutes hard with almost nothing on the spine.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  // The dumbbell pack (3 Nov 2026): see the note above Bent-Over Dumbbell Row.
  {
    name: 'Dumbbell Hip Thrust',
    id: 'dumbbell-hip-thrust',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['quads', 'adductors'],
    // ONE dumbbell, held across the hips: 'dumbbell' is one held centrally (load-prescription's loadingMode).
    equipment: ['dumbbell', 'bench'],
    joint_stress: 'low',
    form_cues: ['Shoulder blades on the bench, the dumbbell held across your hips', 'Feet flat, shins vertical at the top', 'Drive through the heels and squeeze the glutes', 'Ribs down, no arching to gain height'],
    coach_note_swap: 'The barbell hip thrust with one dumbbell: hard glute work with almost nothing on the spine.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    // MACHINE FLOOR: joint tags mirror Hip Thrust exactly — same movement,
    // the pad and lever replace the barbell-and-bench setup.
    name: 'Machine Hip Thrust',
    id: 'machine-hip-thrust',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['quads', 'adductors'],
    equipment: ['hip thrust machine'],
    joint_stress: 'low',
    form_cues: ['Back on the pad, belt or lever over the hips', 'Feet flat, shins vertical at the top', 'Drive through the heels', 'Squeeze at the top, ribs down'],
    coach_note_swap: 'The hip thrust without loading plates onto a bar across your lap.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    // MACHINE FLOOR: standing single-leg hip extension — glute work in the
    // Hip Thrust family, so it carries Hip Thrust's joint verdict (hip
    // participates, safe to keep) rather than a hinge's spine tags: the
    // torso rests on the machine's chest pad, nothing is on the back.
    name: 'Glute Kickback Machine',
    id: 'glute-kickback-machine',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['erectors'],
    equipment: ['glute kickback machine'],
    joint_stress: 'low',
    form_cues: ['Chest on the pad, foot on the platform', 'Drive the platform back and up', 'Squeeze the glute at full extension', 'Do not arch the lower back for extra range'],
    coach_note_swap: 'One-leg glute work when the hip thrust setup is taken.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  {
    // MACHINE FLOOR: the loaded version of the three band/bodyweight
    // abduction primers. DELIBERATE tag deviation from those siblings, in
    // the conservative direction: they mark the hip contraindicated-empty
    // and rehab-indicated, because a physio genuinely prescribes band
    // abduction FOR a hip. A weighted stack is not that prescription — so
    // no indicated_joints, and contraindicated is left to default to
    // loads_joints, which keeps this machine away from an injured hip while
    // the primers remain available for it.
    name: 'Hip Abduction Machine',
    id: 'hip-abduction-machine',
    movement_pattern: 'isolation_hip',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['glute medius', 'glute minimus'],
    secondary_muscles: ['tensor fasciae latae', 'glutes'],
    equipment: ['hip abduction machine'],
    joint_stress: 'low',
    form_cues: ['Sit tall, back against the pad', 'Knees against the outer pads', 'Push out under control', 'Pause at the widest point, return slowly'],
    coach_note_swap: 'Loads the lateral glutes far past what a band can.',
    loads_joints: ['hip'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'hip_abduction',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    // MACHINE FLOOR: first adductor entry in the catalogue — no sibling to
    // mirror, so the tags take the conservative default (hip loaded, hip
    // excluded when injured; loaded adduction is exactly what aggravates a
    // groin strain).
    name: 'Hip Adduction Machine',
    id: 'hip-adduction-machine',
    movement_pattern: 'isolation_hip',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['adductors'],
    equipment: ['hip adduction machine'],
    joint_stress: 'low',
    form_cues: ['Sit tall, knees against the inner pads', 'Squeeze together under control', 'Pause at full closure', 'Open back out slowly — no slamming'],
    coach_note_swap: 'The only direct adductor work in the gym — groin strength for squats and sport.',
    loads_joints: ['hip'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'hip_adduction',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // MACHINE FLOOR, 23 Sep 2026 — Ashley's "more machines to select from" ask.
  // The multi-hip / hip extension machine — standing, leg strapped into a
  // rotating cuff pad rather than braced against a chest pad. DISTINCT
  // PIECE OF EQUIPMENT from Glute Kickback Machine above (different setup,
  // wider range of motion, no chest support) even though both are
  // hip-extension work in the same family — a real gym stocking one does
  // not necessarily stock the other. Same joint verdict as Glute Kickback:
  // Hip Thrust family, torso stays neutral, nothing loaded through the
  // spine.
  {
    name: 'Multi-Hip Machine',
    id: 'multi-hip-machine',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['glute medius', 'adductors'],
    equipment: ['multi-hip machine'],
    joint_stress: 'low',
    form_cues: ['Stand tall, leg strapped into the rotating pad', 'Hold the handles for balance, torso stays upright', 'Drive the leg back and up', 'Return under control — do not let the stack slam'],
    coach_note_swap: 'Standing hip extension with a wider range than the kickback machine.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: true,
    avg_duration_seconds: 32,
  },

  // KNEE DOMINANT
  {
    name: 'Barbell Squats',
    id: 'barbell-squats',
    movement_pattern: 'knee_dominant',
    contraindicated_joints: ['hip', 'knee', 'lower_back_axial', 'wrist'],
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings', 'core'],
    secondary_muscles: ['erectors', 'adductors', 'calves'],
    equipment: ['barbell', 'squat rack'],
    joint_stress: 'high',
    form_cues: ['Bar on upper traps', 'Break at hips and knees', 'Knees track over toes', 'Depth to parallel or below', 'Drive up through heels'],
    coach_note_swap: 'The foundational lower body strength exercise.',
    loads_joints: ['lower_back_axial', 'knee', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 42,
  },
  {
    // MACHINE FLOOR: joint tags mirror Barbell Squats EXACTLY, including
    // the full contraindicated list — the bar path is guided but the bar is
    // still on the back, so the axial compression that matters for an
    // injured spine/hip/knee is unchanged. joint_stress drops to
    // 'moderate' (matching Hack Squat, the other guided squat) because the
    // rails remove the balance and bar-path demands, not the load.
    name: 'Smith Machine Squat',
    id: 'smith-machine-squat',
    movement_pattern: 'knee_dominant',
    contraindicated_joints: ['hip', 'knee', 'lower_back_axial', 'wrist'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings', 'core'],
    secondary_muscles: ['adductors', 'calves'],
    equipment: ['smith machine'],
    joint_stress: 'moderate',
    form_cues: ['Bar on upper traps, feet slightly forward of the bar', 'Rotate to unhook', 'Sit straight down along the rails', 'Depth to parallel', 'Drive up through the heels'],
    coach_note_swap: 'Squat pattern on rails — the rack is busy, this is not.',
    loads_joints: ['lower_back_axial', 'knee', 'wrist'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Leg Press',
    id: 'leg-press',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'adductors', 'calves'],
    equipment: ['leg press machine'],
    joint_stress: 'moderate',
    form_cues: ['Feet shoulder-width on platform', 'Lower until 90-degree knee angle', 'Do not lock knees at top', 'Keep lower back pressed into seat'],
    coach_note_swap: 'Heavy quad loading without spinal compression.',
    loads_joints: ['knee'],
    // NOT CONTRAINDICATED FOR A KNEE, since 15 Nov 2026 (his ruling, after Marcus's knee surgery): a supported machine whose
    // load the person sets is the usual way back to loaded leg work; it stays in a knee-flagged plan, priced lighter
    // (load-prescription.ts, flaggedJointLoadFactor). Free-weight squats, lunges and jumps stay out.
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Goblet Squats',
    id: 'goblet-squats',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'core'],
    secondary_muscles: ['erectors', 'adductors'],
    equipment: ['dumbbell', 'kettlebell'],
    // Either implement holds the same way -- not both required.
    equipment_alternatives: true,
    joint_stress: 'low',
    form_cues: ['Hold weight at chest', 'Elbows between knees at bottom', 'Upright torso', 'Full depth'],
    coach_note_swap: 'Teaches squat mechanics with natural upright posture.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'Hack Squat',
    id: 'hack-squat',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'adductors'],
    equipment: ['hack squat machine'],
    joint_stress: 'moderate',
    form_cues: ['Shoulder pads secure', 'Feet lower on platform for quad emphasis', 'Full depth', 'Drive through heels'],
    coach_note_swap: 'Machine-guided squat that isolates quads with back support.',
    loads_joints: ['knee'],
    // NOT CONTRAINDICATED FOR A KNEE, since 15 Nov 2026 (his ruling, after Marcus's knee surgery): a supported machine whose
    // load the person sets is the usual way back to loaded leg work; it stays in a knee-flagged plan, priced lighter
    // (load-prescription.ts, flaggedJointLoadFactor). Free-weight squats, lunges and jumps stay out.
    // 21 Nov 2026 (his "yes fix all four", CSCS): the load rests on the shoulders/spine or swings the lower back
    // under load, so a bad back is kept off it (belt squat, leg press, seated calf raise and pull-through instead).
    contraindicated_joints: ['lower_back_axial'],
    // HALF A LEG PRESS (26 Dec 2026, the coaches' re-mark): priced as one, it opened at 195 kg for a man squatting 75. The legs
    // still carry the body through a full squat, so it opens at about 1.1 times the squat, his log taking it from there.
    price_fraction: 0.5,
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    // MACHINE FLOOR: joint tags mirror Leg Press — knee work with the load
    // hung from the hips, zero axial compression, which is the whole reason
    // this machine exists. Priced as leg_press in categorize() (name rule
    // there), not as a barbell squat.
    name: 'Belt Squat',
    id: 'belt-squat',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'adductors'],
    equipment: ['belt squat machine'],
    joint_stress: 'moderate',
    form_cues: ['Belt around the hips, stand on the platform', 'Release the handles', 'Squat to parallel with an upright torso', 'Drive up through the whole foot'],
    coach_note_swap: 'Heavy squatting with nothing on the spine — the leg press alternative that keeps you standing.',
    loads_joints: ['knee'],
    // HALF A LEG PRESS, as the hack squat above: a standing squat with the load on the hips, not a sled (it opened at 155 kg).
    price_fraction: 0.5,
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Leg Extensions',
    id: 'leg-extensions',
    movement_pattern: 'isolation_quad',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['quadriceps'],
    secondary_muscles: ['hip flexors'],
    equipment: ['machine'],
    joint_stress: 'moderate',
    form_cues: ['Pad above ankles', 'Extend fully', 'Squeeze at top', 'Control the descent'],
    coach_note_swap: 'Open-chain quad isolation for targeted hypertrophy.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'quad_isolation',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix: Leg Extensions had zero swap options. Sissy Squat is
  // the bodyweight escape, but it's the opposite end of the knee-stress
  // spectrum from the Wall Sit/Spanish Squat additions above -- a deep,
  // leaned-back bodyweight knee flexion under real eccentric control, not
  // a neutral option. Gated to advanced and marked knee-contraindicated,
  // not offered as a general "no equipment" substitute.
  {
    name: 'Sissy Squat',
    id: 'sissy-squat',
    movement_pattern: 'isolation_quad',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps'],
    secondary_muscles: ['hip flexors', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'high',
    form_cues: ['Rise onto toes, hold a support for balance', 'Lean back as the knees drive forward', 'Lower until a deep quad stretch', 'Drive back up through the quads'],
    coach_note_swap: 'Deep, leaned-back knee flexion under full bodyweight — real quad demand, real knee stress. Not a substitute for someone easing back into training.',
    loads_joints: ['knee'],
    contraindicated_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    capability_requirement: { minExperience: 'advanced', regression: 'Leg Extensions' },
    substitution_group: 'quad_isolation',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // ---------------------------------------------------------------------
  // Knee-friendly additions. A knee injury correctly excludes every
  // knee_dominant/single_leg/isolation_quad movement above -- and until
  // now that left NO direct quad-focused work at all, the same content gap
  // the shoulder-friendly presses closed. These four are deliberately
  // low-compressive/low-shear variants used in real knee rehab protocols:
  // an isometric hold, a closed-chain squat with an anchor that unloads
  // the knee, a short-range banded terminal extension, and a shallow step
  // with reduced knee flexion. All genuinely load the knee (loads_joints
  // says so honestly) but are indicated_joints, not merely tolerated --
  // the whole reason they exist is to be prescribed for a knee injury.
  // Leg Extensions above is deliberately NOT given this treatment: full
  // open-chain knee extension is commonly contraindicated for
  // patellofemoral pain, the most common knee complaint, so it stays a
  // plain contraindication rather than a judgment call this app can't make
  // without knowing the injury subtype.
  // ---------------------------------------------------------------------
  {
    name: 'Wall Sit',
    id: 'wall-sit',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'calves'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Back flat against a wall', 'Thighs parallel to floor, or as close as comfortable', 'Knees stacked over ankles, not past toes', 'Breathe steadily and hold'],
    coach_note_swap: 'Isometric quad work with no eccentric or joint-shear component — a standard knee-rehab hold.',
    coach_note_for_injury: true,
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'knee_isometric',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Spanish Squat',
    id: 'spanish-squat',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'time',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps'],
    secondary_muscles: ['glutes'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Loop a heavy band around a sturdy anchor and behind both knees', 'Sit back against the band, torso upright', 'Lower to a comfortable depth and hold', 'The band takes the shear the knee would otherwise absorb'],
    coach_note_swap: 'The band lets the torso counterbalance the squat, which shifts load off the knee joint while still driving real quad tension — a standard patellar-tendon rehab tool.',
    coach_note_for_injury: true,
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'knee_isometric',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Banded Terminal Knee Extension',
    id: 'banded-terminal-knee-extension',
    movement_pattern: 'isolation_quad',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['quadriceps'],
    secondary_muscles: ['glute medius'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Anchor a band behind the knee at knee height', 'Start with a slight bend', 'Straighten the knee fully against the band', 'Control the return, do not let the band snap it back'],
    coach_note_swap: 'Short-range, closed-chain extension near lockout — builds the terminal quad strength a knee needs without the open-chain shear a full leg extension creates.',
    coach_note_for_injury: true,
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'quad_isolation',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix (measured): isolation_quad was the single worst pattern
  // in the whole catalogue — 11 of 59 measured zero-swap situations. Two
  // gaps, two different fixes:
  // 1. At home_gym/minimalist equipment, an intermediate trainee with no
  //    injury had exactly one isolation_quad option (Banded Terminal Knee
  //    Extension) — Leg Extensions needs a machine, Sissy Squat is gated to
  //    advanced. A genuine bodyweight, non-gated quad isolation closes it.
  // 2. Banded Terminal Knee Extension was ALSO the only knee-INDICATED
  //    option at every equipment tier, including full_gym — a knee injury
  //    left exactly one option regardless of what gym someone had. A second
  //    knee-safe isolation with different equipment (none at all) closes
  //    that at every tier simultaneously.
  {
    name: 'Chair Leg Extension',
    id: 'chair-leg-extension',
    movement_pattern: 'isolation_quad',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['quadriceps'],
    secondary_muscles: ['hip flexors'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Sit tall on the edge of a sturdy chair', 'Extend one leg fully, foot flexed', 'Hold briefly at the top', 'Lower with control, no swinging'],
    coach_note_swap: 'The same open-chain quad extension as a leg-extension machine, done seated with just your own bodyweight.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'quad_isolation',
    unilateral: true,
    avg_duration_seconds: 26,
  },
  {
    name: 'Seated Short-Arc Quad Set',
    id: 'seated-short-arc-quad-set',
    movement_pattern: 'isolation_quad',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['quadriceps'],
    secondary_muscles: ['hip flexors'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Sit with the leg mostly straight, a small roll or towel under the knee', 'Push the back of the knee down into the roll', 'Lift the heel a few centimetres, hold', 'Lower with control — small range throughout'],
    coach_note_swap: 'A short-arc "quad set" near full extension — standard physio-clinic knee rehab, and needs nothing but a rolled towel.',
    coach_note_for_injury: true,
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'quad_isolation',
    unilateral: true,
    avg_duration_seconds: 24,
  },

  // SINGLE LEG
  {
    name: 'Walking Lunges',
    id: 'walking-lunges',
    movement_pattern: 'single_leg',
    contraindicated_joints: ['ankle', 'hip', 'knee'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'glute medius', 'calves'],
    equipment: ['dumbbells', 'bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Long stride', 'Back knee near floor', 'Upright torso', 'Push off front heel'],
    coach_note_swap: 'Dynamic unilateral work building balance and single-leg strength.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 35,
  },
  // The dumbbell pack (3 Nov 2026): see the note above Bent-Over Dumbbell Row.
  {
    name: 'Dumbbell Reverse Lunge',
    id: 'dumbbell-reverse-lunge',
    movement_pattern: 'single_leg',
    contraindicated_joints: ['ankle', 'hip', 'knee'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'glute medius', 'calves'],
    equipment: ['dumbbells'],
    joint_stress: 'moderate',
    form_cues: ['Dumbbells at your sides, stand tall', 'Step back and lower the back knee towards the floor', 'Front shin stays close to vertical', 'Drive through the front heel to stand'],
    coach_note_swap: 'Stepping back keeps the front knee over the foot, and it needs no room to walk.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 35,
  },
  {
    name: 'Bulgarian Split Squats',
    id: 'bulgarian-split-squats',
    movement_pattern: 'single_leg',
    contraindicated_joints: ['ankle', 'hip', 'knee'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'glute medius'],
    equipment: ['dumbbells', 'bench'],
    joint_stress: 'moderate',
    form_cues: ['Rear foot on bench', 'Lower until front thigh is parallel', 'Lean slightly forward', 'Drive up through front heel'],
    coach_note_swap: 'Unilateral knee-dominant with excellent quad stretch and balance demand.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 38,
  },
  {
    name: 'Step-Ups',
    id: 'step-ups',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'glute medius'],
    equipment: ['dumbbells', 'box'],
    joint_stress: 'low',
    form_cues: ['Box at knee height', 'Drive through front heel', 'Stand fully at top', 'Lower with control'],
    coach_note_swap: 'Low-impact unilateral leg work emphasizing glute drive.',
    loads_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 32,
  },

  {
    name: 'Air Squat',
    id: 'air-squat',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'calves'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Feet shoulder-width', 'Break at hips and knees together', 'Depth to parallel or below', 'Drive up through the whole foot'],
    coach_note_swap: 'The no-equipment squat pattern — depth and tempo replace load as the intensity lever.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // Swap-depth fix (measured): at bodyweight-only equipment, Air Squat had
  // zero swap options — it's on REGRESSION_VARIATIONS itself, and Wall Sit
  // (the other bodyweight knee_dominant entry) is a genuinely different
  // movement quality (isometric hold vs. dynamic reps), not interchangeable
  // as a like-for-like swap. This is a real second dynamic squat pattern,
  // not a regression.
  {
    name: 'Box Squat (Bodyweight)',
    id: 'box-squat-bodyweight',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'erectors'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['A box or sturdy chair just below knee height', 'Sit back with the hips, not straight down', 'Lightly touch the box, do not relax onto it', 'Drive back up through the heels'],
    coach_note_swap: 'Same no-equipment squat as Air Squat, but the box teaches a hips-back pattern and gives a consistent depth target every rep.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'Split Squat (Bodyweight)',
    id: 'split-squat-bodyweight',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'glute medius'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Long staggered stance', 'Back knee lowers toward the floor', 'Upright torso', 'Drive through the front heel'],
    coach_note_swap: 'Single-leg squat pattern with no equipment needed — a stepping stone toward Bulgarian split squats once weight is available.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  {
    name: 'Step-Ups (Bodyweight)',
    id: 'step-ups-bodyweight',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'glute medius'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Use a sturdy step, stair, or bench', 'Drive through the lead heel', 'Stand fully at the top', 'Lower with control'],
    coach_note_swap: 'Same pattern as the loaded version — any stable elevated surface works.',
    loads_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  {
    name: 'Low Box Step-Up',
    id: 'low-box-step-up',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'glute medius'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['A curb-height step or low box — well below knee height', 'Drive through the lead heel', 'Stand fully at the top without shoving off the trailing leg', 'Lower with control'],
    coach_note_swap: 'The same step-up pattern at a shallow height, which keeps knee flexion in a smaller, lower-stress range — a standard early-stage regression for a knee injury.',
    coach_note_for_injury: true,
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    // DUMBBELLS IN THE HANDS ONCE THE KNEE HAS HAD A BLOCK (22 Nov 2026, his "yes fix all three" on a 45-year-old with a
    // bad knee; CSCS, mine): 48 sessions of unloaded step work over 16 weeks, only the reps ever changing. A rehab move
    // still has to progress. Weight to add, from the muscle-building block (never the first block, a deload or a
    // calibration week), and only past novice, exactly as a belt on a pull-up. About 10 kg in a hand-split pair.
    accepts_added_load: true,
    added_load_scale: 2,
    unilateral: true,
    avg_duration_seconds: 30,
  },
  // Swap-depth fix (measured): Low Box Step-Up was the ONLY knee-indicated
  // single-leg exercise — a knee injury left exactly one option in this
  // whole pattern. A controlled eccentric step-down is a distinct rehab
  // tool (loaded control on the way down, not concentric drive up), and a
  // genuine second one.
  {
    name: 'Step-Down (Eccentric)',
    id: 'step-down-eccentric',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'glute medius'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand on a low step or curb, well below knee height', 'Lower the free leg toward the floor with control', 'Tap the heel lightly, don’t collapse into it', 'Drive back up through the standing leg'],
    coach_note_swap: 'Slow, controlled lowering rather than a drive up — the eccentric-control side of knee rehab that a step-up alone doesn’t train.',
    coach_note_for_injury: true,
    loads_joints: ['knee'],
    contraindicated_joints: [],
    indicated_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    // Weight to add, as the low box step-up above.
    accepts_added_load: true,
    added_load_scale: 1.5,
    unilateral: true,
    avg_duration_seconds: 30,
  },
  {
    name: 'Pistol Squat Progression',
    id: 'pistol-squat-progression',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings', 'core'],
    secondary_muscles: ['adductors', 'glute medius', 'calves'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Extend the non-working leg forward', 'Lower under control, using a box/rail for balance if needed', 'Full depth on the working leg', 'Stand back up without the other foot touching down'],
    coach_note_swap: 'The single-leg squat ceiling for a trainee with no external load available — genuinely heavy on one leg.',
    loads_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'advanced', regression: 'Split Squat (Bodyweight)' },
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 35,
  },

  // CARRY / LOADED CARRY
  {
    name: "Farmer's Walk",
    id: 'farmer-s-walk',
    movement_pattern: 'carry',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'distance_load',
    angle_vector: 'none',
    primary_muscles: ['forearms', 'traps', 'core', 'glutes'],
    secondary_muscles: ['quads', 'calves'],
    equipment: ['dumbbells', 'farmer handles'],
    // Either implement carries the same way -- not both required.
    equipment_alternatives: true,
    joint_stress: 'low',
    form_cues: ['Heavy weight in each hand', 'Tall posture', 'Short quick steps', 'Brace core throughout'],
    coach_note_swap: 'Total-body bracing exercise that builds grip, traps, and core stability.',
    loads_joints: ['wrist'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'carry',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Suitcase Carry',
    id: 'suitcase-carry',
    movement_pattern: 'carry',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'distance_load',
    angle_vector: 'lateral',
    primary_muscles: ['obliques', 'core', 'forearms', 'traps'],
    secondary_muscles: ['glute medius', 'quadratus lumborum'],
    equipment: ['dumbbell', 'kettlebell'],
    // Either implement carries the same way -- not both required.
    equipment_alternatives: true,
    joint_stress: 'low',
    form_cues: ['Heavy weight in one hand only', 'Resist lateral lean', 'Walk tall and straight', 'Switch sides'],
    coach_note_swap: 'Anti-lateral flexion carry that hammers obliques and stabilizers.',
    loads_joints: ['wrist'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'carry',
    unilateral: true,
    avg_duration_seconds: 35,
  },
  {
    name: 'Overhead Carry',
    id: 'overhead-carry',
    movement_pattern: 'carry',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'distance_load',
    angle_vector: 'vertical',
    primary_muscles: ['shoulders', 'core', 'traps', 'serratus anterior'],
    secondary_muscles: ['triceps', 'forearms'],
    equipment: ['dumbbell', 'kettlebell'],
    // Either implement carries the same way -- not both required.
    equipment_alternatives: true,
    joint_stress: 'moderate',
    form_cues: ['Lock weight overhead', 'Ribs down, core braced', 'Walk with control', 'Maintain vertical arm'],
    coach_note_swap: 'Overhead stability carry that builds shoulder health and core anti-extension.',
    loads_joints: ['shoulder'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'carry',
    unilateral: true,
    avg_duration_seconds: 35,
  },
  {
    name: 'Trap Bar Carry',
    id: 'trap-bar-carry',
    movement_pattern: 'carry',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'distance_load',
    angle_vector: 'none',
    primary_muscles: ['forearms', 'traps', 'core', 'glutes', 'quads'],
    secondary_muscles: ['erectors', 'calves'],
    equipment: ['trap bar'],
    joint_stress: 'low',
    form_cues: ['Load heavy', 'Stand tall', 'Walk with short controlled steps', 'Maintain neutral spine'],
    coach_note_swap: 'Highest-load carry variation for total-body strength and grip endurance.',
    loads_joints: ['wrist'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'carry',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Loaded Backpack Walk',
    id: 'loaded-backpack-walk',
    movement_pattern: 'carry',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'distance_load',
    angle_vector: 'none',
    primary_muscles: ['traps', 'core', 'glutes', 'legs'],
    secondary_muscles: ['erectors'],
    // See Backpack Row's equipment comment — same fix, same reason.
    equipment: ['bodyweight', 'weighted backpack'],
    joint_stress: 'low',
    form_cues: ['Load weight onto a backpack evenly', 'Stand tall with chest up', 'Walk with controlled steps', 'Brace core throughout', 'Complete duration before switching load distribution'],
    coach_note_swap: 'Bodyweight-compatible carry using a weighted backpack or heavy backpack. Great for combating time-crunched scenarios.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'carry',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Farmer Squat Hold (Isometric Carry)',
    id: 'farmer-squat-hold-isometric-carry',
    movement_pattern: 'carry',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'time',
    angle_vector: 'none',
    primary_muscles: ['core', 'legs', 'glutes', 'traps'],
    secondary_muscles: ['forearms', 'erectors'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand at rest position or partial squat', 'Brace core maximally', 'Maintain stable posture', 'Breathe steadily under tension'],
    coach_note_swap: 'Isometric carry that builds anti-gravity stability. Perfect for bodyweight-only environments when hold duration matters more than movement.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'carry',
    unilateral: false,
    avg_duration_seconds: 45,
  },

  // CALF
  {
    name: 'Calf Raises',
    id: 'calf-raises',
    movement_pattern: 'isolation_calf',
    contraindicated_joints: ['ankle'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['gastrocnemius', 'soleus'],
    secondary_muscles: ['peroneals'],
    equipment: ['machine', 'bodyweight'],
    joint_stress: 'low',
    form_cues: ['Full range of motion', 'Pause at the top', 'Stretch at the bottom', 'Straight legs'],
    coach_note_swap: 'Standing variation emphasizes the gastrocnemius.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'calf',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // MACHINE FLOOR, 23 Sep 2026. Ashley, from the gym floor: "we need more
  // exercise machines to select from... gone into the gym and tried to
  // swap an exercise for a different machine that I have in the gym but
  // there is no option for it in the app." A dedicated standing calf
  // machine (shoulder pads, its own stack or plate-loaded lever) is
  // distinct from 'Calf Raises' above, which is tagged generically
  // ['machine', 'bodyweight'] and covers a standing calf raise done on a
  // Smith machine, step, or leg press platform — a full-gym trainee with
  // an actual dedicated standing calf machine had no entry naming it.
  {
    name: 'Standing Calf Raise Machine',
    id: 'standing-calf-raise-machine',
    movement_pattern: 'isolation_calf',
    // 21 Nov 2026 (his "yes fix all four", CSCS): the load rests on the shoulders/spine or swings the lower back
    // under load, so a bad back is kept off it (belt squat, leg press, seated calf raise and pull-through instead).
    contraindicated_joints: ['ankle', 'lower_back_axial'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['gastrocnemius', 'soleus'],
    secondary_muscles: ['peroneals'],
    equipment: ['standing calf raise machine'],
    joint_stress: 'low',
    form_cues: ['Shoulders under the pads, balls of feet on the platform', 'Full range of motion', 'Pause at the top', 'Stretch at the bottom — do not bounce'],
    coach_note_swap: 'The dedicated standing machine — heavier loading than a Smith-machine or platform calf raise.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'calf',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Seated Calf Raises',
    id: 'seated-calf-raises',
    movement_pattern: 'isolation_calf',
    contraindicated_joints: ['ankle'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['soleus'],
    secondary_muscles: ['gastrocnemius'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Knees bent at 90 degrees', 'Full range of motion', 'Slow eccentrics', 'Pause at peak'],
    coach_note_swap: 'Bent-knee position isolates the deeper soleus muscle.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'calf',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix: Calf Raises (machine) and Seated Calf Raises were each
  // other's only swap -- both machine-bound, so a busy calf station left
  // nothing. A single-leg dumbbell version off the edge of any step is the
  // loaded, off-machine escape.
  {
    name: 'Single-Leg Dumbbell Calf Raise',
    id: 'single-leg-dumbbell-calf-raise',
    movement_pattern: 'isolation_calf',
    contraindicated_joints: ['ankle'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['gastrocnemius', 'soleus'],
    secondary_muscles: ['peroneals', 'ankle stabilisers'],
    equipment: ['dumbbell'],
    joint_stress: 'low',
    form_cues: ['Stand on one foot at the edge of a step, dumbbell in the same-side hand', 'Lower heel below the step for a full stretch', 'Rise onto the toes', 'Pause at the top'],
    coach_note_swap: 'A real loaded calf raise off a step edge — no machine needed, and unilateral catches side-to-side imbalances a machine hides.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'calf',
    unilateral: true,
    avg_duration_seconds: 30,
  },

  {
    name: 'Calf Raises (Bodyweight)',
    id: 'calf-raises-bodyweight',
    movement_pattern: 'isolation_calf',
    contraindicated_joints: ['ankle'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['gastrocnemius', 'soleus'],
    secondary_muscles: ['peroneals'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand on a flat surface or step edge', 'Rise onto the balls of the feet', 'Pause at the top', 'Lower under control for a full stretch'],
    coach_note_swap: 'No machine needed — a step edge adds range of motion in place of load.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'calf',
    unilateral: false,
    avg_duration_seconds: 26,
  },
  // Swap-depth fix (measured): at bodyweight-only equipment, Calf Raises
  // (Bodyweight) had zero swap options in EVERY injury state — it was the
  // only calf exercise this tier could ever offer at all. Going single-leg
  // adds real intensity without needing any load.
  {
    name: 'Single-Leg Calf Raise (Bodyweight)',
    id: 'single-leg-calf-raise-bodyweight',
    movement_pattern: 'isolation_calf',
    contraindicated_joints: ['ankle'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['gastrocnemius', 'soleus'],
    secondary_muscles: ['peroneals', 'ankle stabilisers'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand on one foot, a step edge if available', 'Rise onto the ball of that foot', 'Pause at the top', 'Lower under control for a full stretch'],
    coach_note_swap: 'Full bodyweight on one leg is real added resistance — no dumbbell needed to make this genuinely harder than the two-footed version.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'calf',
    unilateral: true,
    avg_duration_seconds: 28,
  },

  // BICEPS
  {
    name: 'Barbell Curls',
    id: 'barbell-curls',
    movement_pattern: 'isolation_bicep',
    contraindicated_joints: ['elbow', 'wrist'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['biceps brachii'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['barbell'],
    joint_stress: 'low',
    form_cues: ['Elbows pinned to sides', 'Full extension at bottom', 'Squeeze at top', 'No swinging'],
    coach_note_swap: 'The classic mass builder for biceps.',
    loads_joints: ['wrist'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Dumbbell Curls',
    id: 'dumbbell-curls',
    movement_pattern: 'isolation_bicep',
    contraindicated_joints: ['elbow'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['biceps brachii'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: ['Supinate as you curl', 'Elbows stable', 'Full range', 'Alternate or simultaneous'],
    coach_note_swap: 'Free-wrist supination for peak bicep contraction.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Hammer Curls',
    id: 'hammer-curls',
    movement_pattern: 'isolation_bicep',
    contraindicated_joints: ['elbow'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['brachioradialis', 'biceps brachii'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['dumbbells'],
    joint_stress: 'low',
    form_cues: ['Neutral grip (palms facing)', 'Curl to shoulder', 'No wrist rotation', 'Elbows stay put'],
    coach_note_swap: 'Targets brachioradialis and forearm thickness.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix, and closes the minimalist-tier isolation_bicep content
  // gap the thinness audit found -- Dumbbell Curls and Hammer Curls were
  // each other's only option, and the tier had no band-based isolation
  // pair at all despite owning bands.
  {
    name: 'Band Curl',
    id: 'band-curl',
    movement_pattern: 'isolation_bicep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['biceps brachii'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Stand on the band, feet shoulder-width', 'Elbows pinned to sides', 'Curl to full contraction', 'Control the return, no slack in the band'],
    coach_note_swap: 'Accommodating resistance curl — heaviest at the top of the contraction.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Cable Curls',
    id: 'cable-curls',
    movement_pattern: 'isolation_bicep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['biceps brachii'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Low cable attachment', 'Curl with constant tension', 'Squeeze at top', 'Slow negative'],
    coach_note_swap: 'Continuous tension throughout the entire curl arc.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // ATTACHMENT FLOOR, 23 Sep 2026 — same "build cable attachments" ask.
  // Cable Curls above stays untouched; this is the real, commonly-named
  // rope/hammer variant — a neutral grip shifts real emphasis onto the
  // brachialis and brachioradialis rather than the biceps brachii alone,
  // the same reasoning Close-Grip Lat Pulldown already uses for its own
  // neutral-grip shift.
  {
    name: 'Cable Rope Hammer Curl',
    id: 'cable-rope-hammer-curl',
    movement_pattern: 'isolation_bicep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['biceps brachii', 'brachialis'],
    secondary_muscles: ['brachioradialis', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Rope attachment, low pulley', 'Neutral grip — thumbs up throughout', 'Curl with constant tension', 'Squeeze at top, slow negative'],
    coach_note_swap: 'Neutral grip shifts real work onto the brachialis, not just the biceps.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Incline Dumbbell Curls',
    id: 'incline-dumbbell-curls',
    movement_pattern: 'isolation_bicep',
    contraindicated_joints: ['elbow'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['biceps brachii (long head)'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['dumbbells', 'incline bench'],
    joint_stress: 'low',
    form_cues: ['Lie on incline bench', 'Arms hang behind torso', 'Curl without swinging', 'Maximum stretch at bottom'],
    coach_note_swap: 'Incline angle pre-stretches the long head for superior activation.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: true,
    avg_duration_seconds: 30,
  },

  // DEPTH IS NOT FREE — the constraint on every future catalogue addition.
  //
  // An earlier preacher curl was written and pulled back out: it put 3 of
  // 13,967 audit combinations over the duration tolerance, all of them the
  // same "Back & Biceps" day on a 30-45 minute bodybuilding split, landing
  // at exactly the +15% boundary. Traced rather than guessed — that day
  // went from FIVE exercises to SEVEN, gaining a second bicep movement
  // alongside Barbell Curls. Adding a candidate does not merely change
  // which exercise is picked; a deeper pool lets the day-filler fit one
  // more distinct movement, and on a short session that is the difference
  // between fitting and not.
  //
  // Depth is least free where the pattern is ALREADY deep: isolation_bicep
  // had six entries and no swap problem at all. The additions that earn
  // their duration cost are the ones in thin patterns or the ones a trainee
  // physically cannot substitute for. Any entry added to an already-deep
  // pattern must be measured against test:audit before it is assumed
  // harmless.
  //
  // The two preacher entries below (machine-floor batch, 1 Sep 2026) exist
  // under exactly that rule: both require gym-only implements ('preacher
  // bench' / 'machine'), so unlike the pulled entry they never reach the
  // thin home-tier pools where the day-filler's budget is tightest, and the
  // audit was re-run at the addition and held at 0 failures. If a future
  // audit run flags them, the fix is removing an entry, not widening the
  // tolerance.
  {
    // Joint picture vs Barbell Curls: the pad pins the upper arm and the
    // curl bottoms out under full tension, which is the preacher's known
    // elbow complaint — elbow stays contraindicated. The EZ bar's
    // half-supinated grip is the wrist relief the straight bar lacks, so
    // unlike Barbell Curls the wrist drops from both lists.
    name: 'Preacher Curl (EZ bar)',
    id: 'preacher-curl-ez-bar',
    movement_pattern: 'isolation_bicep',
    contraindicated_joints: ['elbow'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['biceps brachii'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['EZ bar', 'preacher bench'],
    joint_stress: 'low',
    form_cues: ['Armpits over the top of the pad', 'Curl without lifting the elbows off the pad', 'Lower until arms are almost straight', 'No bounce at the bottom'],
    coach_note_swap: 'The pad removes all swing — the strictest curl in the gym.',
    loads_joints: ['elbow'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    // Same joint reasoning as the EZ-bar version above; the stack's neutral
    // handles spare the wrist the same way.
    name: 'Machine Preacher Curl',
    id: 'machine-preacher-curl',
    movement_pattern: 'isolation_bicep',
    contraindicated_joints: ['elbow'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['biceps brachii'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Adjust the seat so armpits sit over the pad', 'Full stretch at the bottom of the stack', 'Curl to full squeeze', 'Control the negative'],
    coach_note_swap: 'Preacher strictness off a pin-loaded stack.',
    loads_joints: ['elbow'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 28,
  },

  // TRICEPS
  {
    name: 'Tricep Dips',
    id: 'tricep-dips',
    movement_pattern: 'isolation_tricep',
    contraindicated_joints: ['elbow', 'shoulder'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps', 'chest', 'anterior deltoid'],
    equipment: ['dip bars'],
    joint_stress: 'moderate',
    form_cues: ['Upright torso (more tricep)', 'Lower until 90-degree elbow', 'Lock out at top', 'Elbows close to body'],
    coach_note_swap: 'Heavy bodyweight tricep loading with pressing crossover.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'novice', regression: 'Push-Ups' },
    added_load_scale: 1.2,
    accepts_added_load: true,
    substitution_group: 'dip',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    // MACHINE FLOOR: dip geometry with a counterweight under the knees —
    // joint tags mirror Tricep Dips (the shoulder-extension-under-load
    // position is what's contraindicated, and assistance changes the load,
    // not the geometry), while joint_stress drops to 'low' the same way
    // Pull-Ups (Assisted) sits below Pull-Ups. Same physical machine as the
    // assisted pull-up, hence the shared equipment string. No
    // capability_requirement: the counterweight IS the sub-novice path, so
    // gating it would defeat the machine.
    name: 'Assisted Dip Machine',
    id: 'assisted-dip-machine',
    movement_pattern: 'isolation_tricep',
    contraindicated_joints: ['elbow', 'shoulder'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps', 'chest', 'anterior deltoid'],
    equipment: ['assisted pull-up machine'],
    joint_stress: 'low',
    form_cues: ['Knees on the platform', 'Upright torso, elbows close', 'Lower to a 90-degree elbow', 'Press to lockout'],
    coach_note_swap: 'Full dips before you have full dips — the counterweight makes up the difference.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'dip',
    unilateral: false,
    avg_duration_seconds: 32,
    assistance: { unit: 'kg' },
  },
  {
    name: 'Tricep Pushdowns',
    id: 'tricep-pushdowns',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps'],
    secondary_muscles: ['forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Elbows pinned to sides', 'Push down to full extension', 'Squeeze at bottom', 'Control the return'],
    coach_note_swap: 'Cable isolation for tricep lateral head emphasis.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // ATTACHMENT FLOOR, 23 Sep 2026 — Ashley's follow-up to the machine batch:
  // "build cable attachments". The generic 'Tricep Pushdowns' above stays
  // exactly as it is (nothing that already reads it should change); these
  // two split out the real, commonly-named gym distinction — rope lets the
  // wrists rotate and hands separate at the bottom, a fixed bar does not —
  // for someone whose cable station only has one or the other, or who
  // specifically wants the named variant. Same equipment tag as the
  // generic ('cable machine' already covers every attachment, per
  // isEquipmentAllowed) and the same substitution_group, so all three can
  // freely substitute for each other.
  {
    name: 'Rope Tricep Pushdown',
    id: 'rope-tricep-pushdown',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps'],
    secondary_muscles: ['forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Rope attachment, elbows pinned to sides', 'Push down and pull the ends apart at full extension', 'Squeeze and hold the spread', 'Control the return, elbows stay still'],
    coach_note_swap: 'The rope lets the wrists rotate through the finish — more lateral head, easier on a cranky wrist than a fixed bar.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Straight-Bar Tricep Pushdown',
    id: 'straight-bar-tricep-pushdown',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps'],
    secondary_muscles: ['forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Straight or angled bar, overhand grip', 'Elbows pinned to sides', 'Push down to full extension', 'Control the return'],
    coach_note_swap: 'The fixed grip lets you load it heaviest of the three pushdown variants.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix, and closes the minimalist-tier isolation_tricep content
  // gap the thinness audit found -- all 4 existing tricep-isolation
  // exercises need dip bars/cable/barbell, so minimalist (and home_gym)
  // had zero or near-zero options regardless of injury or experience.
  {
    name: 'Band Tricep Pushdown',
    id: 'band-tricep-pushdown',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps'],
    secondary_muscles: ['forearms'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Anchor a band overhead', 'Elbows pinned to sides', 'Push down to full extension', 'Control the return'],
    coach_note_swap: 'The cable pushdown pattern with a band and any overhead anchor.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix (measured): at home_gym/minimalist equipment, Band
  // Tricep Pushdown was the only shoulder-safe tricep isolation on offer —
  // a shoulder injury left exactly one option. Same band, elbow pinned to
  // the side rather than overhead, so the shoulder stays in a neutral,
  // low-flexion position throughout.
  {
    name: 'Band Tricep Kickback',
    id: 'band-tricep-kickback',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['triceps'],
    secondary_muscles: ['rear deltoid'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Anchor a band low, behind you', 'Elbow pinned to your side, upper arm still', 'Extend the forearm straight back', 'Control the return'],
    coach_note_swap: 'Elbow stays pinned at your side the whole set — the shoulder barely moves, unlike an overhead extension.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: true,
    avg_duration_seconds: 26,
  },
  // THE DUMBBELL PACK (3 Nov 2026, CSCS delegation; docs/plans/dumbbell-pack.md). Measured: a home trainee with
  // dumbbells and no bench had no loaded row at all (Towel and Table Rows only), and dumbbells-and-bench with a
  // shoulder flag had no triceps isolation. Each entry below fills one measured gap.
  {
    name: 'Dumbbell Tricep Kickback',
    id: 'dumbbell-tricep-kickback',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['triceps'],
    secondary_muscles: ['rear deltoid'],
    equipment: ['dumbbells'],
    // HALF A LYING EXTENSION'S PRICE (18 Nov 2026): it was given the same weight, up to 20 kg a hand. A kickback is
    // hardest at lockout with the upper arm level, where the arm is weakest, so it is done with about half.
    price_fraction: 0.5,
    joint_stress: 'low',
    form_cues: ['Hinge forward with the upper arm pinned to your side', 'Extend the forearm straight back until the arm is long', 'Squeeze, then lower slowly', 'Keep the upper arm still the whole set'],
    coach_note_swap: 'Upper arm stays at your side, so the shoulder barely moves, unlike an overhead extension.',
    // Shoulder-neutral like the band kickback, but a dumbbell loads the elbow more than a band does, so an elbow flag
    // excludes it the way it excludes every other loaded triceps extension.
    loads_joints: ['elbow'],
    contraindicated_joints: ['elbow'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: true,
    avg_duration_seconds: 26,
  },
  {
    name: 'Lying Dumbbell Tricep Extension',
    id: 'lying-dumbbell-tricep-extension',
    movement_pattern: 'isolation_tricep',
    // Skull Crushers' three, wrist included: nothing new is decided about any joint here.
    contraindicated_joints: ['elbow', 'shoulder', 'wrist'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['triceps (long head)', 'triceps'],
    secondary_muscles: ['anterior deltoid', 'forearms'],
    equipment: ['dumbbells', 'bench'],
    joint_stress: 'moderate',
    form_cues: ['Lie on the bench, dumbbells over your shoulders, palms facing in', 'Bend only at the elbows to lower beside your head', 'Keep the elbows pointing at the ceiling', 'Extend back to straight arms'],
    coach_note_swap: 'The dumbbell version of a skull crusher, palms facing in, for a bench at home.',
    loads_joints: ['elbow', 'shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Overhead Tricep Extension',
    id: 'overhead-tricep-extension',
    movement_pattern: 'isolation_tricep',
    contraindicated_joints: ['elbow', 'shoulder'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps (long head)'],
    secondary_muscles: ['anterior deltoid', 'core'],
    equipment: ['dumbbell', 'cable machine'],
    // Either implement does this the same way -- not both required.
    equipment_alternatives: true,
    joint_stress: 'low',
    form_cues: ['Elbows pointing up', 'Lower behind head', 'Extend fully overhead', 'Keep upper arms still'],
    coach_note_swap: 'Overhead position maximally stretches the long head.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Skull Crushers',
    id: 'skull-crushers',
    movement_pattern: 'isolation_tricep',
    contraindicated_joints: ['elbow', 'shoulder', 'wrist'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['triceps'],
    secondary_muscles: ['anterior deltoid', 'forearms'],
    equipment: ['barbell', 'EZ bar'],
    // Either bar type does this the same way -- not both required.
    equipment_alternatives: true,
    joint_stress: 'moderate',
    form_cues: ['Lie flat on bench', 'Lower bar to forehead', 'Elbows point to ceiling', 'Extend without flaring'],
    coach_note_swap: 'Effective heavy tricep isolation with stretch component.',
    loads_joints: ['wrist', 'shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 30,
  },

  // CARDIO
  {
    name: 'Treadmill Intervals',
    id: 'treadmill-intervals',
    movement_pattern: 'cardio',
    contraindicated_joints: ['ankle', 'knee'],
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'quadriceps', 'hamstrings'],
    secondary_muscles: ['calves', 'glutes'],
    equipment: ['treadmill'],
    joint_stress: 'moderate',
    form_cues: ['Alternate sprint and recovery', 'Maintain upright posture', 'Pump arms', 'Land midfoot'],
    coach_note_swap: 'High-intensity intervals for maximum VO2max improvement.',
    loads_joints: ['knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'cardio_running',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // Cycling Intervals genuinely loads the knee (loads_joints says so
  // honestly) but was being excluded by the same blunt rule that dropped
  // it alongside Treadmill Intervals/Jump Rope/Burpees — impact-loading
  // cardio a knee injury should actually avoid. Cycling has none of that
  // impact; it's low-range, non-weight-bearing, and the standard "switch
  // to the bike" recommendation for a knee injury. contraindicated_joints
  // (not indicated_joints) because it's a tolerated substitute training
  // modality, not literally rehab — same tier as the shoulder press
  // variants below.
  {
    name: 'Cycling Intervals',
    id: 'cycling-intervals',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'quadriceps'],
    secondary_muscles: ['glutes', 'hamstrings', 'calves'],
    equipment: ['stationary bike'],
    joint_stress: 'low',
    form_cues: ['Alternate resistance levels', 'Keep cadence above 80rpm', 'Seated and standing mix'],
    coach_note_swap: 'Low-impact cardio preserving knee and ankle joints.',
    loads_joints: ['knee'],
    contraindicated_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'cardio_cycling',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Jump Rope',
    id: 'jump-rope',
    movement_pattern: 'cardio',
    contraindicated_joints: ['ankle', 'knee', 'wrist', 'lower_back_axial'],
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'calves', 'shoulders'],
    secondary_muscles: ['forearms', 'core'],
    equipment: ['jump rope'],
    joint_stress: 'moderate',
    form_cues: ['Wrists drive rotation', 'Light bounces', 'Stay on balls of feet', 'Keep elbows close'],
    coach_note_swap: 'Coordination + conditioning in one exercise.',
    loads_joints: ['knee', 'wrist', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'cardio_jump_rope',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Burpees',
    id: 'burpees',
    movement_pattern: 'cardio',
    contraindicated_joints: ['ankle', 'knee', 'shoulder', 'wrist', 'lower_back_axial'],
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'full body'],
    equipment: ['bodyweight'],
    joint_stress: 'high',
    form_cues: ['Squat down', 'Kick back to plank', 'Push-up', 'Jump up explosively'],
    coach_note_swap: 'Full-body metabolic conditioning at maximum intensity.',
    loads_joints: ['knee', 'wrist', 'shoulder', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'conditioning',
    unilateral: false,
    avg_duration_seconds: 20,
  },
  {
    name: 'Rowing Machine',
    id: 'rowing-machine',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'horizontal',
    primary_muscles: ['cardiovascular system', 'lats', 'legs'],
    secondary_muscles: ['biceps', 'erectors', 'core'],
    equipment: ['rowing machine'],
    joint_stress: 'low',
    form_cues: ['Drive with legs first', 'Pull handle to lower chest', 'Reverse the sequence on return', 'Maintain rhythm'],
    coach_note_swap: 'Full-body low-impact cardio with significant posterior chain engagement.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'cardio_rowing',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Elliptical',
    id: 'elliptical',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    // Zero-impact, steady-state machine cardio — no rounds, no work:rest
    // split (its own coach_note_swap already calls it "conditioning," not
    // intervals). Was sharing 'intervals' with genuinely round-based
    // exercises (Cycling Intervals, Treadmill Intervals) purely because no
    // continuous-cardio type existed yet — confirmed a mis-typing, not a
    // deliberate choice, during the cardio-prescription investigation.
    prescription_type: 'steady_state',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'calves'],
    equipment: ['elliptical machine'],
    joint_stress: 'low',
    form_cues: ['Upright posture', 'Push and pull handles', 'Vary resistance', 'Keep feet flat on pedals'],
    coach_note_swap: 'Zero-impact conditioning that spares knees and ankles.',
    loads_joints: [],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'cardio_elliptical',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Battle Ropes',
    id: 'battle-ropes',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'shoulders', 'core'],
    secondary_muscles: ['forearms', 'lats', 'glutes'],
    equipment: ['battle ropes'],
    joint_stress: 'low',
    form_cues: ['Athletic stance', 'Alternate or simultaneous waves', 'Full arm range', 'Engage core throughout'],
    coach_note_swap: 'Upper-body dominant conditioning with core anti-extension.',
    loads_joints: ['shoulder'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'cardio_battle_ropes',
    unilateral: false,
    avg_duration_seconds: 25,
  },
  {
    name: 'Mountain Climbers',
    id: 'mountain-climbers',
    movement_pattern: 'cardio',
    contraindicated_joints: ['ankle', 'wrist'],
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'core', 'hip flexors'],
    secondary_muscles: ['anterior deltoid', 'triceps', 'quads'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Plank position', 'Drive knees toward chest', 'Keep hips level', 'Quick alternating rhythm'],
    coach_note_swap: 'Core-intensive cardio with zero equipment needed.',
    loads_joints: ['wrist'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_dynamic',
    unilateral: false,
    avg_duration_seconds: 20,
  },

  // CORE
  {
    name: 'Plank',
    id: 'plank',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'anti_extension',
    primary_muscles: ['rectus abdominis', 'transverse abdominis', 'obliques'],
    secondary_muscles: ['glutes', 'quads', 'erectors'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Elbows under shoulders', 'Body forms straight line', 'Squeeze glutes', 'Brace core', 'Breathe steadily'],
    coach_note_swap: 'Anti-extension hold building foundational core stability.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_stability',
    unilateral: false,
    avg_duration_seconds: 60,
  },
  {
    name: 'Dead Bug',
    id: 'dead-bug',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'anti_extension',
    primary_muscles: ['rectus abdominis', 'transverse abdominis'],
    secondary_muscles: ['hip flexors', 'obliques'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Back flat on floor', 'Extend opposite arm and leg', 'Maintain low-back contact', 'Exhale on extension'],
    coach_note_swap: 'Teaches anti-extension with zero spinal load — excellent for back pain.',
    // Declares the joint it treats. test:rehab-prescribed §6 requires this —
    // "every indicated movement records the joint it loads, honestly" — and
    // caught these three when they claimed to be back rehab while recording
    // that they load nothing.
    //
    // The explicit empty contraindicated_joints is NOT redundant: that getter
    // is `contraindicated_joints ?? loads_joints`, so naming the joint here
    // without it would mark the movement DANGEROUS for the very joint it
    // treats. Same trap as 31b05d7, running the other way.
    coach_note_for_injury: true,
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: [],
    // The note directly above has always said "excellent for back pain" and
    // nothing acted on it: indicated_joints was the field that would have,
    // and it was empty, so a trainee who reported a bad back was never
    // deliberately given this. Tagged now.
    //
    // lower_back_axial, NOT lower_back. INJURED_JOINTS (exercise-plan.ts:499)
    // maps the injury CODE `lower_back` to the joint TAG `lower_back_axial`;
    // tagging the code here would match nothing and read as done.
    indicated_joints: ['lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_stability',
    unilateral: false,
    avg_duration_seconds: 45,
  },
  {
    name: 'Pallof Press',
    id: 'pallof-press',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'anti_rotation',
    primary_muscles: ['obliques', 'transverse abdominis', 'core'],
    secondary_muscles: ['glute medius', 'erectors'],
    // Band Pallof presses are the standard home-gym version — do not narrow
    // this to 'cable machine' alone (isEquipmentAllowed requires EVERY listed
    // equipment tag to be covered by a tier's allowed set, so adding 'cable
    // machine' alongside 'resistance band' here would re-narrow this to
    // full_gym only, not widen it — the array is AND, not OR). The load-chip
    // gap this used to be tagged for is a separate, still-open defect in how
    // a null starting_weight_kg renders (see load-prescription.ts), not an
    // equipment-tagging problem.
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Stand perpendicular to the anchor point — band or cable', 'Press hands straight out', 'Resist rotation', 'Hold 2 seconds extended'],
    coach_note_swap: 'Gold-standard anti-rotation exercise for rotational stability.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_stability',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Hanging Leg Raises',
    id: 'hanging-leg-raises',
    movement_pattern: 'core',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['rectus abdominis', 'hip flexors', 'obliques'],
    secondary_muscles: ['forearms', 'lats'],
    equipment: ['pull-up bar'],
    joint_stress: 'moderate',
    form_cues: ['Dead hang', 'Curl pelvis up', 'Raise legs to parallel or above', 'Control the descent'],
    coach_note_swap: 'Advanced core flexion under load — builds visible ab development.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Dead Bug' },
    substitution_group: 'core_dynamic',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Ab Wheel Rollout',
    id: 'ab-wheel-rollout',
    movement_pattern: 'core',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'anti_extension',
    primary_muscles: ['rectus abdominis', 'transverse abdominis', 'lats'],
    secondary_muscles: ['anterior deltoid', 'triceps'],
    equipment: ['ab wheel'],
    joint_stress: 'moderate',
    form_cues: ['Kneel with wheel below shoulders', 'Roll out maintaining neutral spine', 'Extend as far as possible', 'Pull back with abs'],
    coach_note_swap: 'Progressive anti-extension that challenges the entire anterior chain.',
    loads_joints: ['shoulder', 'wrist'],
    style_tags: ['functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Plank' },
    substitution_group: 'core_stability',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Cable Woodchops',
    id: 'cable-woodchops',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['obliques', 'core', 'shoulders'],
    secondary_muscles: ['glutes', 'lats'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['High-to-low or low-to-high path', 'Rotate through hips and torso', 'Arms stay extended', 'Control the return'],
    coach_note_swap: 'Rotational power for sport-specific core development.',
    loads_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_rotational',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // Swap-depth fix: Cable Woodchops had zero swap options. Russian Twist is
  // the off-cable escape, but it's loaded spinal rotation under a seated
  // lean-back -- a real lower-back load, unlike Cable Woodchops' standing,
  // hip-driven path. Marked lower_back-contraindicated rather than offered
  // as a blanket substitute.
  {
    name: 'Russian Twist',
    id: 'russian-twist',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['obliques', 'core'],
    secondary_muscles: ['hip flexors', 'erectors'],
    equipment: ['medicine ball'],
    joint_stress: 'moderate',
    form_cues: ['Sit with knees bent, lean back to a stable angle', 'Hold the ball at the chest', 'Rotate side to side, touching the ball down each time', 'Keep the chest up, don\'t round the spine'],
    coach_note_swap: 'Loaded rotational core work — the seated lean-back puts real load through the lower back, unlike a standing woodchop.',
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_rotational',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // MACHINE FLOOR, 23 Sep 2026 — Ashley's "more machines to select from" ask.
  // Seated, hip-braced resisted trunk rotation — closer to Russian Twist's
  // risk profile than Cable Woodchops': Cable Woodchops is a standing,
  // hip-driven rotational pull with the spine along for the ride, but this
  // machine braces the hips and resists rotation at the lumbar spine
  // directly, the loaded-spinal-rotation pattern S&C practice is genuinely
  // cautious about. Tagged accordingly rather than defaulting to
  // Woodchops' more forgiving 'low'/empty tags.
  {
    name: 'Rotary Torso Machine',
    id: 'rotary-torso-machine',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['obliques', 'core'],
    secondary_muscles: ['erectors'],
    equipment: ['rotary torso machine'],
    joint_stress: 'moderate',
    form_cues: ['Sit tall, hips and legs braced against the pads', 'Rotate through a controlled range, do not force it', 'Pause briefly at full rotation', 'Return under control — no slamming the stack'],
    coach_note_swap: 'Machine-braced rotation — isolates the obliques more than a standing cable woodchop.',
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'core_rotational',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // -------------------------------------------------------------------------
  // ANKLE, WRIST AND ELBOW REHAB.
  //
  // Ashley's scope ruling, 29 Aug 2026: ankles, wrists and elbows get
  // prescribed work; the neck deliberately does not. Measured before this
  // existed: a trainee with bad wrists lost 21 of 149 exercises and got back
  // nothing, on 0 of 576 training days. Ankles 13 removed, elbows 10, all
  // three at zero. VISION.md already required otherwise -- "an injury should
  // produce a plan that actively rehabilitates it, not one that merely avoids
  // the joint" -- so this was a standard already set, not a new idea.
  //
  // Every entry here is primer tier because pickRehabMovement prefers primers
  // where any exist, and the durations sit inside one 1.25x band so all of
  // them rotate. The knee set shows what happens otherwise: Seated Short-Arc
  // Quad Set was uniquely the cheapest and won 576 of 576 sessions.
  //
  // NOTHING HERE BEARS WEIGHT ON THE INJURED JOINT, and that is a safety
  // decision rather than a stylistic one. isContraindicatedFor returns false
  // whenever isIndicatedFor is true, so marking a movement indicated FORCES
  // it past the contraindication filter -- the one filter protecting these
  // people. A loaded calf raise (already contraindicated for ankles) or a
  // hands-on-the-floor wrist drill would therefore be delivered to exactly
  // the trainee it is wrong for. Bands, isometrics and mobility only.
  //
  // Wrist and elbow rehab genuinely overlap in practice, so two entries carry
  // both tags rather than being duplicated under two names.
  //
  // Bodyweight-tier coverage is deliberate for all three joints. Without it
  // the guarantee would hold in a full gym and fail silently at home
  // (verified per tier: 144/144 plans at full_gym, home_gym, minimalist AND
  // bodyweight, rather than inferred from the pooled figure).
  //
  // NO primer_pattern_affinity, UNLIKE the hip and shoulder entries above,
  // and the omission is measured rather than stylistic. Affinity is what
  // makes a primer eligible for the ORDINARY warm-up slot, and giving these
  // the obvious sets (lower-body for ankles, upper-body for wrists and
  // elbows) put one of them on 40.1% of an UNINJURED trainee's training days
  // — 231 of 576. Nobody asked for everyone's warm-up to change; the ask was
  // that injured people stop getting nothing. Without affinity they were MEANT to be
  // reachable only by pickRehabMovement (CORRECTED 4 Dec 2026: false until then. The ordinary slot's
  // affinity-else-any fallback, the block rotation within the 'conditioning' group and the swap list all reached
  // them; Ankle Alphabet opened an uninjured pull day. warmupSuitsDay now closes all three), which filters on indicated_joints
  // and tier and never consults affinity, so the guarantee is untouched:
  // still 576/576 days and 0/144 plans, with the healthy leak now 0 of 576.
  //
  // The Clamshell comment below calls an affinity-less primer "dead weight
  // everywhere else". That is exactly right and exactly what is wanted here:
  // these are remedial work for a named injury, not general preparation.
  //
  // The cost is one extra movement per session for the injured, because the
  // rehab pick can no longer double as the warm-up. Measured at 7.58 / 7.77 /
  // 7.60 exercises per day for ankles / wrists / elbows against a healthy
  // 6.81 — the same place knees (7.58), hips (7.77) and the lower back (7.56)
  // already sit, so this is the established shape and not a new one.
  // -------------------------------------------------------------------------
  {
    name: 'Ankle Alphabet',
    id: 'ankle-alphabet',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    // TIMED since 18 Nov 2026: a "rep" of an alphabet was never countable ("2 x 5" read as five alphabets a side, or
    // five letters). Drawn for the same 30-45 seconds a side as the balance hold beside it.
    prescription_type: 'time',
    angle_vector: 'rotational',
    primary_muscles: ['tibialis anterior', 'peroneals', 'ankle stabilisers'],
    secondary_muscles: ['calves'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Sit with the foot off the floor', 'Draw each letter with your big toe', 'Move from the ankle, not the knee', 'Stop short of anything sharp'],
    coach_note_swap: 'Takes the ankle through its range in every direction without putting bodyweight on it.',
    loads_joints: ['ankle'],
    contraindicated_joints: [],
    indicated_joints: ['ankle'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 30,
  },
  {
    name: 'Banded Ankle Dorsiflexion',
    id: 'banded-ankle-dorsiflexion',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['tibialis anterior'],
    secondary_muscles: ['ankle stabilisers'],
    equipment: ['bodyweight', 'resistance band'],
    equipment_alternatives: true,
    joint_stress: 'low',
    form_cues: ['Band or a towel looped round the forefoot', 'Pull the toes back toward the shin', 'Let it back down slowly', 'Keep the heel still'],
    coach_note_swap: 'Strengthens the front of the shin, which is what usually gives out after an ankle goes over.',
    coach_note_for_injury: true,
    loads_joints: ['ankle'],
    contraindicated_joints: [],
    indicated_joints: ['ankle'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  {
    name: 'Single-Leg Balance Hold',
    id: 'single-leg-balance-hold',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'time',
    angle_vector: 'none',
    primary_muscles: ['ankle stabilisers', 'peroneals', 'glute medius'],
    secondary_muscles: ['tibialis anterior', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand on one foot near something you can touch', 'Soft knee, weight through the whole foot', 'Let the ankle do the correcting', 'Progress by looking away, not by adding load'],
    coach_note_swap: 'Retrains the balance reflex an ankle loses after a sprain, which is the part that stops it happening again.',
    coach_note_for_injury: true,
    loads_joints: ['ankle'],
    contraindicated_joints: [],
    indicated_joints: ['ankle'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 30,
  },
  {
    name: 'Wrist Circles',
    id: 'wrist-circles',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['wrist flexors', 'wrist extensors'],
    secondary_muscles: ['forearm rotators'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Arms out, hands relaxed into a loose fist', 'Circle slowly one way, then the other', 'Move only the wrist', 'No weight through the hands at any point'],
    coach_note_swap: 'Warms the wrist through its full range with nothing pressing through it.',
    loads_joints: ['wrist'],
    contraindicated_joints: [],
    indicated_joints: ['wrist'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: false,
    avg_duration_seconds: 25,
  },
  {
    name: 'Banded Wrist Extension',
    id: 'banded-wrist-extension',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['wrist extensors', 'forearm extensors'],
    secondary_muscles: ['brachioradialis'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Forearm resting on your thigh, palm down', 'Band under the hand', 'Lift the back of the hand toward you', 'Lower it slower than you raised it'],
    coach_note_swap: 'Builds the extensors on the back of the forearm, the side that usually complains first.',
    loads_joints: ['wrist'],
    contraindicated_joints: [],
    indicated_joints: ['wrist'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  {
    name: 'Banded Wrist Flexion',
    id: 'banded-wrist-flexion',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['wrist flexors', 'forearm flexors'],
    secondary_muscles: ['pronator teres'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Forearm on your thigh, palm up', 'Band under the hand', 'Curl the hand toward you', 'Control the way back down'],
    coach_note_swap: 'The other half of the forearm, trained alongside the extensors so the wrist ends up balanced.',
    loads_joints: ['wrist'],
    contraindicated_joints: [],
    indicated_joints: ['wrist'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  {
    name: 'Isometric Grip Squeeze',
    id: 'isometric-grip-squeeze',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'time',
    angle_vector: 'none',
    primary_muscles: ['forearm flexors', 'grip'],
    secondary_muscles: ['wrist flexors'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Squeeze a rolled towel, a ball, or just your own fist', 'Build to a firm squeeze, not a maximal one', 'Hold it, breathing normally', 'Wrist stays straight throughout'],
    coach_note_swap: 'An isometric squeeze loads the forearm and elbow tendons without moving either joint, which is usually the first thing that stops hurting.',
    coach_note_for_injury: true,
    loads_joints: ['wrist', 'elbow'],
    contraindicated_joints: [],
    indicated_joints: ['wrist', 'elbow'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: false,
    avg_duration_seconds: 25,
  },
  {
    name: 'Eccentric Wrist Extension',
    id: 'eccentric-wrist-extension',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['wrist extensors', 'common extensor tendon'],
    secondary_muscles: ['brachioradialis'],
    equipment: ['bodyweight', 'dumbbell', 'resistance band'],
    equipment_alternatives: true,
    joint_stress: 'low',
    form_cues: ['Forearm supported, palm down, something light in the hand', 'Help it up with the other hand', 'Lower it on its own over three slow seconds', 'Light enough that the lowering stays smooth'],
    coach_note_swap: 'The slow lowering is the part that rebuilds a tennis-elbow tendon. Going up is not the point.',
    coach_note_for_injury: true,
    loads_joints: ['elbow', 'wrist'],
    contraindicated_joints: [],
    indicated_joints: ['elbow', 'wrist'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 30,
  },
  {
    name: 'Forearm Pronation-Supination',
    id: 'forearm-pronation-supination',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['pronator teres', 'supinator', 'forearm rotators'],
    secondary_muscles: ['wrist flexors', 'wrist extensors'],
    equipment: ['bodyweight', 'dumbbell'],
    equipment_alternatives: true,
    joint_stress: 'low',
    form_cues: ['Elbow tucked at your side, bent to a right angle', 'Turn the palm up, then down', 'Keep the elbow still, the forearm rotates and the arm does not', 'A light hammer or an empty hand both work'],
    coach_note_swap: 'Rotation is the range a sore elbow loses first and nothing else in a session trains it.',
    coach_note_for_injury: true,
    loads_joints: ['elbow'],
    contraindicated_joints: [],
    indicated_joints: ['elbow'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  {
    // -----------------------------------------------------------------------
    // HIP REHAB. Four entries written rather than tagged, and the reason is
    // mechanical: pickRehabMovement excludes tier2_compound outright (Ashley's
    // ruling — "a Spanish Squat is leg day arriving uninvited"), and every hip
    // movement the catalogue already owned is tier2_compound. Glute Bridge,
    // Hip Thrust, Step-Ups: tagging any of them would have been a no-op that
    // read as a fix. The only non-tier2 hip_hinge entries are Deadlifts and
    // Trap Bar Deadlift, both contraindicated for an injured hip.
    //
    // So a bad hip had NOTHING the guaranteed rehab slot could reach for:
    // measured at 0 of 576 training days, 144 of 144 plans with no hip work
    // at all, before these existed.
    //
    // ACTIVATION PRIMERS, matching the seven shoulder-rehab entries exactly
    // rather than inventing a shape. pickRehabMovement prefers the primer
    // tier when any indicated primer exists, so these three ARE the hip
    // rotation; Bird Dog stays tier3 and is deliberately not in it.
    //
    // DURATIONS ARE LOAD-BEARING, not decorative. The slot keeps everything
    // within 1.25x the cheapest indicated movement, so 30/30/32 puts all
    // three inside one band (30 x 1.25 = 37.5) and it rotates between them.
    //
    // All bodyweight or band, so the minimalist and bodyweight tiers get them
    // too; a hip is not only injured in a commercial gym.
    // -----------------------------------------------------------------------
    name: 'Clamshell',
    id: 'clamshell',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['glute medius', 'glute minimus', 'external rotators'],
    secondary_muscles: ['tensor fasciae latae', 'glute max'],
    equipment: ['bodyweight', 'resistance band'],
    equipment_alternatives: true,
    joint_stress: 'low',
    form_cues: ['Lie on your side, knees bent about 45 degrees', 'Heels together throughout', 'Open the top knee slowly', 'Do not let the hips roll back'],
    coach_note_swap: 'Wakes up the glute medius without loading the hip joint through range.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    indicated_joints: ['hip'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 30,
    // A primer with no affinity is never selected by getAffinityPrimerPool
    // (`.some()` over an empty array is false), so it would exist only for
    // the rehab slot and be dead weight everywhere else. Lower-body days.
    primer_pattern_affinity: ['hip_hinge', 'knee_dominant', 'single_leg'],
  },
  {
    name: 'Side-Lying Hip Abduction',
    id: 'side-lying-hip-abduction',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['glute medius', 'tensor fasciae latae'],
    secondary_muscles: ['glute minimus'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Lie on your side, bottom knee bent for balance', 'Top leg straight, lift to about 30 degrees', 'Lead with the heel, not the toes', 'Lower under control — do not drop it'],
    coach_note_swap: 'Straight-leg abduction with body weight only — the standard lateral hip drill.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    indicated_joints: ['hip'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 30,
    // A primer with no affinity is never selected by getAffinityPrimerPool
    // (`.some()` over an empty array is false), so it would exist only for
    // the rehab slot and be dead weight everywhere else. Lower-body days.
    primer_pattern_affinity: ['hip_hinge', 'knee_dominant', 'single_leg'],
  },
  {
    name: 'Standing Band Hip Abduction',
    id: 'standing-band-hip-abduction',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['glute medius', 'glute minimus'],
    secondary_muscles: ['tensor fasciae latae', 'core'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Band around both ankles', 'Stand tall, hold something for balance', 'Take the working leg out to the side', 'Keep the standing hip level — do not lean away'],
    coach_note_swap: 'Loads the lateral hip standing up, which is how it actually has to work.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    indicated_joints: ['hip'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 32,
    // A primer with no affinity is never selected by getAffinityPrimerPool
    // (`.some()` over an empty array is false), so it would exist only for
    // the rehab slot and be dead weight everywhere else. Lower-body days.
    primer_pattern_affinity: ['hip_hinge', 'knee_dominant', 'single_leg'],
  },
  {
    // BOTH JOINTS, and genuinely so — bird dog is a hip-extension drill and
    // one of McGill's big three for a bad back, which is also why it is
    // classed with Dead Bug and Side Plank rather than with the three hip
    // primers above.
    //
    // THAT TIER IS NOT COSMETIC. pickRehabMovement takes the primer tier
    // EXCLUSIVELY when any indicated primer exists. Making this a primer
    // would put it alone in the lower back's band — no other back movement
    // is a primer — and the back would get Bird Dog every session forever,
    // collapsing the Dead Bug / Side Plank rotation this work exists to
    // create. Staying tier3 keeps the back at a three-way rotation (all
    // three sit at 45s) and leaves the hip rotation to the primers.
    //
    // The band is SHARED ACROSS JOINTS, so a tier or duration chosen for one
    // joint silently reshapes what stays eligible for the other. That is why
    // both rotations get measured after the fact rather than reasoned about.
    name: 'Bird Dog',
    id: 'bird-dog',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'anti_extension',
    primary_muscles: ['glute max', 'erector spinae', 'transverse abdominis'],
    secondary_muscles: ['hamstrings', 'anterior deltoid', 'obliques'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['On hands and knees, spine neutral', 'Extend opposite arm and leg', 'Keep the hips square to the floor', 'Move slowly — no arching the low back'],
    coach_note_swap: 'Hip extension and anti-rotation together, with no load on the spine.',
    loads_joints: ['hip', 'lower_back_axial'],
    contraindicated_joints: [],
    indicated_joints: ['hip', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_stability',
    unilateral: true,
    avg_duration_seconds: 45,
  },
  {
    name: 'Side Plank',
    id: 'side-plank',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'lateral',
    primary_muscles: ['obliques', 'quadratus lumborum', 'glute medius'],
    secondary_muscles: ['adductors', 'rotator cuff'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Elbow under shoulder', 'Hips stacked', 'Body forms straight line', 'Hold position steadily'],
    coach_note_swap: 'Anti-lateral flexion hold targeting oblique and hip stability.',
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: [],
    // Paired with Dead Bug at the SAME 45s on purpose. pickRehabMovement
    // keeps everything within 1.25x the cheapest indicated movement, so two
    // equal durations put both inside the band and the guaranteed slot
    // rotates between them instead of picking one movement for sixteen
    // weeks (the 576/576 monotony documented at exercise-plan.ts:1650).
    indicated_joints: ['lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_stability',
    unilateral: true,
    avg_duration_seconds: 45,
  },

  // ACTIVATION / PRIMING
  {
    name: 'Box Jumps',
    id: 'box-jumps',
    movement_pattern: 'activation',
    contraindicated_joints: ['ankle', 'knee', 'lower_back_axial'],
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['glutes', 'quadriceps', 'calves'],
    secondary_muscles: ['hamstrings', 'core'],
    equipment: ['plyo box'],
    joint_stress: 'moderate',
    form_cues: ['Athletic stance', 'Swing arms and explode up', 'Land softly with bent knees', 'Step down — do not jump down'],
    coach_note_swap: 'CNS primer that activates fast-twitch motor units for heavy lifting.',
    loads_joints: ['knee', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Bodyweight Squat Marches' },
    substitution_group: 'explosive_lower',
    unilateral: false,
    avg_duration_seconds: 18,
    // Explosive knee-dominant power — suits squat/leg days.
    primer_pattern_affinity: ['knee_dominant'],
  },
  {
    name: 'Bodyweight Squat Marches',
    id: 'bodyweight-squat-marches',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['glutes', 'quadriceps', 'hip flexors'],
    secondary_muscles: ['core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['High-knee march in place or walking', 'Controlled tempo, no jumping', 'Drive the knee to hip height', 'Land softly'],
    coach_note_swap: 'Low-impact lower-body primer — raises heart rate and preps the hip/knee patterns without the landing forces of a jump.',
    loads_joints: [],
    // 'bodybuilding' added: unlike its 5 siblings excluded two rounds ago
    // (Box Jumps, Broad Jumps, Medicine Ball Slams, Plyo Push-Ups,
    // Kettlebell Swings), this one is explicitly low-impact and non-jumping
    // by its own form_cues ("no jumping") — it was grouped with the
    // ballistic set for being their common regression option, not for
    // being ballistic itself.
    style_tags: ['functional', 'combat', 'hybrid', 'bodybuilding'],
    substitution_group: 'low_impact_activation',
    unilateral: false,
    avg_duration_seconds: 15,
    // Knee-dominant, and its own note calls out raising heart rate —
    // suits squat/leg days and doubles as a low-impact conditioning primer.
    primer_pattern_affinity: ['knee_dominant', 'cardio'],
  },
  {
    name: 'Band Pull-Aparts',
    id: 'band-pull-aparts',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['rear deltoid', 'rhomboids', 'rotator cuff'],
    secondary_muscles: ['mid traps', 'lower trapezius'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Arms straight at shoulder height', 'Pull band apart to chest', 'Squeeze shoulder blades', 'Controlled return'],
    coach_note_swap: 'Warms up the posterior shoulder complex and improves scapular positioning.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    indicated_joints: ['shoulder'],
    // 'bodybuilding' added: this is mobility/activation work standard in a
    // bodybuilding warm-up (unlike the ballistic primers below, which aren't).
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'conditioning',
    unilateral: false,
    avg_duration_seconds: 18,
    // Its own note says posterior-shoulder/scapular prep — genuinely helps
    // both pressing days (shoulder stability under load) and pulling days
    // (the movement itself is a horizontal pull).
    primer_pattern_affinity: ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'],
  },
  {
    name: 'Medicine Ball Slams',
    id: 'medicine-ball-slams',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['core', 'lats', 'shoulders', 'hip flexors'],
    secondary_muscles: ['triceps', 'glutes'],
    equipment: ['medicine ball'],
    joint_stress: 'low',
    form_cues: ['Reach overhead fully', 'Slam with full-body extension', 'Hinge and follow through', 'Catch on bounce'],
    coach_note_swap: 'Full-body power primer that lights up the CNS before heavy compound work.',
    // Fast, forceful spinal flexion with a load in the hands: kept off a bad back, as the loaded crunches are
    // (21 Nov 2026, read off a 50-year-old's plan, where it sat in a Wednesday warm-up).
    loads_joints: ['shoulder', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'novice', regression: 'Bodyweight Squat Marches' },
    substitution_group: 'explosive_upper',
    unilateral: false,
    avg_duration_seconds: 18,
    // Hip-hinge loaded descent into a pulling-motion ascent — suits
    // hinge/pull days, not press days (no push component to the movement).
    primer_pattern_affinity: ['hip_hinge', 'horizontal_pull'],
  },
  {
    name: 'Broad Jumps',
    id: 'broad-jumps',
    movement_pattern: 'activation',
    contraindicated_joints: ['ankle', 'knee', 'lower_back_axial'],
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings', 'quadriceps'],
    secondary_muscles: ['calves', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Hinge back at hips', 'Swing arms forward explosively', 'Jump for max distance', 'Stick the landing'],
    coach_note_swap: 'Horizontal power development primes hip extensors for hinge work.',
    loads_joints: ['knee', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Bodyweight Squat Marches' },
    substitution_group: 'explosive_lower',
    unilateral: false,
    avg_duration_seconds: 15,
    // Its own note says it "primes hip extensors for hinge work" — also a
    // real knee-dominant/squat power movement, so it fits both.
    primer_pattern_affinity: ['hip_hinge', 'knee_dominant'],
  },
  {
    name: 'Kettlebell Swings',
    id: 'kettlebell-swings',
    movement_pattern: 'activation',
    contraindicated_joints: ['hip', 'lower_back_axial'],
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'hamstrings', 'core', 'shoulders'],
    secondary_muscles: ['erectors', 'forearms', 'lats'],
    equipment: ['kettlebell'],
    joint_stress: 'low',
    // 21 Nov 2026 (CSCS): the hinge is taught slow before it is taught fast; a beginner learns the kettlebell deadlift
    // first, and the swing arrives once the hinge holds (NSCA and kettlebell-school progression alike).
    capability_requirement: { minExperience: 'novice', regression: 'Bodyweight Hip Hinge to Wall' },
    form_cues: ['Hinge at hips', 'Snap hips forward', 'Float the bell to chest height', 'Brace core at the top'],
    coach_note_swap: 'Ballistic hip hinge that activates the posterior chain and elevates heart rate.',
    loads_joints: ['lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'swing',
    unilateral: false,
    avg_duration_seconds: 20,
    // Ballistic hip hinge; its own note explicitly says it elevates heart
    // rate too, so it also fits a conditioning-flavored day.
    primer_pattern_affinity: ['hip_hinge', 'cardio'],
  },
  {
    name: 'Plyo Push-Ups',
    id: 'plyo-push-ups',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps', 'core'],
    secondary_muscles: ['anterior deltoid'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Lower controlled', 'Explode off the ground', 'Hands leave floor', 'Land with soft elbows'],
    coach_note_swap: 'Upper-body power activation for pressing days.',
    loads_joints: ['wrist', 'shoulder', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Band Pull-Aparts' },
    substitution_group: 'explosive_upper',
    unilateral: false,
    avg_duration_seconds: 18,
    // Its own note says "pressing days" explicitly — horizontal push, and
    // general enough as CNS activation to also serve overhead-pressing days.
    primer_pattern_affinity: ['horizontal_push', 'vertical_push'],
  },
  // The next four are equipment: ['bodyweight'] ONLY — verified against
  // EQUIPMENT_SETS.bodyweight (exercise-plan.ts), which allows exactly
  // ['bodyweight'] since 14 Nov 2026 (a bar and a bag when this was written). Added because the
  // bodyweight equipment tier was the single largest driver of primer-pool
  // exhaustion (1616 of 3408 affected combos, measured against 3c2b191) —
  // every other existing primer needs a kettlebell, medicine ball,
  // resistance band, or plyo box, none of which that tier allows.
  {
    name: 'Scapular Push-Ups',
    id: 'scapular-push-ups',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['serratus anterior', 'chest', 'shoulders'],
    secondary_muscles: ['core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Plank or push-up position', 'Let shoulder blades sink together', 'Push the floor away to protract', 'Small range, elbows locked'],
    coach_note_swap: 'Trains scapular control under bodyweight load — the foundational pattern under every push-up and bench press. No plyo skill required.',
    loads_joints: ['shoulder', 'wrist'],
    contraindicated_joints: ['wrist'],
    indicated_joints: ['shoulder'],
    style_tags: ['functional', 'combat', 'hybrid', 'bodybuilding'],
    substitution_group: 'scapular_control',
    unilateral: false,
    avg_duration_seconds: 15,
    primer_pattern_affinity: ['horizontal_push', 'vertical_push'],
  },
  {
    name: 'Wall Slides',
    id: 'wall-slides',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['shoulders', 'upper back', 'rotator cuff'],
    secondary_muscles: ['lower trapezius'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Back flat against a wall', 'Arms in goalpost position', 'Slide arms overhead keeping contact', 'Control the return'],
    coach_note_swap: 'Shoulder mobility and scapular control — preps the joint for overhead pressing with zero load.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    indicated_joints: ['shoulder'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'scapular_control',
    unilateral: false,
    avg_duration_seconds: 15,
    primer_pattern_affinity: ['horizontal_push', 'vertical_push'],
  },
  {
    name: 'Prone Y-T Raises',
    id: 'prone-y-t-raises',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['rear deltoid', 'rhomboids', 'lower trapezius'],
    secondary_muscles: ['mid traps', 'rotator cuff', 'erectors'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Lie face down', 'Raise arms to a Y then a T', 'Squeeze shoulder blades together', 'Keep neck neutral'],
    // Own note deliberately parallels Band Pull-Aparts' — same posterior-
    // shoulder role, zero equipment, so it's the fallback when a band isn't
    // available AND the zero-equipment primer for the bodyweight tier.
    coach_note_swap: 'Bodyweight scapular activation from the floor — the same posterior-shoulder stability as a band pull-apart, for anyone without a band handy.',
    loads_joints: ['shoulder', 'lower_back_axial'],
    contraindicated_joints: ['lower_back_axial'],
    indicated_joints: ['shoulder'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'scapular_control',
    unilateral: false,
    avg_duration_seconds: 18,
    primer_pattern_affinity: ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'],
  },
  {
    name: 'Arm Circles',
    id: 'arm-circles',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['shoulders', 'rotator cuff'],
    secondary_muscles: ['upper traps'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Arms extended out to sides', 'Small controlled circles', 'Reverse direction halfway', 'Shoulders down, not shrugged'],
    coach_note_swap: 'General shoulder-joint warm-up before any upper-body pressing or pulling.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    indicated_joints: ['shoulder'],
    style_tags: ['functional', 'combat', 'hybrid', 'bodybuilding'],
    substitution_group: 'general_warmup',
    unilateral: false,
    avg_duration_seconds: 15,
    // Deliberately the broadest of the six — general joint warm-up, not a
    // specific strength pattern, so it's eligible everywhere upper-body work
    // happens. Flagged in the accompanying report as a real design tension:
    // this breadth also means it can crowd out more specific primers if it
    // gets picked too often — a coaching judgment call, not a filter bug.
    primer_pattern_affinity: ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'],
  },
  {
    name: 'Band Dislocates',
    id: 'band-dislocates',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['shoulders', 'rotator cuff', 'chest'],
    secondary_muscles: ['upper back', 'lower trapezius'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Hold band wide with both hands', 'Raise arms overhead and back', 'Keep elbows locked throughout', 'Return under control'],
    coach_note_swap: 'Opens shoulder range of motion before overhead work — especially valuable heading into a vertical press.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    indicated_joints: ['shoulder'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'scapular_control',
    unilateral: false,
    avg_duration_seconds: 18,
    primer_pattern_affinity: ['horizontal_push', 'vertical_push'],
  },
  {
    // Distinct name from the existing tier3 'Face Pulls' cable exercise
    // (same movement family, different tier/equipment) — kept separate so
    // neither exercise-name lookups nor substitution_group dedup conflate a
    // primer with a real working-set accessory.
    name: 'Band Face Pulls',
    id: 'band-face-pulls',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['rear deltoid', 'rotator cuff', 'rhomboids'],
    secondary_muscles: ['mid traps'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Anchor band at face height', 'Pull to the face, elbows high', 'Externally rotate at the end', 'Controlled return'],
    coach_note_swap: 'Rotator-cuff and rear-delt prep — protects the shoulder under press load and suits pulling days too.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    indicated_joints: ['shoulder'],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'scapular_control',
    unilateral: false,
    avg_duration_seconds: 18,
    primer_pattern_affinity: ['horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull'],
  },
  // The 7 primers above cover every upper-body push/pull pattern for
  // bodybuilding-style profiles (see the accompanying report) but nothing
  // lower-body or cardio — Squat & Carry, Legs & Calves, and Conditioning &
  // Core still had zero bodybuilding-tagged primer with a matching
  // primer_pattern_affinity, so those tracks fell back to a mismatched
  // primer for every bodybuilding-style profile. The only EXISTING primers
  // covering knee_dominant/hip_hinge/cardio are the 6 explicitly-excluded
  // ballistic ones (Box Jumps, Broad Jumps, Medicine Ball Slams, Plyo
  // Push-Ups, Kettlebell Swings, Bodyweight Squat Marches) — genuinely a
  // missing-exercise gap, not a missing-tag one, so these two are new
  // entries rather than a re-tag.
  {
    name: 'Leg Swings',
    id: 'leg-swings',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['hip flexors', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Hold a wall or rack for balance', 'Swing one leg forward and back under control', 'Full range, no momentum or kicking', 'Switch legs halfway'],
    coach_note_swap: 'Dynamic hip-mobility warm-up — controlled range of motion before squat or hinge work, no jump and no impact.',
    loads_joints: [],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'low_impact_activation',
    unilateral: true,
    avg_duration_seconds: 18,
    // Dynamic hip flexion/extension under control — suits squat and hinge
    // days alike, the same dual-pattern shape Broad Jumps has, just without
    // the jump.
    primer_pattern_affinity: ['knee_dominant', 'hip_hinge'],
  },
  {
    name: 'Lateral Step Touches',
    id: 'lateral-step-touches',
    movement_pattern: 'activation',
    mechanics_tier: 'primer',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['glutes', 'quadriceps', 'calves'],
    secondary_muscles: ['adductors', 'glute medius'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Step side to side at a steady pace', 'Stay light on the feet — no jumping', 'Swing arms naturally for rhythm', 'Keep knees soft throughout'],
    coach_note_swap: 'Zero-impact rhythmic warm-up that raises heart rate without any jumping or landing force.',
    loads_joints: [],
    style_tags: ['functional', 'hybrid', 'bodybuilding'],
    substitution_group: 'low_impact_activation',
    unilateral: false,
    avg_duration_seconds: 20,
    // Raises heart rate with zero impact — the conditioning-primer role
    // Kettlebell Swings/Bodyweight Squat Marches play elsewhere, without
    // the ballistic hip-snap or the (excluded) march.
    primer_pattern_affinity: ['cardio'],
  },

  // -------------------------------------------------------------------------
  // AUDIT §6.2 — THE THIN-SWAP ADDITIONS, 30 Aug 2026.
  //
  // Aimed, not sprinkled. Measured first with scripts/probe-swap-depth.ts,
  // which calls the same getReplacementCandidates the swap button calls:
  // full_gym had 0 exercises with two-or-fewer alternatives, bodyweight had
  // 45. Every entry below closes a hole that measurement named.
  //
  // EQUIPMENT IS THE WHOLE CONSTRAINT HERE. EQUIPMENT_SETS (exercise-plan.ts)
  // gives bodyweight only 'bodyweight' (a bar and a bag until 14 Nov 2026: now ticked, never assumed);
  // minimalist adds bands, kettlebells, dumbbells. An entry that closes a
  // bodyweight gap with a dumbbell closes nothing at all, so each group below
  // states which tier it is for and uses only what that tier owns.
  //
  // Backpack entries are deliberately over-represented: a weighted backpack is
  // allowed at EVERY tier, so one entry lands in all four pools at once.
  // -------------------------------------------------------------------------

  // VERTICAL PULL — 6 entries had <=2 alternatives at home_gym AND minimalist,
  // the worst non-bodyweight hole measured. Pull-Ups offered exactly 1 option
  // at both, fewer than at bodyweight (4), which is backwards.
  {
    name: 'Band Lat Pulldown',
    id: 'band-lat-pulldown',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'rhomboids', 'biceps'],
    secondary_muscles: ['teres major', 'lower trapezius', 'forearms'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Anchor the band above a door or over a beam', 'Kneel far enough back that the band is already tight', 'Pull the elbows down to the ribs, not the hands to the chest', 'Let it stretch you back up slowly'],
    coach_note_swap: 'The closest thing to a lat pulldown without a machine — and unlike a pull-up, you can pick the resistance.',
    loads_joints: ['shoulder', 'elbow'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'vertical_pull',
    unilateral: false,
    avg_duration_seconds: 34,
  },
  {
    name: 'Single-Arm Band Pulldown',
    id: 'single-arm-band-pulldown',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats'],
    secondary_muscles: ['biceps', 'teres major'],
    equipment: ['resistance band'],
    joint_stress: 'low',
    form_cues: ['Anchor the band high and hold it in one hand', 'Keep the arm fairly straight', 'Drive the elbow down and back toward the hip', 'One side at a time, matched reps'],
    coach_note_swap: 'One side at a time, so the stronger lat cannot quietly do the work for both.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'lat_isolation',
    unilateral: true,
    avg_duration_seconds: 38,
  },
  {
    name: 'Pull-Up Negatives',
    id: 'pull-up-negatives',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps'],
    secondary_muscles: ['rhomboids', 'lower trapezius', 'forearms'],
    equipment: ['pull-up bar'],
    joint_stress: 'moderate',
    // 21 Nov 2026 (CSCS): lowering your whole bodyweight under control needs a strength base a first-time trainee has
    // not built; a beginner pulls on a pulldown or the assisted machine first. Audit: 13% of beginner plans had these.
    capability_requirement: { minExperience: 'novice', regression: 'Pull-Ups (Assisted)' },
    form_cues: ['Jump or step to the top position, chin over the bar', 'Lower as slowly as you can — aim for five seconds', 'Stop the set when the lowering gets fast', 'Step back up, never drop'],
    coach_note_swap: 'The lowering half of a pull-up, which is the half you are strongest in — this is how most people earn their first one.',
    loads_joints: ['shoulder', 'elbow'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'vertical_pull',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Scapular Pull-Ups',
    id: 'scapular-pull-ups',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'rhomboids'],
    secondary_muscles: ['lower trapezius', 'forearms'],
    equipment: ['pull-up bar'],
    joint_stress: 'low',
    form_cues: ['Hang at full stretch with straight arms', 'Pull the shoulder blades down without bending the elbows', 'The movement is small — a few centimetres', 'Hold a second at the top'],
    coach_note_swap: 'Trains the first inch of a pull-up, which is the inch most people skip and then wonder why their shoulders ache.',
    loads_joints: ['shoulder'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'scapular_control',
    unilateral: false,
    avg_duration_seconds: 30,
  },

  // BODYWEIGHT CARDIO — 8 entries had <=2 alternatives at bodyweight, every
  // one of them because the catalogue's conditioning is machines and ropes.
  {
    name: 'High Knees',
    id: 'high-knees',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['quads', 'hip flexors', 'calves'],
    secondary_muscles: ['core', 'hamstrings'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Run on the spot, driving the knees to hip height', 'Stay on the balls of the feet', 'Arms drive as if sprinting', 'Quick and light, not heavy and stamping'],
    coach_note_swap: 'Sprint-like effort in one square metre, with nothing to buy.',
    loads_joints: ['knee', 'ankle', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'conditioning',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Jumping Jacks',
    id: 'jumping-jacks',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['calves', 'shoulders', 'quads'],
    secondary_muscles: ['glute medius', 'adductors'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Jump the feet wide as the arms go overhead', 'Land softly through the whole foot', 'Keep a steady rhythm you can hold', 'Step it out instead of jumping if the knees complain'],
    coach_note_swap: 'The lowest-friction conditioning there is — no space, no kit, no skill.',
    loads_joints: ['knee', 'ankle', 'shoulder', 'lower_back_axial'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'conditioning',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Shadow Boxing',
    id: 'shadow-boxing',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'rotational',
    primary_muscles: ['shoulders', 'core', 'calves'],
    secondary_muscles: ['triceps', 'forearms'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stay light on the feet, hands up', 'Turn the hips into every punch', 'Breathe out on each shot', 'Keep moving between combinations'],
    coach_note_swap: 'Genuine conditioning that is easy on the joints, and far less boring than running on the spot.',
    loads_joints: ['shoulder'],
    style_tags: ['combat', 'functional', 'hybrid'],
    substitution_group: 'conditioning',
    unilateral: false,
    avg_duration_seconds: 60,
  },
  {
    name: 'Bear Crawl',
    id: 'bear-crawl',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['shoulders', 'core', 'quads'],
    secondary_muscles: ['triceps', 'chest', 'glutes'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Hands under shoulders, knees under hips and hovering', 'Move the opposite hand and foot together', 'Keep the hips low and still — no swaying', 'Short distances, then turn around'],
    coach_note_swap: 'Conditioning that also asks the shoulders and trunk to hold position — harder than it looks in ten seconds.',
    loads_joints: ['shoulder', 'wrist', 'knee'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'conditioning',
    unilateral: false,
    avg_duration_seconds: 45,
  },
  {
    name: 'Skater Bounds',
    id: 'skater-bounds',
    movement_pattern: 'cardio',
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'lateral',
    primary_muscles: ['glutes', 'quads', 'calves'],
    secondary_muscles: ['adductors', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Bound sideways from one foot to the other', 'Land softly and hold a beat before bounding back', 'Let the free leg swing behind you', 'Width before speed'],
    coach_note_swap: 'Sideways conditioning, which almost nothing else in a home session trains.',
    loads_joints: ['knee', 'ankle', 'hip', 'lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'conditioning',
    unilateral: true,
    avg_duration_seconds: 40,
  },

  // BODYWEIGHT HAMSTRING — 7 entries had <=2 at bodyweight; every existing
  // hamstring curl in the catalogue needs a machine, a band or a slider.
  {
    name: 'Prone Hamstring Curl (Bodyweight)',
    id: 'prone-hamstring-curl-bodyweight',
    movement_pattern: 'isolation_hamstring',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'none',
    primary_muscles: ['hamstrings'],
    secondary_muscles: ['calves', 'glutes'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Lie face down, legs straight', 'Curl one heel toward the backside, squeezing hard at the top', 'Fight the return down slowly', 'The tension comes from squeezing, not from speed'],
    coach_note_swap: 'No machine and no band — the hamstring works against the effort you put into the squeeze.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional'],
    substitution_group: 'leg_curl',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  {
    name: 'Single-Leg Glute Bridge',
    id: 'single-leg-glute-bridge',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['glute medius', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Lie on your back, one foot planted, the other knee hugged in', 'Drive through the planted heel until the hips are level', 'Do not let the free hip drop', 'Lower under control, matched reps each side'],
    coach_note_swap: 'One leg at a time turns an easy bridge into real work, with no load to add.',
    loads_joints: ['hip', 'knee'],
    style_tags: ['functional', 'bodybuilding', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: true,
    avg_duration_seconds: 38,
  },
  {
    name: 'Bodyweight Hip Hinge to Wall',
    id: 'bodyweight-hip-hinge-to-wall',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['hamstrings', 'glutes'],
    secondary_muscles: ['erectors'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand a forearm from a wall, facing away', 'Push the hips back until they touch the wall', 'Keep the back flat and the shins upright', 'Stand tall by squeezing the glutes'],
    coach_note_swap: 'Teaches the hinge itself, which is the movement most people get wrong before they ever add weight.',
    loads_joints: ['hip'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 30,
  },

  // BODYWEIGHT QUAD AND CALF — 5 entries each had <=2 at bodyweight.
  {
    name: 'Reverse Nordic Curl',
    id: 'reverse-nordic-curl',
    movement_pattern: 'isolation_quad',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'none',
    primary_muscles: ['quads'],
    secondary_muscles: ['hip flexors', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Kneel tall, squeeze the glutes so the hips stay open', 'Lean backwards slowly, only as far as you can control', 'Pull yourself upright with the thighs', 'Go nowhere near your limit on the first session'],
    coach_note_swap: 'The hardest quad exercise that needs nothing at all — go short of your limit, it is very easy to overdo.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'functional'],
    // Gated WITH a regression, per CapabilityRequirement's contract: a novice
    // who meets neither must still have somewhere to land, or the pattern just
    // disappears for them. Wall Sit is the honest easier quad hold.
    capability_requirement: { minExperience: 'intermediate', regression: 'Wall Sit' },
    substitution_group: 'quad_isolation',
    unilateral: false,
    avg_duration_seconds: 36,
  },
  {
    name: 'Wall Sit March',
    id: 'wall-sit-march',
    movement_pattern: 'isolation_quad',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'none',
    primary_muscles: ['quads'],
    secondary_muscles: ['glutes', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Sit against the wall, thighs parallel to the floor', 'Lift one foot a few centimetres, then the other', 'Keep the hips at the same height throughout', 'Slow and even, not a jog'],
    coach_note_swap: 'A wall sit that keeps getting harder without adding a second of extra time.',
    loads_joints: ['knee'],
    style_tags: ['functional', 'bodybuilding'],
    substitution_group: 'knee_isometric',
    unilateral: false,
    avg_duration_seconds: 45,
  },
  {
    name: 'Single-Leg Calf Raise Hold',
    id: 'single-leg-calf-raise-hold',
    movement_pattern: 'isolation_calf',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'vertical',
    primary_muscles: ['calves'],
    secondary_muscles: ['peroneals', 'ankle stabilisers'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Rise onto one toe, fingertips on a wall for balance only', 'Hold at the very top, heel as high as it goes', 'Keep the knee straight', 'Come down slowly rather than dropping'],
    coach_note_swap: 'Holding the top is where a calf raise actually bites — most people rush straight through it.',
    loads_joints: ['ankle'],
    style_tags: ['bodybuilding', 'functional'],
    substitution_group: 'calf',
    unilateral: true,
    avg_duration_seconds: 40,
  },
  {
    name: 'Bent-Knee Calf Raise (Bodyweight)',
    id: 'bent-knee-calf-raise-bodyweight',
    movement_pattern: 'isolation_calf',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['calves'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand with the knees softly bent and keep them bent throughout', 'Push through the balls of the feet', 'Full range, pause at the top', 'Lower until the heels touch'],
    coach_note_swap: 'The bent knee shifts the work to the soleus, the calf muscle a straight-leg raise mostly misses.',
    loads_joints: ['ankle'],
    style_tags: ['bodybuilding'],
    substitution_group: 'calf',
    unilateral: false,
    avg_duration_seconds: 30,
  },

  // BODYWEIGHT PUSHING — horizontal_push had 3 entries at <=2, and Overhead
  // Press had only 3 alternatives at bodyweight.
  {
    name: 'Knee Push-Ups',
    id: 'knee-push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps', 'shoulders'],
    secondary_muscles: ['core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Knees down, but keep a straight line from knee to shoulder', 'Hands just wider than the chest', 'Lower until the chest is a fist from the floor', 'Do not let the hips sag or pike'],
    coach_note_swap: 'A real push-up with less of your bodyweight on it — added to REGRESSION_VARIATIONS so it is never offered as a sideways step to someone already pressing full ones.',
    loads_joints: ['shoulder', 'elbow', 'wrist'],
    style_tags: ['functional', 'bodybuilding', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // DOABLE ON DAY ONE (25 Dec 2026, plans-to-nine wave 1, item 2; first-block.ts decides who gets them and when). The wall
  // push-up is the first rung for a beginner most of whose body weight is too much for the arms. The three done on the
  // fists keep the wrist straight, so a sore wrist still has a push with no kit at all: the wrist participates (it holds)
  // and is not bent back under load, which is what the wrist flag keeps out. Given only where the plan holds no other push.
  {
    name: 'Wall Push-Ups',
    id: 'wall-push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['chest', 'triceps', 'shoulders'],
    secondary_muscles: ['core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Hands flat on a wall at chest height, a step back from it', 'Body in one straight line from heels to head', 'Bend the elbows until your nose is near the wall', 'Push away until the arms are straight; step further back to make it harder'],
    coach_note_swap: 'The first step of the push-up: the same movement with only a little of your weight on your arms.',
    loads_joints: ['shoulder', 'elbow', 'wrist'],
    style_tags: ['functional', 'bodybuilding', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Wall Push-Ups (Fists)',
    id: 'wall-push-ups-fists',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['chest', 'triceps', 'shoulders'],
    secondary_muscles: ['core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Fists on a folded towel against a wall at chest height, knuckles flat, wrists straight', 'Body in one straight line from heels to head', 'Bend the elbows until your nose is near the wall', 'Push away until the arms are straight'],
    coach_note_swap: 'The wall push-up with straight wrists: nothing bends back.',
    loads_joints: ['shoulder', 'elbow', 'wrist'],
    contraindicated_joints: ['shoulder', 'elbow'],
    style_tags: ['functional', 'bodybuilding', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Incline Push-Ups (Fists)',
    id: 'incline-push-ups-fists',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['chest', 'triceps', 'shoulders'],
    secondary_muscles: ['core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Fists on a folded towel on a sturdy worktop or step, knuckles flat, wrists straight', 'Body in one straight line from heels to head', 'Lower your chest towards your hands', 'Push back up; a lower surface makes it harder'],
    coach_note_swap: 'A push-up that keeps the wrists straight, with less of your weight on them.',
    loads_joints: ['shoulder', 'elbow', 'wrist'],
    contraindicated_joints: ['shoulder', 'elbow'],
    style_tags: ['functional', 'bodybuilding', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Push-Ups (Fists)',
    id: 'push-ups-fists',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps', 'shoulders'],
    secondary_muscles: ['core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Fists on a folded towel on the floor, knuckles flat, wrists straight', 'Body in one straight line from heels to head', 'Lower your chest to a fist from the floor', 'Push back up without the hips sagging'],
    coach_note_swap: 'The full push-up with the wrists straight instead of bent back.',
    loads_joints: ['shoulder', 'elbow', 'wrist'],
    contraindicated_joints: ['shoulder', 'elbow'],
    style_tags: ['functional', 'bodybuilding', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  // THE LAST PUSH LEFT (25 Dec 2026, wave 1): with a sore shoulder and no kit every press is out, and the week held no chest
  // work at all for sixteen weeks. A still squeeze with the arms in front and the elbows bent trains the chest with nothing
  // overhead, nothing held and nothing moving at the joint, so it carries no contraindication. Used only where the plan
  // holds no other push (exercise-plan.ts stageFirstBlockFilter); light and steady, never a maximal effort.
  {
    name: 'Cushion Chest Squeeze',
    id: 'cushion-chest-squeeze',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'horizontal',
    primary_muscles: ['chest'],
    secondary_muscles: ['shoulders'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Hold a cushion between your forearms in front of your chest, elbows bent and low', 'Squeeze it steadily, about half your effort', 'Keep the arms still and breathe normally', 'Ease off slowly at the end'],
    coach_note_swap: 'Chest work with the arms still and low, for when pressing is off the list.',
    loads_joints: ['shoulder'],
    contraindicated_joints: [],
    style_tags: ['functional', 'bodybuilding', 'combat', 'hybrid'],
    substitution_group: 'chest_isometric',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Wide Push-Ups',
    id: 'wide-push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'shoulders'],
    secondary_muscles: ['triceps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Hands noticeably wider than the shoulders', 'Elbows travel out at about forty-five degrees, not straight sideways', 'Chest leads on the way down', 'Stop the set when the hips start to sag'],
    coach_note_swap: 'More chest, less triceps than a standard push-up — the closest bodyweight answer to a wide-grip bench.',
    loads_joints: ['shoulder', 'elbow', 'wrist'],
    style_tags: ['bodybuilding', 'functional'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  // THE OVERHEAD PUSH A NEW TRAINEE CAN DO (25 Dec 2026, plans-to-nine wave 1; first-block.ts RAISED_PIKE). The full pike push-up
  // was the only overhead press with no kit, and it is too hard for a beginner; leaving it out left the week without its
  // pressing day. With the hands up on a worktop most of the weight stays on the feet, and the angle trains the same lift.
  {
    name: 'Pike Push-Ups (Hands Raised)',
    id: 'pike-push-ups-hands-raised',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['shoulders', 'triceps'],
    secondary_muscles: ['upper chest', 'upper traps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Hands on a sturdy worktop or table, feet back, hips bent and high', 'Lower your head towards your hands, only as far as you control', 'Press back up until the arms are straight, hips staying high', 'Walk the feet back to make it easier; use a lower surface to make it harder'],
    coach_note_swap: 'An overhead press with no kit, with most of your weight still on your feet.',
    loads_joints: ['shoulder', 'elbow', 'wrist'],
    style_tags: ['functional', 'bodybuilding', 'combat', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 34,
  },
  {
    name: 'Pike Push-Ups',
    id: 'pike-push-ups',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['shoulders', 'triceps'],
    secondary_muscles: ['upper chest', 'upper traps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Hands and feet down, hips high, body in an upside-down V', 'Lower the crown of the head toward the floor between the hands', 'Press back up without letting the hips drop', 'Raise the feet onto a step to make it harder'],
    coach_note_swap: 'The only genuine overhead press available with no equipment at all.',
    loads_joints: ['shoulder', 'elbow', 'wrist'],
    style_tags: ['functional', 'bodybuilding', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 34,
  },
  {
    name: 'Chair Dips',
    id: 'chair-dips',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps'],
    secondary_muscles: ['chest', 'anterior deltoid'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Hands on the edge of a solid chair behind you', 'Keep the back close to the chair the whole way down', 'Elbows point backwards, not out', 'Stop before the shoulders roll forward'],
    coach_note_swap: 'Triceps work with nothing but a chair. Come out of it the moment the shoulders start rolling forward.',
    loads_joints: ['elbow', 'shoulder'],
    style_tags: ['bodybuilding', 'functional'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 32,
  },

  // BODYWEIGHT LEGS — knee_dominant had 3 entries at <=2.
  {
    name: 'Tempo Air Squat',
    id: 'tempo-air-squat',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quads', 'glutes'],
    secondary_muscles: ['adductors', 'calves'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Take four full seconds to lower', 'Pause a beat at the bottom without bouncing', 'Stand up at normal speed', 'Fewer reps than you think — the clock is the load'],
    coach_note_swap: 'When there is no weight to add, time under tension is the load. Far harder than the rep count suggests.',
    loads_joints: ['knee', 'hip'],
    style_tags: ['functional', 'bodybuilding', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 45,
  },
  {
    name: 'Cossack Squat (Bodyweight)',
    id: 'cossack-squat-bodyweight',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['quads', 'glutes', 'adductors'],
    secondary_muscles: ['hamstrings', 'glute medius'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Stand wide, shift the weight over one leg and sit down into it', 'The other leg stays straight with the toes up', 'Keep the heel of the working leg down', 'Push back to the middle, then swap'],
    coach_note_swap: 'Sideways leg strength plus a genuine groin stretch — a direction almost nothing else in a home session trains.',
    loads_joints: ['knee', 'hip', 'ankle'],
    style_tags: ['functional', 'combat', 'hybrid'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Split Squat (Bodyweight)' },
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 42,
  },

  // WEIGHTED BACKPACK — allowed at EVERY tier, so each of these lands in all
  // four pools at once. isolation_shoulder had the only zero-alternative
  // entries in the catalogue before this round; trap and bicep were at <=2
  // across home_gym and minimalist both.
  {
    name: 'Backpack Lateral Raise',
    id: 'backpack-lateral-raise',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['lateral deltoid'],
    secondary_muscles: ['upper traps'],
    equipment: ['weighted backpack'],
    joint_stress: 'low',
    form_cues: ['Hold the backpack by a strap in each hand, arms at your sides', 'Raise to shoulder height, no higher', 'Lead with the elbows, not the hands', 'Lower slowly — this is where the work is'],
    coach_note_swap: 'A lateral raise needs very little weight, which is exactly what a backpack gives you.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional'],
    substitution_group: 'lateral_delt',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Backpack Shrug',
    id: 'backpack-shrug',
    movement_pattern: 'isolation_trap',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['traps'],
    secondary_muscles: ['mid traps', 'forearms'],
    equipment: ['weighted backpack'],
    joint_stress: 'low',
    form_cues: ['Hold the pack in front of you by both straps', 'Lift the shoulders straight up toward the ears', 'No rolling — up and down only', 'Pause at the top, lower fully'],
    coach_note_swap: 'Shrugs want load more than range, and a loaded pack supplies it at any equipment level.',
    loads_joints: ['shoulder', 'neck'],
    style_tags: ['bodybuilding'],
    substitution_group: 'shrug',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Backpack Curl',
    id: 'backpack-curl',
    movement_pattern: 'isolation_bicep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['biceps'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['weighted backpack'],
    joint_stress: 'low',
    form_cues: ['Hold the pack by the bottom or by both straps', 'Elbows pinned to your sides', 'Curl to the chest, squeeze, lower slowly', 'Do not swing the hips to help'],
    coach_note_swap: 'Biceps do not care what the weight is attached to.',
    loads_joints: ['elbow'],
    style_tags: ['bodybuilding'],
    substitution_group: 'bicep_curl',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Backpack Overhead Press',
    id: 'backpack-overhead-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['shoulders', 'triceps'],
    secondary_muscles: ['upper traps', 'core'],
    equipment: ['weighted backpack'],
    joint_stress: 'moderate',
    form_cues: ['Hold the pack at chest height against the body', 'Press straight overhead, ribs down', 'Lock out with the pack over the middle of the head', 'Lower under control to the chest'],
    coach_note_swap: 'A loadable overhead press for someone with no barbell and no dumbbells.',
    loads_joints: ['shoulder', 'elbow'],
    style_tags: ['functional', 'bodybuilding', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 34,
  },
  {
    name: 'Backpack Front Raise',
    id: 'backpack-front-raise',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['front deltoid'],
    secondary_muscles: ['upper chest', 'upper traps'],
    equipment: ['weighted backpack'],
    joint_stress: 'low',
    form_cues: ['Hold the pack in front of the thighs with both hands', 'Raise to eye level with straight arms', 'No leaning back to launch it', 'Lower all the way down each rep'],
    coach_note_swap: 'Front-delt work at whatever weight the pack happens to be, which for a raise is usually enough.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding'],
    substitution_group: 'front_delt',
    unilateral: false,
    avg_duration_seconds: 28,
  },

  // ---------------------------------------------------------------------------
  // THE MACHINE PACK, 3 Nov 2026 (Ashley: "I want more exercises and machine options"; docs/plans/machine-pack.md).
  // Measured first: single-leg work had no machine or cable option at all, quad isolation one machine, and several
  // patterns had one or two. Fifteen entries. Each entry fills one of those, is priced by an existing category (checked by
  // test:machine-pack), and excludes at least every joint its nearest existing entry excludes. Appended LAST so a tie
  // between equally good candidates still goes to the entry the app already had.
  // ---------------------------------------------------------------------------
  {
    name: 'Seated Dip Machine',
    id: 'seated-dip-machine',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['triceps', 'chest', 'anterior deltoid'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Sit tall with the back against the pad', 'Grip the handles beside the hips', 'Press down until the arms are straight', 'Let the handles rise only to where the shoulders stay comfortable'],
    coach_note_swap: 'The dip without your bodyweight in the way: the stack sets the load, so you can start light.',
    loads_joints: ['shoulder'],
    contraindicated_joints: ['elbow', 'shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'dip',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Machine Tricep Extension',
    id: 'machine-tricep-extension',
    movement_pattern: 'isolation_tricep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['triceps'],
    secondary_muscles: ['forearms'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Set the seat so the elbows line up with the machine\'s pivot', 'Upper arms stay flat on the pad', 'Straighten the arms fully', 'Lower under control, no bouncing at the bottom'],
    coach_note_swap: 'Triceps on a fixed path, so all the effort goes into the arm and none into balancing.',
    loads_joints: ['elbow'],
    contraindicated_joints: ['elbow'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'tricep_extension',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Cable Rear Delt Fly',
    id: 'cable-rear-delt-fly',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['rear deltoid', 'rhomboids'],
    secondary_muscles: ['mid traps'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Set one pulley at shoulder height and hold the handle in the opposite hand', 'Arm nearly straight, soft elbow', 'Sweep the arm out until the hand is in line with the shoulder', 'Return slowly without letting the stack touch down'],
    coach_note_swap: 'Rear-delt work with tension at the end of the movement, where a dumbbell has none.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'rear_delt',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  {
    name: 'Single-Arm Cable Row',
    id: 'single-arm-cable-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['forearms', 'core'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Set a single handle at waist height', 'Brace and keep the chest facing forward, no twisting', 'Pull the elbow back past the ribs', 'Let the shoulder blade travel forward on the way back'],
    coach_note_swap: 'One side at a time, so a weaker side cannot hide behind the stronger one.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'row',
    unilateral: true,
    avg_duration_seconds: 36,
  },
  {
    name: 'Iso-Lateral High Row',
    id: 'iso-lateral-high-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['lats', 'upper back', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'forearms'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Set the thigh pad so you are held down firmly', 'Chest up, reach high to the handles', 'Drive the elbows down and back', 'Return until the arms are long, keeping the chest still'],
    coach_note_swap: 'A row from above: more lats than a flat row, and each arm works its own lever.',
    loads_joints: ['shoulder', 'elbow'],
    contraindicated_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Iso-Lateral Pulldown',
    id: 'iso-lateral-pulldown',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['lats', 'biceps', 'teres major'],
    secondary_muscles: ['rhomboids', 'lower trapezius', 'forearms'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Set the thigh pad so you cannot lift off the seat', 'Reach up and let the shoulders rise into the stretch', 'Pull the elbows down to the sides', 'Control the handles back up'],
    coach_note_swap: 'A pulldown where each arm has its own handle, so the stronger side cannot do the work.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'vertical_pull',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Cable Y-Raise',
    id: 'cable-y-raise',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    // Counted as the side-raise it stands in for (3 Nov 2026, CSCS): it fills a lateral_delt slot, and listing the
    // lower traps made each set a full BACK set in the week's chest:back balance (455 of the grid's back sets, back:chest
    // 1.74 -> 1.81). The lower-trap work is real and is named in the swap note, not counted as pulling volume.
    primary_muscles: ['lateral deltoid'],
    secondary_muscles: ['rear deltoid', 'lower trapezius'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Set one pulley low and hold the handle in the opposite hand', 'Thumb up, arm nearly straight', 'Raise the hand up and out along the line of a Y', 'Stop at head height and lower slowly'],
    coach_note_swap: 'Side delts and the lower traps that hold the shoulder blade, with the cable working the whole lift.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'lateral_delt',
    unilateral: true,
    avg_duration_seconds: 28,
  },
  {
    name: 'Bayesian Cable Curl',
    id: 'bayesian-cable-curl',
    movement_pattern: 'isolation_bicep',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['biceps brachii (long head)'],
    secondary_muscles: ['brachialis', 'forearms'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Set a single handle low and face away from the stack', 'Step forward so the arm is drawn back behind you', 'Curl without letting the elbow drift forward', 'Lower all the way into the stretch'],
    coach_note_swap: 'The curl that loads the biceps hardest where it is longest, which a standing dumbbell curl cannot.',
    loads_joints: [],
    contraindicated_joints: ['elbow'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bicep_curl',
    unilateral: true,
    avg_duration_seconds: 34,
  },
  {
    name: 'Leg Press Calf Raise',
    id: 'leg-press-calf-raise',
    movement_pattern: 'isolation_calf',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['gastrocnemius', 'soleus'],
    secondary_muscles: ['peroneals'],
    equipment: ['leg press machine'],
    joint_stress: 'low',
    form_cues: ['Balls of the feet on the bottom edge of the platform', 'Legs straight but not locked, safety catches on', 'Push the platform away through the big toes', 'Lower until the heels stretch, then pause'],
    coach_note_swap: 'A calf raise with no load on the spine, on a machine most gyms already have.',
    loads_joints: [],
    contraindicated_joints: ['ankle'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'calf',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Smith Machine Split Squat',
    id: 'smith-machine-split-squat',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'glute medius'],
    equipment: ['smith machine'],
    joint_stress: 'moderate',
    form_cues: ['Bar on the upper back, one foot forward, one back', 'Drop the back knee straight down', 'Front shin stays fairly upright', 'Drive up through the front foot'],
    coach_note_swap: 'Single-leg work with the balance taken care of, so you can load it properly.',
    loads_joints: ['knee'],
    // 21 Nov 2026 (his "yes fix all four", CSCS): the load rests on the shoulders/spine or swings the lower back
    // under load, so a bad back is kept off it (belt squat, leg press, seated calf raise and pull-through instead).
    contraindicated_joints: ['ankle', 'hip', 'knee', 'lower_back_axial'],
    style_tags: ['bodybuilding', 'hybrid'],
    // The empty Smith bar is the lightest it can go (about 20kg), well above a beginner's 4kg dumbbells on the same
    // movement; a beginner gets the dumbbell version.
    capability_requirement: { minExperience: 'intermediate', regression: 'Bulgarian Split Squats' },
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 38,
  },
  {
    name: 'Single-Leg Leg Press',
    id: 'single-leg-leg-press',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['quadriceps', 'glutes'],
    secondary_muscles: ['hamstrings', 'adductors'],
    equipment: ['leg press machine'],
    joint_stress: 'low',
    form_cues: ['One foot in the middle of the platform, the other off to the side', 'Lower until the knee is near the chest, hips staying down', 'Knee tracks over the toes', 'Press through the whole foot'],
    coach_note_swap: 'One leg at a time on a machine: no balance to manage, and the weaker side gets its own work.',
    loads_joints: ['knee'],
    contraindicated_joints: ['hip', 'knee'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 36,
  },
  {
    name: 'Single-Leg Leg Extension',
    id: 'single-leg-leg-extension',
    movement_pattern: 'isolation_quad',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['quadriceps'],
    secondary_muscles: ['hip flexors'],
    equipment: ['machine'],
    joint_stress: 'low',
    form_cues: ['Knee lined up with the machine\'s pivot', 'Hold the handles and keep the hips down', 'Straighten the leg fully and squeeze', 'Lower slowly'],
    coach_note_swap: 'One leg at a time, so each quad does its own share.',
    loads_joints: ['knee'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'quad_isolation',
    unilateral: true,
    avg_duration_seconds: 34,
  },
  {
    name: 'Cable Glute Kickback',
    id: 'cable-glute-kickback',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['glute medius', 'core'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Ankle strap on, pulley at the bottom', 'Hold the frame and hinge forward slightly', 'Drive the heel back and up with the glute', 'Stop before the lower back arches'],
    coach_note_swap: 'Glute work on a cable most gyms have, when the kickback machine is not there.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  {
    name: 'Cable Crunch',
    id: 'cable-crunch',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'anti_extension',
    primary_muscles: ['rectus abdominis', 'obliques'],
    secondary_muscles: ['hip flexors'],
    equipment: ['cable machine'],
    joint_stress: 'moderate',
    form_cues: ['Kneel facing the stack with the rope beside your head', 'Hips stay still the whole set', 'Curl the ribs down towards the hips', 'Return slowly until the trunk is long'],
    coach_note_swap: 'Abs you can load and progress like any other muscle.',
    loads_joints: [],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'core_dynamic',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Half-Kneeling Single-Arm Dumbbell Press',
    id: 'half-kneeling-single-arm-dumbbell-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps', 'obliques'],
    secondary_muscles: ['upper traps', 'glutes'],
    equipment: ['dumbbell'],
    joint_stress: 'low',
    form_cues: ['Kneel on the side of the working arm, other foot forward', 'Squeeze the glute of the down knee and brace', 'Press straight up without leaning away', 'Lower to the shoulder under control'],
    coach_note_swap: 'An overhead press that also trains the trunk to stay still, and lets each arm work alone.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: true,
    avg_duration_seconds: 38,
  },

  // ---------------------------------------------------------------------------
  // THE EXERCISE LIBRARY, BATCH 1: BARBELL AND DUMBBELL (3 Nov 2026; Ashley's 1,001-exercise list,
  // docs/plans/exercise-library.md). Only movements a coach would prescribe as a DIFFERENT exercise, each copying the
  // exclusions of its nearest entry and priced by an existing category that prices it at or below what it should be
  // (test:exercise-library). Lighter variants of a lift the app has (front squat, incline and close-grip barbell bench,
  // squeeze press, renegade row, dumbbell front squat, suitcase deadlift, landmine squat) are NOT here: their category
  // would price them at the parent lift's full weight, so they wait for a pricing rule. Appended LAST, as every pack.
  // ---------------------------------------------------------------------------
  {
    name: 'Sumo Deadlift',
    id: 'sumo-deadlift',
    movement_pattern: 'hip_hinge',
    contraindicated_joints: ['hip', 'knee', 'lower_back_axial', 'wrist'],
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['glutes', 'adductors', 'hamstrings', 'quadriceps', 'erectors'],
    secondary_muscles: ['lats', 'traps', 'forearms'],
    equipment: ['barbell'],
    joint_stress: 'high',
    form_cues: ['Feet wide, toes turned out, shins close to the bar', 'Hands inside the knees, arms straight', 'Push the knees out over the toes and the floor away', 'Hips and shoulders rise together; stand tall and lock out'],
    coach_note_swap: 'A deadlift with a wide stance: more hips and inner thighs, a more upright back than the conventional pull.',
    loads_joints: ['lower_back_axial', 'knee', 'hip', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 45,
  },
  {
    name: 'Barbell Glute Bridge',
    id: 'barbell-glute-bridge',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['quads', 'adductors'],
    equipment: ['barbell'],
    joint_stress: 'low',
    form_cues: ['Lie on the floor with the bar over the hips, a pad under it', 'Feet flat, knees bent, heels close to the hips', 'Drive the hips up until the body is straight from knees to shoulders', 'Squeeze the glutes at the top, ribs down; lower slowly'],
    coach_note_swap: 'The hip thrust from the floor: no bench needed, a shorter range, the same glute work.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Push Press',
    id: 'push-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps', 'core'],
    secondary_muscles: ['upper traps', 'quads', 'glutes'],
    equipment: ['barbell', 'squat rack'],
    joint_stress: 'moderate',
    form_cues: ['Bar on the front of the shoulders, elbows just ahead of the bar', 'Dip a few inches by bending the knees, torso upright', 'Drive up hard through the legs and press the bar overhead in one move', 'Lock out with the bar over the middle of the foot; lower to the shoulders under control'],
    coach_note_swap: 'An overhead press with a push from the legs: more power, and more weight overhead than a strict press.',
    loads_joints: ['lower_back_axial', 'shoulder', 'wrist', 'neck'],
    contraindicated_joints: ['lower_back_axial', 'shoulder', 'wrist', 'neck'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Overhead Press' },
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Barbell Reverse Lunge',
    id: 'barbell-reverse-lunge',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'glute medius', 'calves'],
    equipment: ['barbell', 'squat rack'],
    joint_stress: 'moderate',
    form_cues: ['Bar on the upper back as for a squat, brace before you move', 'Step one foot back and lower until the back knee nearly touches the floor', 'Front shin stays close to upright, torso tall', 'Push through the front heel to stand; alternate or finish one side'],
    coach_note_swap: 'Single-leg work with the load on your back instead of in your hands, so your grip is never the limit.',
    loads_joints: ['knee', 'hip', 'lower_back_axial'],
    contraindicated_joints: ['ankle', 'hip', 'knee', 'lower_back_axial'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Dumbbell Reverse Lunge' },
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 40,
  },
  {
    name: 'Landmine Rotation',
    id: 'landmine-rotation',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['obliques', 'core', 'shoulders'],
    secondary_muscles: ['glutes', 'erectors'],
    equipment: ['barbell'],
    joint_stress: 'moderate',
    form_cues: ['Bar end in a corner or landmine, hold the other end at arm\'s length above the chest', 'Feet wide, arms long', 'Turn the hips and feet to swing the bar down to one hip', 'Bring it back over the top and across to the other side under control'],
    coach_note_swap: 'Turning strength for the trunk, driven from the hips, with the bar\'s length doing the loading.',
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_rotational',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Single-Arm Dumbbell Bench Press',
    id: 'single-arm-dumbbell-bench-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps', 'obliques'],
    equipment: ['dumbbell', 'bench'],
    joint_stress: 'low',
    form_cues: ['One dumbbell, lie with both feet planted wide', 'Free hand on your stomach; do not let the hips twist', 'Lower the dumbbell to the side of the chest', 'Press up over the shoulder; finish one side, then the other'],
    coach_note_swap: 'The dumbbell press one arm at a time: the trunk works to stop you rolling, and each side does its own share.',
    loads_joints: ['shoulder'],
    contraindicated_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: true,
    avg_duration_seconds: 40,
  },
  {
    name: 'Dumbbell Lateral Lunge',
    id: 'dumbbell-lateral-lunge',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['quadriceps', 'glutes', 'adductors'],
    secondary_muscles: ['hamstrings', 'glute medius'],
    equipment: ['dumbbells'],
    joint_stress: 'moderate',
    form_cues: ['Stand tall with a dumbbell in each hand', 'Take a wide step to one side and sit the hips back over that foot', 'Keep the other leg straight and both feet flat', 'Push off the bent leg to return; alternate sides'],
    coach_note_swap: 'Single-leg work sideways: the inner thighs and hips through a range forward lunges never reach.',
    loads_joints: ['knee', 'hip'],
    contraindicated_joints: ['ankle', 'hip', 'knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 38,
  },
  {
    name: 'Single-Leg Dumbbell RDL',
    id: 'single-leg-dumbbell-rdl',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['hamstrings', 'glutes'],
    secondary_muscles: ['erectors', 'glute medius', 'forearms'],
    equipment: ['dumbbell'],
    joint_stress: 'moderate',
    form_cues: ['One dumbbell in the hand opposite the standing leg', 'Soft knee, hinge at the hip as the free leg reaches back', 'Hips stay square to the floor, back flat', 'Stand by driving the hip forward; finish one side, then the other'],
    coach_note_swap: 'The Romanian deadlift on one leg: each hamstring works alone, and balance comes along for free.',
    loads_joints: ['hip', 'lower_back_axial'],
    contraindicated_joints: ['ankle', 'hip', 'lower_back_axial', 'wrist'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: true,
    avg_duration_seconds: 40,
  },
  {
    name: 'Dumbbell Woodchop',
    id: 'dumbbell-woodchop',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'rotational',
    primary_muscles: ['obliques', 'core', 'shoulders'],
    secondary_muscles: ['glutes', 'lats'],
    equipment: ['dumbbell'],
    joint_stress: 'low',
    form_cues: ['Hold one dumbbell in both hands by one shoulder', 'Turn the hips and pivot the back foot as you chop it down across to the opposite knee', 'Arms long, the turn comes from the trunk and hips', 'Return under control; finish one side, then the other'],
    coach_note_swap: 'The cable woodchop with a dumbbell: the same turning strength, no cable stack needed.',
    loads_joints: [],
    contraindicated_joints: [],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_rotational',
    unilateral: false,
    avg_duration_seconds: 28,
  },

  // ---------------------------------------------------------------------------
  // THE LIGHTER VARIANTS (3 Nov 2026, docs/plans/variant-pricing.md). Held back from batch 1 because their category
  // priced them at the parent lift's full weight; each now carries `price_fraction`, its share of that price, taken at
  // the LOW end of the usual coaching ratio (basis in the plan). Landmine Squat stays out: the unit of its number is
  // not settled.
  // ---------------------------------------------------------------------------
  {
    name: 'Front Squat',
    id: 'front-squat',
    movement_pattern: 'knee_dominant',
    contraindicated_joints: ['hip', 'knee', 'lower_back_axial', 'wrist'],
    mechanics_tier: 'tier1_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'core'],
    secondary_muscles: ['erectors', 'adductors', 'upper back'],
    equipment: ['barbell', 'squat rack'],
    joint_stress: 'high',
    form_cues: ['Bar on the front of the shoulders, elbows high, fingertips under the bar', 'Brace, then sit straight down between the heels', 'Chest and elbows stay up the whole way', 'Drive up through the middle of the foot'],
    coach_note_swap: 'A squat with the bar in front: a more upright back, more quads, and less load on the lower back than the back squat.',
    loads_joints: ['knee', 'lower_back_axial', 'wrist'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Goblet Squats' },
    price_fraction: 0.8,
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 45,
  },
  {
    name: 'Incline Barbell Bench Press',
    id: 'incline-barbell-bench-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['upper chest', 'anterior deltoid', 'triceps'],
    equipment: ['barbell', 'incline bench'],
    joint_stress: 'moderate',
    form_cues: ['Bench at 30 to 45 degrees, eyes under the bar', 'Shoulder blades pulled back and down', 'Lower the bar to the top of the chest', 'Press up and slightly back over the shoulders'],
    coach_note_swap: 'The bench press on an incline: more upper chest and front shoulder, a little lighter than the flat bar.',
    loads_joints: ['shoulder', 'wrist'],
    contraindicated_joints: ['shoulder', 'wrist'],
    price_fraction: 0.8,
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 38,
  },
  {
    name: 'Close-Grip Bench Press',
    id: 'close-grip-bench-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['triceps', 'chest', 'anterior deltoid'],
    equipment: ['barbell', 'bench'],
    joint_stress: 'moderate',
    form_cues: ['Hands just inside shoulder width, not touching', 'Elbows tucked close to the body', 'Lower the bar to the lower chest', 'Press up by straightening the elbows hard'],
    coach_note_swap: 'The bench press with a narrow grip: the triceps do more of the work, so it is a little lighter.',
    loads_joints: ['shoulder', 'wrist', 'elbow'],
    contraindicated_joints: ['shoulder', 'wrist', 'elbow'],
    price_fraction: 0.85,
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 38,
  },
  {
    name: 'Dumbbell Squeeze Press',
    id: 'dumbbell-squeeze-press',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'triceps', 'anterior deltoid'],
    equipment: ['dumbbells', 'bench'],
    joint_stress: 'low',
    form_cues: ['Palms facing, press the two dumbbells together hard', 'Keep them touching the whole set', 'Lower to the middle of the chest', 'Press straight up, still squeezing'],
    coach_note_swap: 'A dumbbell press with the bells squeezed together: the chest works the whole way, with a lighter weight.',
    loads_joints: ['shoulder'],
    contraindicated_joints: ['shoulder'],
    price_fraction: 0.6,
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Renegade Row',
    id: 'renegade-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'anti_rotation',
    primary_muscles: ['lats', 'upper back', 'core', 'obliques'],
    secondary_muscles: ['rear deltoid', 'biceps', 'forearms'],
    equipment: ['dumbbells'],
    joint_stress: 'moderate',
    form_cues: ['Push-up position on two dumbbells, feet wide', 'Row one dumbbell to the hip without letting the hips turn', 'Set it down softly, then the other side', 'If the hips rock, widen the feet or go lighter'],
    coach_note_swap: 'A row from a plank: the back pulls while the trunk stops you rolling, so it is much lighter than a supported row.',
    loads_joints: ['shoulder', 'wrist', 'lower_back_axial'],
    contraindicated_joints: ['shoulder', 'wrist', 'lower_back_axial'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Dumbbell Rows' },
    price_fraction: 0.45,
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: true,
    avg_duration_seconds: 40,
  },
  {
    name: 'Dumbbell Front Squat',
    id: 'dumbbell-front-squat',
    movement_pattern: 'knee_dominant',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'core'],
    secondary_muscles: ['erectors', 'adductors'],
    equipment: ['dumbbells'],
    joint_stress: 'moderate',
    form_cues: ['Two dumbbells, one resting on each shoulder, elbows forward', 'Brace, then sit straight down', 'Chest stays up, knees track over the toes', 'Drive up through the middle of the foot'],
    coach_note_swap: 'A squat with a dumbbell on each shoulder: heavier than one goblet bell, no rack or bar needed.',
    loads_joints: ['knee', 'hip'],
    contraindicated_joints: ['knee', 'hip'],
    price_fraction: 0.4,
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'squat',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  {
    name: 'Suitcase Deadlift',
    id: 'suitcase-deadlift',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'anti_rotation',
    primary_muscles: ['glutes', 'hamstrings', 'obliques', 'quadratus lumborum'],
    secondary_muscles: ['quads', 'traps', 'forearms'],
    equipment: ['dumbbell'],
    joint_stress: 'moderate',
    form_cues: ['One dumbbell beside one foot', 'Hinge and bend the knees to grip it, shoulders level', 'Stand up without leaning toward or away from the weight', 'Finish one side, then the other'],
    coach_note_swap: 'A deadlift with the weight in one hand: the trunk works to keep you straight, so it is much lighter than a barbell pull.',
    loads_joints: ['lower_back_axial', 'hip', 'knee', 'wrist'],
    contraindicated_joints: ['hip', 'knee', 'lower_back_axial', 'wrist'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Romanian Deadlifts' },
    price_fraction: 0.6,
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: true,
    avg_duration_seconds: 40,
  },
  // ---------------------------------------------------------------------------------------------------------------
  // THE GYM MACHINES WITH NOTHING TO BE A VERSION OF (4 Nov 2026, her ruling "Machines swappable only", part 2;
  // docs/plans/machine-versions.md). Each is priced by an existing category, the Smith lifts as their barbell lifts (as
  // Smith Machine Squat is), and copies the exclusions of its nearest entry. Appended at the END so a tie still goes
  // to an entry the app already had. Left out: cable chest and shoulder presses (two stacks: one number would read as
  // the weight on each, the machine pack's named limit).
  {
    name: 'Smith Machine Romanian Deadlift',
    id: 'smith-machine-romanian-deadlift',
    movement_pattern: 'hip_hinge',
    contraindicated_joints: ['hip', 'lower_back_axial', 'wrist'],
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'diagonal',
    primary_muscles: ['hamstrings', 'glutes', 'erectors'],
    secondary_muscles: ['lats', 'forearms'],
    equipment: ['smith machine'],
    joint_stress: 'moderate',
    form_cues: ['Bar at hip height, unhook standing tall', 'Soft knees, push the hips back along the rails', 'Lower until you feel the hamstrings, back flat', 'Drive the hips forward to stand'],
    coach_note_swap: 'The Romanian deadlift on rails: the bar path is set for you, so the hamstrings do the thinking.',
    loads_joints: ['lower_back_axial', 'wrist'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 38,
  },
  {
    name: 'Smith Machine Bent-Over Row',
    id: 'smith-machine-bent-over-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['mid traps', 'erectors', 'forearms'],
    equipment: ['smith machine'],
    joint_stress: 'moderate',
    form_cues: ['Hinge until the torso is near 45 degrees, back flat', 'Pull the bar to the lower ribs', 'Squeeze the shoulder blades together at the top', 'Lower under control'],
    coach_note_swap: 'A barbell row on rails: the same pull, with the bar path held for you.',
    loads_joints: ['lower_back_axial', 'wrist'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'row',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  {
    name: 'Smith Machine Shrug',
    id: 'smith-machine-shrug',
    movement_pattern: 'isolation_trap',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['upper trapezius'],
    secondary_muscles: ['mid traps', 'forearms'],
    equipment: ['smith machine'],
    joint_stress: 'low',
    form_cues: ['Stand tall, bar at arm\'s length', 'Lift the shoulders straight up towards the ears', 'Pause at the top', 'Lower all the way'],
    coach_note_swap: 'Shrugs on rails: heavy traps work with nothing to balance.',
    loads_joints: ['neck'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'shrug',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Smith Machine Hip Thrust',
    id: 'smith-machine-hip-thrust',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['glutes', 'hamstrings'],
    secondary_muscles: ['quads', 'adductors'],
    equipment: ['smith machine', 'bench'],
    joint_stress: 'low',
    form_cues: ['Upper back on the bench, bar padded across the hips', 'Feet flat, shins vertical at the top', 'Drive the hips up until the body is straight', 'Squeeze the glutes, lower under control'],
    coach_note_swap: 'A hip thrust with the bar on rails: easier to set up and to load than a free bar.',
    loads_joints: ['hip'],
    contraindicated_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'hip_thrust',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  {
    name: 'Smith Machine Calf Raise',
    id: 'smith-machine-calf-raise',
    movement_pattern: 'isolation_calf',
    // 21 Nov 2026 (his "yes fix all four", CSCS): the load rests on the shoulders/spine or swings the lower back
    // under load, so a bad back is kept off it (belt squat, leg press, seated calf raise and pull-through instead).
    contraindicated_joints: ['ankle', 'lower_back_axial'],
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['gastrocnemius', 'soleus'],
    secondary_muscles: ['peroneals'],
    equipment: ['smith machine'],
    joint_stress: 'low',
    form_cues: ['Balls of the feet on a plate or step, bar across the upper back', 'Lower the heels for a full stretch', 'Rise as high as you can', 'Pause at the top'],
    coach_note_swap: 'Standing calf raises loaded on the Smith bar, when the calf machine is taken.',
    loads_joints: [],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'calf',
    unilateral: false,
    avg_duration_seconds: 28,
  },
  {
    name: 'Machine Pullover',
    id: 'machine-pullover',
    movement_pattern: 'vertical_pull',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'chest', 'serratus anterior'],
    secondary_muscles: ['triceps'],
    equipment: ['machine'],
    joint_stress: 'moderate',
    form_cues: ['Seat set so the shoulders line up with the machine\'s pivot', 'Elbows on the pads, arms long overhead', 'Sweep the elbows down to your sides', 'Return slowly to the stretch'],
    coach_note_swap: 'Lats without the biceps doing half the work, on a machine that holds the arc for you.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'lat_isolation',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Ab Crunch Machine',
    id: 'ab-crunch-machine',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'anti_extension',
    primary_muscles: ['rectus abdominis', 'obliques'],
    secondary_muscles: ['hip flexors'],
    equipment: ['machine'],
    joint_stress: 'moderate',
    form_cues: ['Seat set so the pads sit on the chest or the handles at the shoulders', 'Curl the ribs down towards the hips', 'Exhale as you crunch, pause', 'Return slowly until the trunk is long'],
    coach_note_swap: 'Abs you can load and progress, on a machine instead of a cable.',
    loads_joints: [],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'core_dynamic',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Cable Front Raise',
    id: 'cable-front-raise',
    movement_pattern: 'isolation_shoulder',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid'],
    secondary_muscles: ['upper chest', 'upper traps'],
    equipment: ['cable machine'],
    joint_stress: 'low',
    form_cues: ['Back to the low pulley, bar or rope between the legs', 'Arms long, raise to shoulder height', 'No swinging from the hips', 'Lower slowly against the cable'],
    coach_note_swap: 'Front raises with the cable keeping tension at the bottom, where a dumbbell goes slack.',
    loads_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'hybrid'],
    substitution_group: 'front_delt',
    unilateral: false,
    avg_duration_seconds: 26,
  },
  // -------------------------------------------------------------------------
  // EXERCISE LIBRARY BATCH 3: KETTLEBELL AND BODYWEIGHT (10 Nov 2026, docs/plans/exercise-library.md; his "Known kit +
  // a few" and the CSCS rules there). Each is a DIFFERENT exercise a coach prescribes, copies its nearest entry's
  // exclusions (a reason beside any it adds), is priced no heavier than its model, and is appended at the end so a tie
  // still goes to an entry the app already had. test:exercise-library-batch3.
  // -------------------------------------------------------------------------
  // The grinding hinge a kettlebell owner learns BEFORE the swing (the swing is ballistic and needs this pattern
  // first). Copies the Romanian deadlift's exclusions. Its name says "deadlift", which prices it as a barbell
  // deadlift, so it carries a fraction of that, measured to land at or under the heavy swing (the plan names it).
  {
    name: 'Kettlebell Deadlift',
    id: 'kettlebell-deadlift',
    movement_pattern: 'hip_hinge',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['glutes', 'hamstrings', 'erectors'],
    secondary_muscles: ['quads', 'forearms'],
    equipment: ['kettlebell'],
    joint_stress: 'low',
    form_cues: ['Bell on the floor between the feet, feet hip-width', 'Push the hips back and grip the handle with a flat back', 'Stand by driving the feet into the floor, bell close to the body', 'Lower it by pushing the hips back again, not by bending forward'],
    coach_note_swap: 'The hinge with one bell, slow and heavy: the pattern the swing is built on, with nothing to time.',
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: ['hip', 'lower_back_axial', 'wrist'],
    price_fraction: PRICE_FRACTION_KB_DEADLIFT,
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'hip_hinge',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // A kettlebell owner with no dumbbells had no press. One arm, as the half-kneeling dumbbell press, so priced per hand
  // in the overhead category exactly as that is. Copies the dumbbell shoulder press's exclusions.
  {
    name: 'Single-Arm Kettlebell Press',
    id: 'single-arm-kettlebell-press',
    movement_pattern: 'vertical_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['anterior deltoid', 'lateral deltoid', 'triceps', 'obliques'],
    secondary_muscles: ['upper traps', 'glutes'],
    equipment: ['kettlebell'],
    joint_stress: 'low',
    form_cues: ['Bell in the rack: handle in the palm, bell resting on the forearm', 'Squeeze the glutes and brace before you press', 'Press straight up until the arm is locked beside the ear', 'Lower back to the rack under control; finish one side, then the other'],
    coach_note_swap: 'One arm overhead with a bell: the shoulder works and the trunk stops you leaning away from it.',
    loads_joints: ['shoulder'],
    contraindicated_joints: ['shoulder'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'overhead_press',
    unilateral: true,
    avg_duration_seconds: 38,
  },
  // And no row without a bench. Bent over with the free hand on the knee, as the bent-over dumbbell row, so it copies
  // that row's lower-back exclusion; priced per hand in the row category.
  {
    name: 'Single-Arm Kettlebell Row',
    id: 'single-arm-kettlebell-row',
    movement_pattern: 'horizontal_pull',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['lats', 'rhomboids', 'rear deltoid', 'biceps'],
    secondary_muscles: ['forearms', 'core'],
    equipment: ['kettlebell'],
    joint_stress: 'moderate',
    form_cues: ['Staggered stance, free hand on the front knee, back flat', 'Let the bell hang under the shoulder', 'Pull the elbow back towards the hip', 'Lower until the arm is long; finish one side, then the other'],
    coach_note_swap: 'A one-arm row with nothing but the bell: the back works and the trunk holds you square.',
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'row',
    unilateral: true,
    avg_duration_seconds: 32,
  },
  // Bodyweight: a stepping-back lunge is kinder to the knee than a forward one and needs no kit. Copies the dumbbell
  // reverse lunge's exclusions (the stricter of its two models: a step back is balanced on one ankle).
  {
    name: 'Reverse Lunge (Bodyweight)',
    id: 'reverse-lunge-bodyweight',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'vertical',
    primary_muscles: ['quadriceps', 'glutes', 'hamstrings'],
    secondary_muscles: ['adductors', 'glute medius', 'calves'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand tall, hands on hips', 'Step one foot back and lower until the back knee nearly touches the floor', 'Front shin stays close to upright', 'Push through the front foot to stand; alternate legs'],
    coach_note_swap: 'A lunge stepping backwards: the same legs, and an easier ride for the front knee.',
    loads_joints: ['knee'],
    contraindicated_joints: ['ankle', 'hip', 'knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 34,
  },
  // Sideways single-leg work for someone with no kit; the Cossack squat is its harder, intermediate cousin.
  {
    name: 'Lateral Lunge (Bodyweight)',
    id: 'lateral-lunge-bodyweight',
    movement_pattern: 'single_leg',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'lateral',
    primary_muscles: ['quadriceps', 'glutes', 'adductors'],
    secondary_muscles: ['hamstrings', 'glute medius'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Stand tall with the feet together', 'Take a wide step to one side and sit the hips back over that foot', 'Keep the other leg straight and both feet flat', 'Push off the bent leg to return; alternate sides'],
    coach_note_swap: 'Single-leg work sideways: the inner thighs and hips through a range forward lunges never reach.',
    loads_joints: ['knee', 'hip'],
    contraindicated_joints: ['ankle', 'hip', 'knee'],
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'single_leg',
    unilateral: true,
    avg_duration_seconds: 36,
  },
  // Triceps for someone with no kit (chair dips load the front of the shoulder). The narrow hands load the elbows, so
  // it adds the elbow to the push-up's exclusions, exactly as the close-grip bench press does.
  {
    name: 'Close-Grip Push-Ups',
    id: 'close-grip-push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['triceps', 'chest', 'anterior deltoid', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Hands under the shoulders, a little narrower than a normal push-up', 'Body in one straight line from head to heels', 'Elbows brush the ribs on the way down', 'Press the floor away until the arms are straight'],
    coach_note_swap: 'Push-ups with the hands in: the triceps do more of the work.',
    loads_joints: ['shoulder', 'wrist', 'elbow'],
    contraindicated_joints: ['shoulder', 'wrist', 'elbow'],
    capability_requirement: { minExperience: 'novice', regression: 'Push-Ups' },
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  // Feet raised: more of the body's weight on the hands, the progression after the push-up for someone with no kit.
  {
    name: 'Decline Push-Ups',
    id: 'decline-push-ups',
    movement_pattern: 'horizontal_push',
    mechanics_tier: 'tier2_compound',
    prescription_type: 'reps',
    angle_vector: 'horizontal',
    primary_muscles: ['chest', 'anterior deltoid', 'triceps', 'core'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Feet up on a step, chair or sofa, hands on the floor', 'Body in one straight line, hips not sagging', 'Lower the chest to just above the floor', 'Press back up until the arms are straight'],
    coach_note_swap: 'Push-ups with the feet raised: more of your weight on your hands, so harder without adding kit.',
    loads_joints: ['shoulder', 'wrist'],
    contraindicated_joints: ['shoulder', 'wrist'],
    capability_requirement: { minExperience: 'novice', regression: 'Push-Ups' },
    style_tags: ['bodybuilding', 'functional', 'combat', 'hybrid'],
    substitution_group: 'bench_press',
    unilateral: false,
    avg_duration_seconds: 32,
  },
  // Core, no kit. The hollow hold works the front of the trunk harder than a plank; done badly it arches the lower
  // back, so a bad back is excluded (the plank has no exclusion; this is stricter on purpose).
  {
    name: 'Hollow Body Hold',
    id: 'hollow-body-hold',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'anti_extension',
    primary_muscles: ['rectus abdominis', 'transverse abdominis', 'hip flexors'],
    secondary_muscles: ['quads', 'obliques'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['Lie on your back and press the lower back into the floor', 'Lift the shoulders and the legs a few inches off the floor', 'Arms reach past the ears, or by the sides to make it easier', 'Hold, breathing, without letting the lower back lift'],
    coach_note_swap: 'A plank on your back: the front of the trunk works harder, and the lower back stays on the floor.',
    loads_joints: ['lower_back_axial'],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_stability',
    unilateral: false,
    avg_duration_seconds: 40,
  },
  // Anti-rotation with no band or cable (the Pallof press needs one). The plank position loads the wrists and
  // shoulders, so it copies the push-up's exclusions.
  {
    name: 'Plank Shoulder Taps',
    id: 'plank-shoulder-taps',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'anti_rotation',
    primary_muscles: ['obliques', 'transverse abdominis', 'shoulders'],
    secondary_muscles: ['rectus abdominis', 'glutes'],
    equipment: ['bodyweight'],
    joint_stress: 'low',
    form_cues: ['High plank, hands under the shoulders, feet wider than the hips', 'Lift one hand and touch the opposite shoulder', 'Hips stay level: no rocking side to side', 'Alternate hands slowly'],
    coach_note_swap: 'A plank that fights twisting: the trunk work a cable or band would give, with nothing but the floor.',
    loads_joints: ['shoulder', 'wrist'],
    contraindicated_joints: ['shoulder', 'wrist'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_stability',
    unilateral: false,
    avg_duration_seconds: 35,
  },
  // A side plank with the top leg on a bench: the inner thigh holds the body up. Long lever on the knee and the groin,
  // so it adds the hip and knee to the side plank's (empty) exclusions, and waits for intermediate with the side plank
  // as its regression.
  {
    name: 'Copenhagen Plank',
    id: 'copenhagen-plank',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'time',
    angle_vector: 'lateral',
    primary_muscles: ['adductors', 'obliques'],
    secondary_muscles: ['glute medius', 'rectus abdominis'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Side plank on the forearm, top leg resting on a bench or sofa', 'Knee on the bench to make it easier, ankle to make it harder', 'Lift the hips into a straight line and lift the bottom leg', 'Hold, then switch sides'],
    coach_note_swap: 'A side plank held up by the inner thigh: the groin strength runners and footballers are told to build.',
    loads_joints: ['hip', 'knee'],
    contraindicated_joints: ['hip', 'knee'],
    capability_requirement: { minExperience: 'intermediate', regression: 'Side Plank' },
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'core_stability',
    unilateral: true,
    avg_duration_seconds: 40,
  },
  // Lower abs with no machine or bar (hanging leg raises need a bar and an intermediate). Curls the spine, so it copies
  // the cable crunch's lower-back exclusion.
  {
    name: 'Reverse Crunch',
    id: 'reverse-crunch',
    movement_pattern: 'core',
    mechanics_tier: 'tier3_isolation',
    prescription_type: 'reps',
    angle_vector: 'anti_extension',
    primary_muscles: ['rectus abdominis', 'obliques'],
    secondary_muscles: ['hip flexors'],
    equipment: ['bodyweight'],
    joint_stress: 'moderate',
    form_cues: ['Lie on your back, knees bent at ninety degrees above the hips', 'Curl the hips off the floor, bringing the knees towards the chest', 'Lower slowly until the hips touch down', 'No swinging: the stomach does the lifting'],
    coach_note_swap: 'A crunch from the bottom up: the lower stomach works, with nothing to hang from.',
    loads_joints: [],
    contraindicated_joints: ['lower_back_axial'],
    style_tags: ['bodybuilding', 'functional', 'hybrid'],
    substitution_group: 'core_dynamic',
    unilateral: false,
    avg_duration_seconds: 30,
  },

]

/**
 * Candidates for swapping OUT `exerciseName`. `pool` must be a constraint-
 * filtered pool (getConstrainedPool(profile, exclusions) from
 * exercise-plan.ts) — equipment/injury/style/skill already applied — NOT
 * the raw EXERCISE_DATABASE. Passing the raw database here was the original
 * bug: it could suggest a barbell exercise to a bodyweight-only user, a
 * movement loading an injured joint, or something above the trainee's skill
 * level, because none of the 5-stage pipeline ran on the candidate list.
 *
 * `experience` applies the same "never a downgrade" regression guard
 * rotateVariation() uses at generation time (periodization.ts) — an
 * advanced lifter swapping out Barbell Squats should never be offered
 * Goblet Squats as a same-tier alternative.
 */

/**
 * The warm-up moves that are EXPLOSIVE prep (jumps, slams, plyo push-ups, swings), by substitution group. Everything
 * else in the primer tier is activation or mobility. Read by the plan (a few fast reps against ten controlled ones,
 * exercise-plan.ts movementPrepReps) and by the session kinds ("the explosive work", session-kind.ts).
 */
export const EXPLOSIVE_PREP_GROUPS: readonly string[] = ['explosive_lower', 'explosive_upper', 'swing']

/**
 * The nearest coaching-equivalent pattern when a movement's OWN pattern has
 * no eligible candidates left — a missing vertical press becomes a second
 * horizontal press, not an unrelated isolation exercise.
 *
 * Lives here, beside MovementPattern itself, rather than in exercise-plan.ts
 * where it started, because it now has two readers that reach a pattern dead
 * end by different routes: selectExercisesForTrack's required slots, and
 * getSmartReplacements below. It was one map with one reader when a slot
 * could only be orphaned at plan-BUILD time; a swap can orphan one too.
 */
export const NEAREST_PATTERN_FALLBACK: Partial<Record<MovementPattern, MovementPattern[]>> = {
  vertical_push: ['horizontal_push'],
  horizontal_push: ['vertical_push'],
  vertical_pull: ['horizontal_pull'],
  horizontal_pull: ['vertical_pull'],
  hip_hinge: ['knee_dominant', 'single_leg'],
  knee_dominant: ['hip_hinge', 'single_leg'],
  single_leg: ['knee_dominant', 'hip_hinge'],
  carry: ['core'],
  isolation_bicep: ['horizontal_pull'],
  isolation_tricep: ['horizontal_push'],
  isolation_shoulder: ['vertical_push'],
  // Traps mirror the shoulder entry above, on the pulling side — a shrug's
  // nearest relative is a row, not a press.
  isolation_trap: ['horizontal_pull', 'vertical_pull'],
  isolation_quad: ['knee_dominant'],
  isolation_hamstring: ['hip_hinge'],
  isolation_calf: ['knee_dominant'],
}

/**
 * When an INJURY has emptied a movement's own pattern AND its nearest
 * coaching equivalents, this is what is left to offer: substantial work that
 * trains something else entirely.
 *
 * WHY A THIRD STAGE EXISTS AT ALL. NEAREST_PATTERN_FALLBACK pairs pushing
 * with pushing and pulling with pulling, which is right when a pattern is
 * thin — but useless when the reason it is empty is that the joint those
 * patterns share is the injured one. A sore shoulder empties horizontal_push,
 * and the fallback sends it to vertical_push, which the same injury has also
 * emptied. Measured before this existed: a shoulder injury at bodyweight left
 * 35 exercises with no suggestion at all — every press, every triceps
 * movement, every raise — while the same injury with a full gym stranded
 * none. The person training at home who has just hurt themselves was the one
 * getting nothing.
 *
 * ASHLEY'S RULING, 30 Aug 2026, choosing between offering gentler pushing and
 * swapping the work out: "swap in different work". The app never suggests
 * loading a joint somebody has told us hurts, so the alternative to a press
 * is not an easier press — it is legs, core or pulling, said plainly.
 *
 * Deliberately excludes activation (warm-up movements are not a session's
 * work), cardio, and every isolation pattern: a small single-joint movement
 * is not an honest stand-in for a compound slot, and offering one would be
 * padding the list rather than answering the question.
 */
const CROSS_TRAINING_LAST_RESORT: MovementPattern[] = [
  'knee_dominant', 'hip_hinge', 'single_leg', 'horizontal_pull', 'vertical_pull', 'core', 'carry',
]

export function getSmartReplacements(
  exerciseName: string,
  pool: ExerciseEntry[],
  experience: TrainingExperience,
  exclusions: string[] = [],
  /**
   * The joints this trainee has flagged as hurting, for the NOTE only —
   * never for filtering, which `pool` has already done. Without it the
   * cross-training offer would appear with no explanation, and "here is a
   * squat instead of your bench press" is baffling unless the app says why.
   */
  restingJoints: string[] = [],
  /** The day's lifts' patterns (dayLiftPatterns), when the caller knows the day: a warm-up is swapped for one that suits it. */
  dayPatterns?: string[],
): { exercise: ExerciseEntry; note: string }[] {
  const current = EXERCISE_DATABASE.find(
    e => e.name.toLowerCase() === exerciseName.toLowerCase()
  )
  if (!current) return []

  const excludedSet = new Set(exclusions.map(e => e.toLowerCase()))
  excludedSet.add(exerciseName.toLowerCase())

  // A blanket "loaded -> bodyweight is always blocked" guard used to live
  // here (mirroring periodization.ts's rotateVariation, which keeps it —
  // automatic week-to-week rotation must never silently delete a trainee's
  // logged overload). A manual swap is a different situation: the user is
  // asking for this specific substitute (their equipment is busy), and
  // recomputeLoad (mesocycle-edit.ts) already throws away the outgoing
  // exercise's number and prescribes fresh for whatever's chosen — there is
  // no load to "carry over" and accidentally lose. What still needs
  // blocking is a genuine skill downgrade, and that's already covered by
  // two other checks: `pool` only contains exercises whose
  // capability_requirement this profile's experience already satisfies
  // (getConstrainedPool's skill stage), and the regression-guard line right
  // above already excludes named easier variants (REGRESSION_VARIATIONS)
  // for anyone past novice. Barbell Squats -> Air Squat is deliberately
  // allowed to fail this filter at every experience level below advanced
  // and blocked at advanced+ via that same regression-guard line, since
  // Air Squat is on that list.
  //
  // The same swap ALSO used to require the replacement stay within +-40%
  // of the outgoing exercise's estimated load (preservesRelativeLoad) —
  // right for automatic rotation (still enforced in rotateVariation), wrong
  // here for the identical reason: different equipment genuinely takes a
  // different number, and a fresh prescription is computed either way, so
  // there's no "stealth regression" to protect against on a manual pick.
  // A WARM-UP IS SWAPPED FOR ONE THAT SUITS THE SAME DAY (4 Dec 2026): every drill's pattern is 'activation', so this
  // list was every drill and Ankle Alphabet won a tie by catalogue order. The outgoing drill's own patterns stand in for
  // the day's (it was chosen for them); an injury drill being swapped out offers general prep, and a rehab drill for a
  // joint he has flagged keeps the other drills indicated for it.
  // A REHAB DRILL FOR A FLAGGED JOINT IS SWAPPED FOR A DRILL FOR THE SAME JOINT, and only that (the lead's review, SHOULD
  // 10): the slot exists for the joint, so a general warm-up in its place drops the rehab. Otherwise the day's lifts'
  // patterns (dayLiftPatterns) when the caller knows the day, else the outgoing drill's own (it was chosen for them).
  const currentIsPrimer = current.mechanics_tier === 'primer'
  const rehabJoints = currentIsPrimer ? new Set(restingJoints.filter(j => isIndicatedFor(current, new Set([j])))) : new Set<string>()
  const warmupFits = (e: ExerciseEntry) => {
    if (!currentIsPrimer) return true
    // A warm-up slot takes a warm-up drill: never a lift, never cross-training.
    if (e.mechanics_tier !== 'primer') return false
    if (rehabJoints.size > 0) return isIndicatedFor(e, rehabJoints)
    const patterns = dayPatterns && dayPatterns.length > 0 ? dayPatterns : (current.primer_pattern_affinity ?? [])
    return patterns.length === 0 ? (e.primer_pattern_affinity ?? []).length > 0 : warmupSuitsDay(e, patterns)
  }
  const eligible = (e: ExerciseEntry, patterns: MovementPattern[], easierToo = false) => {
    if (excludedSet.has(e.name.toLowerCase())) return false
    if (!patterns.includes(e.movement_pattern)) return false
    if (!warmupFits(e)) return false
    if (e.name === current.name) return false
    if (!easierToo && isRegressionFor(e.name, experience) && !isRegressionFor(current.name, experience)) return false
    return true
  }

  // Same pattern first, always — a swap should stay the same KIND of movement.
  let candidates = pool.filter(e => eligible(e, [current.movement_pattern]))

  // Only when that comes back empty: the nearest coaching-equivalent pattern,
  // rather than dropping the slot.
  //
  // REGRESSION THIS FIXES, caught by test:injury-rebuild after it had already
  // shipped: splitting isolation_trap out of isolation_shoulder left the trap
  // pattern holding exactly two movements, both shrugs, and both
  // contraindicated for a NECK injury. So a neck-injured trainee's shrug
  // slots had no same-pattern replacement and were dropped outright — 32 of
  // them — which reads downstream as "a whole movement pattern was wiped" and
  // forced a full plan rebuild over what is genuinely a thinning injury.
  // Before the split those slots fell back to lateral raises, which a neck
  // injury permits, so nothing had ever exercised this path.
  //
  // The general bug is that this filter demanded an exact pattern match with
  // no fallback at all, while plan-build has had NEAREST_PATTERN_FALLBACK for
  // exactly this since long before traps existed. Any thin pattern could hit
  // the same wall; traps are just the one that did.
  // A WARM-UP NEVER FALLS THROUGH TO OTHER WORK (the lead's review, SHOULD 9): warmupFits refuses anything that is not
  // a warm-up drill, so the two stages below can only ever add drills for one; a whole-body pulse raiser already suits
  // any day (warmupSuitsDay), so it is in the first stage whenever the pool has one.
  if (candidates.length === 0) {
    const fallback = NEAREST_PATTERN_FALLBACK[current.movement_pattern] ?? []
    if (fallback.length > 0) candidates = pool.filter(e => eligible(e, fallback))
    // THE EASIER VERSION BEFORE DIFFERENT WORK (25 Dec 2026, the lead's CSCS decision: a travel week still holds a pull). The
    // easier-version guard is for a gym full of better ones: away with no kit, an intermediate's only row is the towel row, and
    // refusing it gave her a step-up in every pulling slot and a week with no pulling at all.
    if (candidates.length === 0) candidates = pool.filter(e => eligible(e, [current.movement_pattern], true))
    if (candidates.length === 0 && fallback.length > 0) candidates = pool.filter(e => eligible(e, fallback, true))
  }

  // THIRD STAGE — see CROSS_TRAINING_LAST_RESORT. Both stages above can come
  // back empty together, because they are related patterns sharing a joint,
  // and an injury takes the joint rather than the pattern. Crossing to
  // different work is the only remaining honest answer; the alternative the
  // app used to give was an empty list.
  //
  // Flagged so the note can say WHY. A cross-training suggestion presented
  // like an ordinary swap reads as the app having lost the plot.
  let isCrossTraining = false
  if (candidates.length === 0) {
    candidates = pool.filter(e => eligible(e, CROSS_TRAINING_LAST_RESORT))
    isCrossTraining = candidates.length > 0
  }

  const scored = candidates.map(candidate => {
    let score = 0
    // THE SAME MOVEMENT OUTRANKS THE SAME TIER (the lead's QA walker, 11 Dec 2026): a Cable Pull-Through's swap list put a
    // glute kickback, a multi-hip and the hip machines above a Romanian deadlift, a good morning, a back extension and a
    // swing, because tier was worth 3 and nothing rewarded doing the same thing. A candidate in the outgoing lift's own
    // substitution group (the same movement) now scores more than a tier match can.
    if (candidate.substitution_group === current.substitution_group) score += 4
    if (candidate.mechanics_tier === current.mechanics_tier) score += 3
    if (candidate.joint_stress === current.joint_stress) score += 1
    if (candidate.joint_stress === 'low' && current.joint_stress !== 'low') score += 2
    const muscleOverlap = candidate.primary_muscles.filter(m =>
      current.primary_muscles.includes(m)
    ).length
    score += muscleOverlap

    let note = candidate.coach_note_swap || ''
    if (candidate.joint_stress === 'low' && current.joint_stress !== 'low') {
      note = `Lower joint stress alternative. ${note}`
    }
    if (isCrossTraining) {
      // TWO REASONS LAND HERE AND THEY NEED DIFFERENT SENTENCES. An injury
      // empties the pattern, and so does simply owning no equipment — a
      // bodyweight trainee's Lateral Raises have no same-pattern and no
      // vertical-push alternative either, with nothing sore anywhere.
      //
      // The first version of this said "this rests your sore shoulder" in
      // both cases, which for the equipment case is the app inventing an
      // injury the trainee never reported. Caught by reading the measured
      // numbers rather than the intent: the five no-injury zeros closed too,
      // and they had no business being explained by an injury.
      const joints = [...new Set(restingJoints)]
      const why = joints.length === 0
        ? 'Different work — nothing in that movement fits the equipment you have, so this trains something else instead.'
        : `Different work — this rests ${
            joints.length === 1
              ? `your ${joints[0].replace(/_/g, ' ')}`
              : `your ${joints.slice(0, -1).map(j => j.replace(/_/g, ' ')).join(', ')} and ${joints[joints.length - 1].replace(/_/g, ' ')}`
          } rather than training around it.`
      note = `${why} ${note}`.trim()
    }

    return { exercise: candidate, score, note }
  })

  scored.sort((a, b) => b.score - a.score)
  // NO CAP, and the history is the argument for that.
  //
  // This was a hard 5, which dead-ended a real user's swap: flat bench busy,
  // only incline offered, also busy, and decline bench — which conflicts with
  // nothing — never made the cut. The fix then was to raise it to 8. A second
  // real gym session then dead-ended at 8, on chest again: 14 legitimate
  // alternatives existed and 6 were withheld.
  //
  // Raising it a third time would be the same mistake a third time, and the
  // number was never the problem — a COUNT is the wrong mechanism for "don't
  // overwhelm the trainee". Truncating a ranked list silently discards real
  // options and looks identical, from the outside, to a catalogue that has
  // run out. SwapDialog is where the "don't overwhelm" job belongs and it
  // already does it properly: it shows the top few and offers "Show N more",
  // which now reaches everything eligible instead of everything up to 8.
  //
  // Unbounded is safe here because the list is already constrained hard
  // upstream — same movement pattern, this trainee's equipment, no skill
  // regression, no injury conflict. The widest pattern in the catalogue
  // yields 14. See `npm run report:swap-coverage`.
  return scored.map(({ exercise, note }) => ({ exercise, note }))
}

/**
 * The joints that actually disqualify this movement for an injured trainee.
 * Falls back to loads_joints when contraindicated_joints is absent, so an
 * un-reviewed entry keeps its historical (conservative) behaviour.
 *
 * Every injury filter reads THIS, never loads_joints directly — that's what
 * keeps "participates" and "is unsafe" from collapsing back into one idea.
 */
/** Injury code -> flagged joint tags. ONE map, read by the plan's injury filter and the load prescription. */
export const INJURED_JOINTS: Record<string, string[]> = {
  lower_back: ['lower_back_axial'],
  knees: ['knee'],
  shoulders: ['shoulder'],
  neck: ['neck'],
  wrists: ['wrist'],
  // hips/elbows/ankles were collected at onboarding and mapped to NOTHING, so
  // a plan built for someone with a bad hip came out byte-for-byte identical
  // to a healthy person's — they were still handed Deadlifts. Three of the
  // eight injuries a user can report did nothing at all, and the comment that
  // used to sit here said so without anyone acting on it.
  hips: ['hip'],
  elbows: ['elbow'],
  ankles: ['ankle'],
}

/**
 * REHAB ONLY (his "fix the four leftovers in her plan too", 21 Nov 2026; CSCS, mine). Physio drills for a joint that
 * is hurting: tendon loading for a tennis elbow, a quad set and a terminal knee extension for a knee, shin work after an
 * ankle sprain. Given to somebody with nothing wrong they spend a warm-up, or the day's quad exercise, on a problem
 * they do not have. Measured on 2,048 plans with no injury: each of the six forearm and ankle drills in about 469 of
 * them as the day's warm-up, the quad set in 458 and the terminal knee extension in 290. They stay in the plan of
 * anyone whose injury they are indicated for (`indicated_joints`), and in the free search for anyone.
 * The everyday prep drills (scapular push-ups, wall slides, band pull-aparts, wrist circles) are not on this list.
 */
export const REHAB_ONLY: ReadonlySet<string> = new Set([
  'Eccentric Wrist Extension', 'Forearm Pronation-Supination', 'Isometric Grip Squeeze', 'Banded Wrist Flexion',
  'Banded Wrist Extension', 'Banded Ankle Dorsiflexion', 'Seated Short-Arc Quad Set', 'Banded Terminal Knee Extension',
  // 4 Dec 2026 (his Upper Pull & Core day opened with it, no injury): ankle rehab in all but name. Reached only for a
  // flagged ankle (pickRehabMovement), never the ordinary warm-up slot.
  'Ankle Alphabet',
  // 21 Nov 2026: a patellar-tendon isometric, timed holds against a band; for a healthy knee a squat does its job better.
  'Spanish Squat',
])

/** True when a plan should hold this exercise only for someone whose injury it treats. */
export function isRehabOnly(entry: Pick<ExerciseEntry, 'name'> & { parent?: string }): boolean {
  return REHAB_ONLY.has(entry.name) || (!!entry.parent && REHAB_ONLY.has(entry.parent))
}

/**
 * EVERY JUMP, BOUND AND LANDING LOADS THE LOWER BACK (28 Dec 2026, the lead's CSCS rule, from the paired mark): box and broad jumps
 * opened the sessions of a man with a sore back, because the catalogue named only his knees. A landing is two to several
 * times body weight taken up through a braced trunk, so the nine moves of pregnancy-rules.ts PREGNANCY_IMPACT carry
 * `lower_back_axial`, and the injuries rule keeps them out on every road, warm-up included. test:paired-fixes holds the two lists together.
 */
export function contraindicatedJoints(entry: ExerciseEntry): string[] {
  return entry.contraindicated_joints ?? entry.loads_joints
}

/**
 * Plain English for a joint tag, for anything a trainee reads.
 *
 * The tags are internal strings and one of them is not a phrase: rendering
 * `lower_back_axial` by swapping underscores for spaces produces "lower back
 * axial", which is what the two injury sentences in exercise-plan.ts did.
 * That was ALREADY SHIPPING on the contraindication branch — anyone with a
 * bad back looking at a conflicting exercise read "Loads your lower back
 * axial — you've flagged an injury there." It is not a new bug, it is one
 * this work would have doubled.
 *
 * Same rule as the meal refusals: the trainee sees English, never a tag name.
 * Unknown tags fall back to the underscore swap, which is right for every
 * single-word joint (`hip`, `knee`, `wrist`) and keeps a newly added tag
 * readable rather than blank.
 */
const JOINT_DISPLAY_NAME: Record<string, string> = {
  lower_back_axial: 'lower back',
}

export function jointDisplayName(joint: string): string {
  return JOINT_DISPLAY_NAME[joint] ?? joint.replace(/_/g, ' ')
}

/** Several joints, written the way a person would say them: "knee and lower back". */
export function jointListDisplay(joints: string[]): string {
  const names = joints.map(jointDisplayName)
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** True when this movement is prep/rehab work FOR one of the flagged joints — it should be actively included, not merely allowed. */
export function isIndicatedFor(entry: ExerciseEntry, flaggedJoints: Set<string>): boolean {
  return (entry.indicated_joints ?? []).some(j => flaggedJoints.has(j))
}

/**
 * DOES THIS WARM-UP DRILL SUIT A DAY OF THESE PATTERNS (4 Dec 2026, his Upper Pull & Core day opened with Ankle
 * Alphabet, no injury). CSCS (the lead's): a day's warm-up row only ever comes from warm-ups that suit the day's
 * patterns (primer_pattern_affinity); a whole-body pulse raiser (affinity 'cardio': step touches, marches, swings) is
 * general prep and suits any day; a drill with no warm-up pattern at all is an injury drill and never fills the
 * ordinary slot (the injury rehab slot, pickRehabMovement, is a separate route and is not asked this). One rule for
 * generation, block rotation, swap and rebuild.
 */
export function warmupSuitsDay(entry: ExerciseEntry, dayPatterns: Iterable<string>): boolean {
  const affinity = entry.primer_pattern_affinity ?? []
  if (affinity.length === 0) return false
  if (affinity.includes('cardio')) return true
  const day = new Set(dayPatterns)
  return affinity.some(p => day.has(p))
}

/**
 * THE DAY'S PATTERNS, ONE DEFINITION for every route that picks a warm-up (the lead's review, 4 Dec 2026): the movement
 * patterns of the day's own lifts, warm-up drills left out. Generation, block rotation, swap and rebuild all ask
 * warmupSuitsDay against this.
 */
export function dayLiftPatterns(names: Iterable<string>): string[] {
  const out = new Set<string>()
  for (const n of names) {
    const e = getExerciseEntry(n)
    if (e && e.mechanics_tier !== 'primer') out.add(e.movement_pattern)
  }
  return [...out]
}

/** A whole-body pulse raiser (step touches, marches): general prep, suits any day. */
export function isPulseRaiser(entry: ExerciseEntry): boolean {
  return entry.mechanics_tier === 'primer' && (entry.primer_pattern_affinity ?? []).includes('cardio')
}

/**
 * True when this movement's resistance comes from a band.
 *
 * Lives next to the joint predicates rather than in load-prescription.ts on
 * purpose: this answers "what is the implement", which is a property of the
 * catalogue entry, while `isExternallyLoaded` answers "can we put a number in
 * kilograms on it" — a band is the one implement where those two disagree,
 * which is exactly why the distinction needs a name of its own.
 */
export function isBandEquipped(entry: ExerciseEntry): boolean {
  return entry.equipment.some(e => e === 'resistance band')
}

/**
 * IS THIS MOVEMENT BALLISTIC — thrown, jumped or swung, with no lowering phase
 * a person controls?
 *
 * Asked by exactly one rule: a ballistic movement never carries an eccentric
 * tempo cue. "2s down · drive up" on a kettlebell swing is not a harder
 * version of the swing, it is a different and worse exercise — the bell is
 * meant to fall and be caught by the hips, and slowing it turns a hip snap
 * into a front raise (NSCA exercise technique: ballistic and plyometric
 * movements are prescribed for intent and speed, never for time under
 * tension). Found 9 Oct 2026 on a tester's plan, where a knee adaptation
 * swapped a tempo'd glute bridge for Kettlebell Swing (Heavy) and the cue came
 * with it.
 *
 * NAMED BY WHAT THE ENTRY IS, not by a hand-kept list of names: the catalogue
 * already files jumps and throws under the explosive substitution groups and
 * the primer swing under 'swing'; the one working-set swing is filed under its
 * hinge group (so it can substitute for a hinge), which is why the name is
 * read too. `test:slot-replacement` holds the other direction — every entry
 * whose own coaching note or cues call it ballistic or explosive must answer
 * true here — so a new jump or throw cannot be added without this noticing.
 */
const BALLISTIC_GROUPS = new Set(['explosive_lower', 'explosive_upper', 'swing'])
export function isBallisticMovement(entry: ExerciseEntry): boolean {
  if (BALLISTIC_GROUPS.has(entry.substitution_group)) return true
  // A swing is ballistic when there is a bell in the hand. "Leg Swings" is a
  // mobility drill that shares the word and nothing else — the same trap
  // load-prescription.ts's categorize() records falling into.
  if (/\bswings?\b/i.test(entry.name)) return entry.equipment.some(e => e === 'kettlebell' || e === 'dumbbell')
  return /\b(jumps?|slams?|snatch|cleans?|throws?|plyo|burpees?|bounds?)\b/i.test(entry.name)
}

/** True when this movement must be excluded for a trainee with these flagged joints. An indicated movement is never excluded, even if it loads the joint. */
export function isContraindicatedFor(entry: ExerciseEntry, flaggedJoints: Set<string>): boolean {
  if (isIndicatedFor(entry, flaggedJoints)) return false
  return contraindicatedJoints(entry).some(j => flaggedJoints.has(j))
}

/**
 * THE NEAR-COPIES, built once on first use from exercise-near-copies.ts (lazily, so nothing that runs while this module
 * is still loading can meet them half-made). Each is its parent with a new name, its own slug id (the coach's function
 * slugs the name it logs, so the two must agree or her history splits in two), and no cues, note or style: it is
 * never put in a plan, so nothing would read them, and the parent's cues would describe a different grip. A name the
 * catalogue already holds, or a parent it does not, is left out (test:near-copies holds that none is).
 */
let logOnlyCache: Map<string, ExerciseEntry> | null = null
/**
 * The near-copy TABLE arrives after the app opens (near-copies-loader.ts), so the first download does not carry ~860
 * names nothing on the first screen needs. Until then there are none: a near-copy name resolves to nothing, which every
 * plan path already treats as "not an exercise", so nothing can be prescribed by the gap.
 */
let nearCopyRows: readonly (readonly [string, string])[] = []
export function registerNearCopies(rows: readonly (readonly [string, string])[]): void {
  nearCopyRows = rows
  logOnlyCache = null
}
function logOnlyByLowerName(): Map<string, ExerciseEntry> {
  if (logOnlyCache) return logOnlyCache
  const byName = new Map(EXERCISE_DATABASE.map(e => [e.name.toLowerCase(), e]))
  const built = new Map<string, ExerciseEntry>()
  for (const [name, parentName] of nearCopyRows) {
    const parent = byName.get(parentName.toLowerCase())
    if (!parent || parent.log_only || byName.has(name.toLowerCase())) continue
    built.set(name.toLowerCase(), {
      ...parent,
      name,
      id: slugifyExerciseName(name),
      log_only: true,
      parent: parent.name,
      form_cues: [],
      coach_note_swap: undefined,
      style_tags: [],
      retired: false,
    })
  }
  logOnlyCache = built
  return built
}

/** Every near-copy, for the logging search and the gates. Never for anything that builds or edits a plan. */
export function logOnlyExercises(): ExerciseEntry[] {
  return [...logOnlyByLowerName().values()]
}

/**
 * THE MACHINE VERSIONS (4 Nov 2026, her ruling "Machines swappable only"; exercise-machine-versions.ts). Built like a
 * near-copy, with three differences, each because a swap can now put one in a plan:
 *   - its kit is the parent's MACHINE kit (a free-weight item on a mixed parent is dropped), so the kit marks and the
 *     price read the machine she is standing at;
 *   - a name saying one arm, one leg or iso-lateral is one-sided, so `isPerSideLoad` prices it per side rather than
 *     handing one arm the number made for two (the rows table only admits those under kit priced that way);
 *   - it keeps the parent's style, so the swap sheet's style mark judges the movement, not the missing tag.
 * No cues of its own: the parent's describe a different grip or setup. Loaded with the app (a plan holding one must
 * resolve on the first screen), and built on first use so nothing running while this module loads meets one half-made.
 */
const ONE_SIDED_NAME = /single[- ](arm|leg)|one[- ](arm|leg)|unilateral|\b1[- ](arm|leg)|iso[- ]lateral/i
const FREE_WEIGHT_KIT = new Set(['dumbbell', 'dumbbells', 'barbell', 'kettlebell', 'resistance band', 'bodyweight'])
let machineVersionCache: Map<string, ExerciseEntry> | null = null
function machineVersionsByLowerName(): Map<string, ExerciseEntry> {
  if (machineVersionCache) return machineVersionCache
  const byName = new Map(EXERCISE_DATABASE.map(e => [e.name.toLowerCase(), e]))
  const built = new Map<string, ExerciseEntry>()
  for (const [name, parentName] of MACHINE_VERSIONS) {
    const parent = byName.get(parentName.toLowerCase())
    if (!parent || parent.log_only || parent.retired || byName.has(name.toLowerCase())) continue
    const machineKit = parent.equipment.filter(q => !FREE_WEIGHT_KIT.has(q))
    built.set(name.toLowerCase(), {
      ...parent,
      name,
      id: slugifyExerciseName(name),
      parent: parent.name,
      equipment: machineKit.length > 0 ? machineKit : parent.equipment,
      unilateral: parent.unilateral || ONE_SIDED_NAME.test(name),
      form_cues: [],
      coach_note_swap: undefined,
      retired: false,
    })
  }
  machineVersionCache = built
  return built
}

/** Every machine version: what a swap or an addition may choose beyond the catalogue. Never read by the generator. */
export function machineVersions(): ExerciseEntry[] {
  return [...machineVersionsByLowerName().values()]
}

/**
 * MACHINES THE WORKOUT DESIGNER CAN PUT IN A CIRCUIT (his request 18 Dec 2026: "a circuit with elliptical, assault bike,
 * treadmill and kettlebells"; docs/plans/workout-designer.md item 3). Resolved by name like any entry, so a workout or a
 * log holding one has its cues and stops, but kept OUT of EXERCISE_DATABASE, so no plan pool, rotation or shortlist can
 * pick one: the generated plans are unchanged (the quality grid). CSCS (the lead's calls):
 *   - the air bike's arms push and pull through every revolution, so a sore shoulder keeps it out (legs-only on an
 *     ordinary bike is the swap); it is low impact for knees and ankles.
 *   - a steady treadmill station is a brisk walk or easy jog: no sprint start and stop inside a 40-second station, which
 *     is where a treadmill trips people. Running is not contraindicated by the injuries list itself, but knees and ankles
 *     take the load, so they are named in loads_joints.
 */
export const DESIGNER_STATIONS: readonly ExerciseEntry[] = [
  {
    name: 'Assault Bike',
    id: 'assault-bike',
    movement_pattern: 'cardio',
    contraindicated_joints: ['shoulder'],
    mechanics_tier: 'cardio',
    prescription_type: 'intervals',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'quadriceps', 'shoulders'],
    secondary_muscles: ['glutes', 'hamstrings', 'chest', 'back'],
    equipment: ['air bike'],
    joint_stress: 'low',
    form_cues: ['Push and pull the handles as you pedal', 'Sit tall, brace your trunk', 'Drive the pace with your legs', 'Ease off smoothly at the end of each effort'],
    coach_note_swap: 'Whole-body, low-impact conditioning: the harder you push, the harder it pushes back.',
    loads_joints: ['knee', 'shoulder'],
    style_tags: ['functional', 'combat', 'hybrid'],
    substitution_group: 'cardio_air_bike',
    unilateral: false,
    avg_duration_seconds: 30,
  },
  {
    name: 'Treadmill (Steady)',
    id: 'treadmill-steady',
    movement_pattern: 'cardio',
    contraindicated_joints: [],
    mechanics_tier: 'cardio',
    prescription_type: 'steady_state',
    angle_vector: 'none',
    primary_muscles: ['cardiovascular system', 'quadriceps', 'calves'],
    secondary_muscles: ['glutes', 'hamstrings'],
    equipment: ['treadmill'],
    joint_stress: 'low',
    form_cues: ['A brisk walk or an easy jog', 'Add incline before speed', 'Stand tall, let the arms swing', 'Straddle the belt to get off, never jump off'],
    coach_note_swap: 'Steady work you can hold: a brisk incline walk or an easy jog.',
    loads_joints: ['knee', 'ankle'],
    style_tags: ['functional', 'hybrid'],
    substitution_group: 'cardio_running',
    unilateral: false,
    avg_duration_seconds: 30,
  },
]

/** The catalogue by name, the first of a name winning: drawing one plan asks for a move tens of thousands of times. */
let ownNames: Map<string, ExerciseEntry> | null = null
function ownByLowerName(): Map<string, ExerciseEntry> {
  if (!ownNames) { ownNames = new Map(); for (const e of [...EXERCISE_DATABASE, ...DESIGNER_STATIONS]) if (!ownNames.has(e.name.toLowerCase())) ownNames.set(e.name.toLowerCase(), e) }
  return ownNames
}
export function getExerciseEntry(name: string): ExerciseEntry | undefined {
  const lower = name.toLowerCase()
  return ownByLowerName().get(lower)
    ?? machineVersionsByLowerName().get(lower)
    ?? logOnlyByLowerName().get(lower)
}

/**
 * Free-entry search across the FULL catalog (unfiltered by equipment,
 * injury, style, or skill) — swap-dead-end fix: the ranked list is
 * constraint-checked and capped, so a valid-but-unranked or even
 * constraint-violating exercise the user specifically wants (and is warned
 * about, not blocked from) needs a separate, unfiltered lookup. Prefix
 * matches rank before other substring matches; alphabetical within each
 * group. Capped so the results list stays scrollable, not a full-DB dump.
 */
export function searchExerciseCatalog(query: string, limit = 20): ExerciseEntry[] {
  const q = query.trim().toLowerCase()
  if (!q) return []
  const startsWith: ExerciseEntry[] = []
  const contains: ExerciseEntry[] = []
  for (const ex of EXERCISE_DATABASE) {
    // Retired entries stay in the DB so history keeps resolving (see
    // `retired`'s doc comment), but they must not be SELECTABLE — this
    // search feeds the swap dialogs, which was the one path that still
    // offered them.
    if (ex.retired) continue
    const name = ex.name.toLowerCase()
    if (name.startsWith(q)) startsWith.push(ex)
    else if (name.includes(q)) contains.push(ex)
  }
  const byName = (a: ExerciseEntry, b: ExerciseEntry) => a.name.localeCompare(b.name)
  return [...startsWith.sort(byName), ...contains.sort(byName)].slice(0, limit)
}

/** Punctuation is not meaning: "Iso-Lateral" and "iso lateral" are the same words. */
function catalogWords(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
}

/**
 * THE PICKER'S SEARCH, which wants RECALL — a superset of the matcher above,
 * never a replacement for it.
 *
 * Ashley, 17 Sep 2026, mid-session in a gym: "Iso lateral leg curl isn't
 * available as a swap". It IS in the catalogue. MEASURED the same day, typing
 * her exact words into the box returned "No matching exercise found", because
 * the strict matcher above needs one contiguous substring and the entry is
 * named "Iso-Lateral Kneeling Leg Curl" — her hyphen is missing and the word
 * "Kneeling" sits in the middle. Even "iso-lateral leg curl" failed. Only the
 * bare fragment "iso-lateral" worked.
 *
 * That box is not a nicety: it is the escape hatch Ashley RULED FOR on 13 Sep
 * 2026 ("show everything, warn me" — the shortlist is constrained, the search
 * reaches the whole catalogue). A search that cannot find her own words makes
 * that ruling untrue in practice.
 *
 * SO WHY NOT JUST WIDEN THE ONE ABOVE. Because its other two callers are
 * RESOLVERS, not pickers, and they want the opposite thing:
 *   - fact-compiler.ts:38 turns a typed phrase into resolved_refs, and a HARD
 *     dislike bans every name returned. More recall there silently bans more
 *     exercises than the person named.
 *   - set-parse.ts:292 keys on `results.length === 1` to decide a logged set
 *     is unambiguous. More recall there turns resolved into ambiguous.
 * A picker's false positive costs one line of reading; a resolver's changes
 * her plan or her diary. One function was serving two requirements, and that
 * was the actual defect — so the difference is now named rather than split
 * into a second matcher. The strict tiers here come from calling the function
 * above, so there is exactly one implementation of them; this only APPENDS a
 * looser tier below everything it already found.
 */
/**
 * GYM SHORTHAND IN THE SEARCH BOXES (4 Nov 2026, her "add RDL as a search word for Romanian deadlift"). The query as
 * typed, then the same query with each shorthand word written out ("smith rdl" -> "smith romanian deadlift"). The
 * typed form stays first because some names carry the letters themselves ("Single-Leg RDL (Bodyweight)").
 */
function searchPhrasings(query: string): string[] {
  const words = query.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  const written = words.map(w => SEARCH_WORDS[w] ?? SEARCH_WORDS[w.replace(/s$/, '')] ?? w).join(' ')
  // PLURALS (15 Nov 2026, Marcus: "step-downs" found nothing, because a typed word must be the START of a name's word
  // and "downs" is longer than "down"). Each word over three letters loses a final "s" (never "ss": press, cross).
  // "presses" loses "es" (press), since "presse" starts no word.
  const singular = written.split(' ').map(w => (/sses$/.test(w) ? w.slice(0, -2) : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)).join(' ')
  return [...new Set([query, ...(written !== words.join(' ') ? [written] : []), ...(singular !== written ? [singular] : [])])]
}

export function searchExerciseCatalogByWords(query: string, limit = 20): ExerciseEntry[] {
  // A whole phrase the shorthand table gives ONE meaning to ("rdl", "db rdl", "ohp") leads, then every phrasing's
  // matches, catalogue lifts above machine versions throughout (as below).
  const alias = exerciseAliasFor(query)
  const aliasEntry = alias ? EXERCISE_DATABASE.find(e => e.name === alias && !e.retired) : undefined
  const all = [...(aliasEntry ? [aliasEntry] : []), ...searchPhrasings(query).flatMap(q => searchOnePhrasing(q, limit))]
  const seen = new Set<string>()
  const unique = all.filter(e => !seen.has(e.name) && !!seen.add(e.name))
  const isVersion = (e: ExerciseEntry) => !!e.parent && !e.log_only
  return [...unique.filter(e => !isVersion(e)), ...unique.filter(isVersion)].slice(0, limit)
}

function searchOnePhrasing(query: string, limit: number): ExerciseEntry[] {
  const strict = searchExerciseCatalog(query, limit)
  const words = catalogWords(query)
  const already = new Set(strict.map(e => e.name))
  const allWords: ExerciseEntry[] = []
  for (const ex of words.length < 2 ? [] : EXERCISE_DATABASE) {
    if (ex.retired || already.has(ex.name)) continue
    const nameWords = catalogWords(ex.name)
    // Every word she typed has to appear, so "leg curl" cannot drag in a leg
    // press. A prefix counts, so "iso" finds "iso-lateral" — but only a
    // prefix, so "curl" never matches "curls" the other way round by accident.
    if (words.every(w => nameWords.some(nw => nw.startsWith(w)))) allWords.push(ex)
  }
  allWords.sort((a, b) => a.name.localeCompare(b.name))
  // THE MACHINE VERSIONS, after every catalogue match (4 Nov 2026, her "Machines swappable only"): matched the same two
  // ways, so the machine she is standing at is found by its own name in the swap and add pickers. Only here: the strict
  // search above stays catalogue-only, because its other callers RESOLVE a phrase (a ban, a logged set) and more
  // matches there would ban more than she named or turn a resolved set into "which did you mean?".
  const found = [...strict, ...allWords]
  const q = query.trim().toLowerCase()
  const versions = q ? machineVersions()
    .filter(e => e.name.toLowerCase().includes(q) || (words.length > 1 && words.every(w => catalogWords(e.name).some(nw => nw.startsWith(w)))))
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)) || a.name.localeCompare(b.name))
    : []
  return [...found, ...versions].slice(0, limit)
}

/**
 * THE LOGGING SEARCH (3 Nov 2026): what she can LOG, which is everything a plan can hold (the machine versions
 * included, through the picker's search) plus the near-copies. The
 * picker's search first, untouched, so a plan exercise ranks where it always did; then the near-copies, matched the
 * same two ways (one contiguous phrase, or every typed word as a word prefix). Only the logging box calls this: the
 * swap and add pickers, the ban resolver and the chat logger's search keep the plan-only searches, so a near-copy can
 * never be offered for a plan, banned by a looser phrase, or turn a resolved logged set into "which did you mean?".
 */
export function searchExercisesToLog(query: string, limit = 8): ExerciseEntry[] {
  const planned = searchExerciseCatalogByWords(query, limit)
  const q = query.trim().toLowerCase()
  if (!q) return planned
  // Every phrasing, so "paused rdl" finds a paused Romanian deadlift here too.
  const matchers = searchPhrasings(query).map(p => ({ q: p.trim().toLowerCase(), words: catalogWords(p) }))
  const copies = logOnlyExercises()
    .filter(e => {
      const name = e.name.toLowerCase()
      return matchers.some(m => name.includes(m.q) || (m.words.length > 1 && m.words.every(w => catalogWords(e.name).some(nw => nw.startsWith(w)))))
    })
    .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)) || a.name.localeCompare(b.name))
  return [...planned, ...copies].slice(0, limit)
}

/**
 * The slug scheme behind every ExerciseEntry.id. The SQL backfill in the C0
 * migration derives exercise_id with the Postgres equivalent of exactly this
 * expression — keep the two in sync if this ever changes.
 */
export function slugifyExerciseName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

/**
 * Stable exercise identity for log rows (C0 Part 2). Database entries resolve
 * to their hand-written id (exact name match, case-insensitive — same rule as
 * getExerciseEntry). Anything else (user-typed custom exercises, chat-parsed
 * names) falls back to the slug of the raw name, which is deterministic, so
 * the same custom name always maps to the same history. MOVEMENT_FAMILIES is
 * deliberately NOT consulted here: it groups distinct movements ("same
 * movement wearing different hats") for session dedup — collapsing those to
 * one id would merge genuinely different lifts' histories.
 */
export function getExerciseId(name: string): string {
  return getExerciseEntry(name)?.id ?? slugifyExerciseName(name)
}

// ---------------------------------------------------------------------------
// MOVEMENT FAMILIES
// ---------------------------------------------------------------------------
// `substitution_group` captures "these are interchangeable for the same slot".
// It does NOT capture "these are the same movement wearing different hats".
//
// Kettlebell Swings is classified as `activation` / group `swing`, while
// Kettlebell Swing (Heavy) is `hip_hinge` / group `hip_hinge`. Different
// pattern, different group — so nothing stopped the engine from programming
// both in one session. It is the same movement twice, and no trainer would
// write that.
//
// Anything not listed falls back to its substitution_group, so this map only
// needs to cover genuine cross-classification overlaps.

const MOVEMENT_FAMILIES: Record<string, string> = {
  'Kettlebell Swings': 'kettlebell_swing',
  'Kettlebell Swing (Heavy)': 'kettlebell_swing',
  'Chest Dips': 'dip',
  'Tricep Dips': 'dip',
  // A dip on a chair is a dip (26 Nov 2026): it had its own family, so a day could hold Tricep Dips AND Chair Dips,
  // the same elbow-and-shoulder movement twice, the second time on furniture (found on a 90+ minute home day).
  'Chair Dips': 'dip',
  'Pull-Ups': 'pull_up',
  'Pull-Ups (Assisted)': 'pull_up',
  'Lat Pulldown': 'pulldown',
  'Close-Grip Lat Pulldown': 'pulldown',
  'Iso-Lateral Pulldown': 'pulldown',
  // A 'cable_row' family lived here, made of 'Cable Rows' — which names nothing
  // in the catalogue and so could never match — and 'Seated Cable Row'. Both
  // are gone: what remained was a one-member family whose only effect was to
  // hide Seated Cable Row from its own 'row' group, so it could share a day
  // with Dumbbell Rows or T-Bar Rows and the duplicate guard would not see it.
  // Back in 'row' with its siblings, which is what the guard is for.
  // EVERY IMPLEMENT VARIANT OF THE SAME MOVEMENT, not just the two that were
  // here. A family listing some of its members and not others is worse than
  // no entry at all: the listed ones get a shared identity and the rest each
  // get their own, so the dedup and rotation guards that key on
  // getMovementFamily stop seeing them as the same movement.
  //
  // Found 8 Sep 2026 while fixing the style filter, and load-bearing because
  // of it: widening a starved pattern's pool puts a dumbbell AND a backpack
  // lateral raise in the same shortlist, and with the map as it was, nothing
  // would have stopped both landing in one session.
  //
  // Scoped to the two families where the omission is unambiguous — a shrug is
  // a shrug whatever is in your hands. The other splits this map makes are
  // deliberate sub-families (Push-Ups apart from Dumbbell Bench Press inside
  // 'bench_press'; single-leg calf work apart from bilateral) and are left
  // exactly as they are; test:movement-families pins which is which (that
  // gate did not exist until 9 Oct 2026 — this comment named it for a month).
  // The shrugs need no entries here at all: their substitution_group IS
  // 'shrug', so getMovementFamily's fallback already puts every one of them —
  // dumbbell, cable, machine, band, backpack — in the same family. Four
  // mappings were added here on 8 Sep and then removed again when a mutation
  // test showed the gate could not tell whether they existed. Redundant data
  // in a hand-maintained map is what caused the lateral-raise gap below; not
  // adding more of it.
  'Shrugs': 'shrug',
  'Dumbbell Shrugs': 'shrug',
  'Lateral Raises': 'lateral_raise',
  'Cable Lateral Raises': 'lateral_raise',
  'Backpack Lateral Raise': 'lateral_raise',
  'Band Lateral Raise': 'lateral_raise',
  'Machine Lateral Raise': 'lateral_raise',
  // A Y-raise is a lateral raise taken up and out: the same movement for the one-per-day rule (machine pack, 3 Nov 2026).
  'Cable Y-Raise': 'lateral_raise',
  'Calf Raises': 'calf_raise',
  'Seated Calf Raises': 'calf_raise',
  'Calf Raises (Bodyweight)': 'calf_raise',
  'Deadlifts': 'deadlift',
  'Trap Bar Deadlift': 'deadlift',
  'Sumo Deadlift': 'deadlift',
  'Box Jumps': 'jump',
  'Broad Jumps': 'jump',
  'Push-Ups': 'push_up',
  'Plyo Push-Ups': 'push_up',
  // -------------------------------------------------------------------------
  // TWO DELIBERATE SPLITS, 9 Oct 2026 — decided as a CSCS coach, and each is a
  // claim that two movements are different enough to share a day. The
  // one-per-family rule exists to stop a day listing the same lift twice; its
  // test is "would a coach call these the same exercise", and for these they
  // would not. (docs/plans/a-shoulders-day-with-shoulder-work.md)
  //
  // Why it mattered: the shoulder-friendly presses all sat in 'bench_press'
  // and both band triceps movements in 'tricep_extension', so a shoulder flag
  // left a chest day ONE press and ONE triceps movement at every equipment
  // tier — measured on 2,304 seeded bodybuilding plans, 576 of 576 flagged
  // plans with any kit. A full-gym, 60-90 minute trainee got six working sets.
  //
  // By NAMED ENTRY, not by a looser rule, and test:movement-families lists
  // every split in this map so a new one cannot arrive unannounced.
  //
  // 1. A neutral-grip dumbbell press is not a flat barbell (or floor) press:
  //    different implement, grip, bar path, and where in the range it loads. A
  //    coach programmes a barbell or floor press and a dumbbell press in one
  //    session routinely. (Landmine Press, the plan's third arm, was already
  //    apart: it is filed as an overhead press.)
  'Neutral-Grip Dumbbell Press': 'neutral_grip_press',
  // 2. Elbow extension with the shoulder neutral (pushdown), extended
  //    (kickback) and flexed (overhead, lying): three different lengths for
  //    the long head. The flexed arm keeps the group's own name, so Overhead
  //    Tricep Extension and Skull Crushers still exclude each other — and both
  //    stay contraindicated for a shoulder flag; no tag moved.
  'Tricep Pushdowns': 'tricep_pushdown',
  'Rope Tricep Pushdown': 'tricep_pushdown',
  'Straight-Bar Tricep Pushdown': 'tricep_pushdown',
  'Band Tricep Pushdown': 'tricep_pushdown',
  'Band Tricep Kickback': 'tricep_kickback',
  // The dumbbell pack (3 Nov 2026): the same extended-shoulder kickback with a dumbbell, so it is the band one's family
  // (the two never share a day) and apart from the lying extension, which is the flexed arm.
  'Dumbbell Tricep Kickback': 'tricep_kickback',
}

/**
 * The dedup key for "is this the same movement as that one". Prefer this over
 * substitution_group when deciding whether two exercises can coexist in a
 * single session.
 */
export function getMovementFamily(entry: ExerciseEntry): string {
  // A version is in its parent's family (keyed by name, so the parent's name is the key): a V-squat beside a hack
  // squat is one movement twice, and the weight-coherence pass must compare it with the same lifts its parent is.
  return MOVEMENT_FAMILIES[entry.parent ?? entry.name] ?? entry.substitution_group
}

/**
 * THE SAME MOVEMENT TWICE, as opposed to two variations of one. Same family,
 * same plane, and an implement in common: Dumbbell Bench Press beside Incline
 * Dumbbell Press is variety (two angles); a Plank beside a Dead Bug, or three
 * bodyweight squats, is one movement three times.
 *
 * The quality scorer has drawn the line here since it was written
 * (duplicate_movement_family). Since 9 Oct 2026 the selector's refill loop
 * draws it in the same place, through this function — it used to admit
 * anything, which is how three air squats landed on one day.
 */
export function isGenuineDuplicate(a: ExerciseEntry, b: ExerciseEntry): boolean {
  return a.name !== b.name &&
    getMovementFamily(a) === getMovementFamily(b) &&
    a.angle_vector === b.angle_vector &&
    a.equipment.some(eq => b.equipment.includes(eq))
}

/** The one live catalogue exercise whose whole name these words are, however typed (plainNameKey), or undefined. */
export function entryByPlainName(phrase: string): ExerciseEntry | undefined {
  const key = plainNameKey(phrase)
  const hits = key ? EXERCISE_DATABASE.filter(e => !e.retired && plainNameKey(e.name) === key) : []
  return hits.length === 1 ? hits[0] : undefined
}

/**
 * The override table itself, read-only, for test:movement-families — which
 * checks that every name in it is a live catalogue entry (a 'Cable Rows' key
 * sat here naming nothing) and that every split it makes is one the gate
 * lists with its reason.
 */
export function movementFamilyOverrides(): Readonly<Record<string, string>> {
  return MOVEMENT_FAMILIES
}

// ---------------------------------------------------------------------------
// CAPABILITY GATING
// ---------------------------------------------------------------------------

const EXPERIENCE_RANK: Record<TrainingExperience, number> = {
  beginner: 0, novice: 1, intermediate: 2, advanced: 3,
}

/**
 * Whether this trainee's experience clears the exercise's capability_
 * requirement, if it has one. Entries with no capability_requirement are
 * always fine (they're still subject to the generic SKILL_DEMAND ceiling in
 * experience-config.ts, checked separately).
 */
export function meetsCapabilityRequirement(entry: ExerciseEntry, experience: TrainingExperience): boolean {
  if (!entry.capability_requirement) return true
  return EXPERIENCE_RANK[experience] >= EXPERIENCE_RANK[entry.capability_requirement.minExperience]
}

// ---------------------------------------------------------------------------
// VOLUME ROLE — the set-count hierarchy every session must respect
// ---------------------------------------------------------------------------
// Deliberately keyed off mechanics_tier alone, NOT `isExternallyLoaded` —
// bodyweight tier1 compounds (Pull-Ups) are still a main lift for volume
// purposes even though they have no external load to ramp, and conflating
// "main lift" with "has a barbell" is how Pull-Ups ended up topped up to
// 7x9-13 alongside 2-set accessories. `null` for primers, which sit outside
// the hierarchy entirely (fixed 2 sets, never scaled).

export type VolumeRole = 'main' | 'accessory' | 'isolation' | 'conditioning'

export function getVolumeRole(entry: ExerciseEntry): VolumeRole | null {
  if (entry.mechanics_tier === 'primer') return null
  // A "set" of interval work (30-60s of jump rope, battle ropes, mountain
  // climbers) is a fundamentally different unit than a strength set — capping
  // it at the isolation ceiling (3) is exactly how a dedicated conditioning
  // day's interval work ended up trimmed to "3x30s = 3 minutes of work,"
  // a direct, repeated LLM coach review finding. Checked before the
  // core/carry fallback below since cardio mechanics_tier never overlaps them.
  if (entry.mechanics_tier === 'cardio') return 'conditioning'
  if (entry.movement_pattern === 'core' || entry.movement_pattern === 'carry') return 'isolation'
  switch (entry.mechanics_tier) {
    case 'tier1_compound': return 'main'
    case 'tier2_compound': return 'accessory'
    default: return 'isolation'
  }
}

// ---------------------------------------------------------------------------
// Muscle groups, for counting weekly volume per muscle
// ---------------------------------------------------------------------------

/**
 * `primary_muscles` carries 62 distinct strings written by different hands,
 * many of them synonyms ('quads' and 'quadriceps', 'glutes' and 'glute max',
 * 'traps' and 'upper trapezius'). Counting them raw splits one muscle's
 * volume across three buckets and makes every plan look under-dosed.
 *
 * ERECTORS ARE NOT 'back'. Folding them in was the first cut of this map and
 * it inflated back's weekly set count by roughly a third: every deadlift, RDL
 * and good morning was counted as back volume alongside the rows and
 * pulldowns, which is not what anyone means by "sets for back".
 *
 * Anything that is not a trainable muscle group — 'grip', 'full body',
 * 'cardiovascular system', and 'hip flexors' (the glutes' antagonist, not
 * something anyone doses to a weekly target) — is deliberately absent, so a
 * set is attributed to the muscles it trains and not to every string listed.
 */
const MUSCLE_GROUP_BY_NAME: Record<string, string> = {
  chest: 'chest', 'upper chest': 'chest', 'lower chest': 'chest',
  lats: 'back', 'upper back': 'back', rhomboids: 'back', 'teres major': 'back',
  traps: 'back', 'mid traps': 'back', 'upper traps': 'back', 'upper trapezius': 'back',
  'lower trapezius': 'back',
  'erector spinae': 'erectors', erectors: 'erectors',
  shoulders: 'shoulders', 'anterior deltoid': 'shoulders', 'front deltoid': 'shoulders',
  'lateral deltoid': 'shoulders', 'rear deltoid': 'shoulders', 'rotator cuff': 'shoulders',
  'external rotators': 'shoulders', 'serratus anterior': 'shoulders',
  biceps: 'biceps', 'biceps brachii': 'biceps', 'biceps brachii (long head)': 'biceps',
  brachioradialis: 'biceps',
  triceps: 'triceps', 'triceps (long head)': 'triceps',
  quads: 'quads', quadriceps: 'quads', legs: 'quads',
  hamstrings: 'hamstrings',
  glutes: 'glutes', 'glute max': 'glutes', 'glute medius': 'glutes', 'glute minimus': 'glutes',
  adductors: 'glutes', 'tensor fasciae latae': 'glutes',
  calves: 'calves', gastrocnemius: 'calves', soleus: 'calves',
  'tibialis anterior': 'calves', peroneals: 'calves', 'ankle stabilisers': 'calves',
  core: 'core', 'rectus abdominis': 'core', obliques: 'core',
  'transverse abdominis': 'core', 'quadratus lumborum': 'core',
}

export const MUSCLE_GROUPS = [
  'chest', 'back', 'erectors', 'shoulders', 'biceps', 'triceps',
  'quads', 'hamstrings', 'glutes', 'calves', 'core',
] as const
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number]

/**
 * The muscle groups one exercise trains, de-duplicated. A bench press returns
 * chest, shoulders and triceps — one set of it is a set for each of them,
 * which is how weekly per-muscle volume is normally counted.
 */
export function muscleGroupsOf(entry: ExerciseEntry): MuscleGroup[] {
  const groups = new Set<MuscleGroup>()
  for (const m of entry.primary_muscles ?? []) {
    const g = MUSCLE_GROUP_BY_NAME[m.toLowerCase()]
    if (g) groups.add(g as MuscleGroup)
  }
  return [...groups]
}
