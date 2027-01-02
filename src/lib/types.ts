/**
 * A sport or class the trainee does OUTSIDE this plan, on a standing weekly
 * schedule — "Muay Thai, Tuesday and Thursday evenings".
 *
 * Existed as a column and a type since July 2026 and was written by nothing
 * and read by nothing in generation until 6 Sep 2026. Now read by
 * concurrent-activity.ts, which steers the lighter gym sessions onto the days
 * that carry a class and keeps prescribed cardio off those nights.
 */
export interface ConcurrentActivity {
  /** In the user's words — "Muay Thai", "five-a-side", "parkrun". */
  name: string
  /**
   * 0-1, a rough effort weight: the coach's estimate, or Profile's Easy / Steady / Hard. 0.7 or more counts the sport as
   * training load (concurrent-activity.ts activityCountsAsLoad). Absent on a row nobody rated: the old count-based rule.
   */
  intensity?: number
  /** Full weekday names in the app's own spelling. Anything else is dropped by canonicalDay. */
  days: string[]
  /**
   * What the sport asks of the body, from the closed set in
   * concurrent-activity.ts. Was a bare string[] with no vocabulary — a field
   * that lied about carrying information. Stored rows written before the
   * vocabulary existed may hold anything; readers treat unknown values as
   * absent.
   */
  movement_demands: string[]
  /** When in the day the class happens. Absent when the user did not say — never guessed. */
  timeOfDay?: 'morning' | 'afternoon' | 'evening'
  /**
   * The person tapped "Revert to full volume" on the workout card. The sport
   * still counts as load by the rule in concurrent-activity.ts; this says the
   * plan is not to act on it. Absent means the rule decides. Lives on the
   * activity rather than on a new profile column so no migration is needed
   * and removing the sport removes the choice with it.
   */
  keep_full_volume?: boolean
}

export interface UserProfile {
  id?: string
  /**
   * BODY METRICS — all four are OPTIONAL, and undefined means "the user has
   * not told us", never "assume something sensible".
   *
   * These exist for calorie and protein targets. They are NOT needed to hold
   * an account or to receive a training plan, and a user is allowed to
   * decline any of them and still use the app. That is the whole point: the
   * columns were NOT NULL until 2026-08-17, which is what made refusing a
   * weight trap someone in onboarding with nowhere to record the refusal.
   *
   * NEVER substitute a default when one of these is missing. A missing
   * weight previously became 0 (via `Number('')`) and produced a confident
   * 1502 kcal target alongside 0g of protein — protein is proteinPerKg x
   * bodyweight, so it collapsed honestly, while the calorie floor caught the
   * calories and made them look deliberate. Render an ABSENCE instead: say
   * targets need a weight and offer a way to add one.
   */
  age?: number
  /**
   * The date of birth, YYYY-MM-DD, when they picked one (Ashley, 9 Nov 2026, option 1: keep the birthday so the age
   * goes up on its own). `age` is set from it at load (body-units.ts currentAge); absent when only an age was given.
   */
  date_of_birth?: string | null
  gender?: 'male' | 'female'
  height_cm?: number
  weight_kg?: number
  activity_level: ActivityLevel
  /**
   * A step target the trainee set for themselves, overriding the band
   * derived from activity_level (see steps-target.ts).
   *
   * Absent is NOT zero: null means "never set one, use the derived band",
   * which is the overwhelming majority. A 0 would be a target of no steps.
   */
  daily_step_target?: number | null
  /**
   * What this trainee can ACTUALLY load, as opposed to what the app guessed
   * (migration 20260826140000).
   *
   * DECLARED HERE, not inline in the two files that read them. They were
   * typed locally in load-prescription.ts and load-ceiling-prompt.ts as
   * `UserProfile & { max_dumbbell_kg?: ... }`, which meant TypeScript never
   * required App.tsx's restoreSession to map them — and it did not. They were
   * written to Postgres correctly and read back as undefined on every reload,
   * so a stated ceiling never applied and "I'm not sure" never stuck.
   *
   * A local intersection type is how a column goes missing without a single
   * compiler complaint. On the profile, the restore gate can see them.
   */
  max_dumbbell_kg?: number | null
  max_single_implement_kg?: number | null
  max_improvised_kg?: number | null
  /** They were asked what they can load and said they don't know. A VALUE, not an absence — it ends the asking for every implement at once. */
  load_ceilings_declined?: boolean | null
  fitness_goal: FitnessGoal
  /**
   * STAYS REQUIRED and array-typed for BOTH plan formats. Several readers
   * call .filter/.some on this without a null guard, so an activity profile
   * must still populate it — an empty array at minimum, never undefined.
   * (The guards were added defensively anyway; the contract is the primary
   * protection, the guards are the backstop.)
   */
  training_days: TrainingDay[]
  preferred_time: 'morning' | 'evening'
  dietary_preferences: string[]
  session_duration_preference: SessionDuration
  workout_split_preference: WorkoutSplit
  macro_calculation_mode: MacroCalculationMode
  /**
   * The three fields below are OPTIONAL because they have no honest value on
   * an activity-format profile: someone whose plan is "walk three times a
   * week" has no equipment tier, no lifting style, and no lifting-experience
   * tier. They remain required in practice for gym profiles (onboarding
   * gates them via SlotDef.requiredIf).
   *
   * Safe to make optional because every functional read site already carries
   * an explicit fallback — e.g. exercise-plan.ts's
   * `profile.equipment_access || 'full_gym'` and
   * `profile.training_experience || 'novice'`. Note the contrast with
   * training_days below, which is read UNGUARDED in several places and so
   * stays required.
   */
  equipment_access?: EquipmentAccess
  /**
   * What the person has SAID about their kit ("I've got dumbbells and a
   * bench", "I don't own bands"), in the order they said it — applied on top
   * of the tier above. See kit-list.ts; Ashley's ruling of 9 Oct 2026.
   *
   * NOT A COLUMN, and never written to the profile row. It is compiled from
   * `user_facts` and attached by `profileWithKit` in App, so everything the
   * app hands a profile to sees the same kit. Absent for anyone who has said
   * nothing, and then the tier decides exactly as it always has. Engine code
   * reads the tier through `equipmentTierFor`, not `equipment_access`, so the
   * list is never ignored.
   */
  kit_statements?: import('./kit-list').KitStatement[]
  training_style?: TrainingStyle
  training_experience?: TrainingExperience
  coaching_persona: CoachingPersona
  injuries: string[]
  display_name?: string
  concurrent_activities?: ConcurrentActivity[]
  /** What he enjoys besides walking ('swimming' | 'cycling'), asked in setup on the pathway (his 13 Nov 2026 strategy, slice 3). One walk a week becomes one of them. Column `enjoyed_activities` (migration 20261113130000, not run). */
  enjoyed_activities?: string[] | null
  /** What a doctor has said to watch (health-conditions.ts), ticked in setup's injuries card or on Profile (his ruling 14 Nov 2026, "Fold into injuries"). Not joints, so never in `injuries`. Column `health_conditions` (migration 20261114150000); missing before it runs. */
  health_conditions?: string[] | null
  /** Setup's health screen (gp-hold.ts, migration 20261227120000): null = never asked, [] = "None of these". Read ONLY through gp-hold.ts. */
  health_symptoms?: string[] | null
  health_symptoms_on?: string | null
  /** The moments the two answers were made (gp-hold-store.ts). */
  health_symptoms_at?: string | null
  current_training_at?: string | null
  /** The day he said his GP is happy for him to train. */
  gp_cleared_on?: string | null
  /** His easy walks since this day, until he says yes to the training plan (gp-hold.ts onEasyWalks). */
  gp_walks_since?: string | null
  /** How often he trains now: 'none' starts the first block with fewer sets. */
  current_training?: 'none' | 'one_two' | 'three_plus' | null
  /** When they agreed to help test the app (tester toolkit, 25 Nov 2026); null when not a tester. */
  tester_since?: string | null
  /** The due date, asked under the Pregnant tick (his ruling 15 Nov 2026, "Ask due date"). Column `due_date` (migration 20261115120000); missing before it runs. */
  due_date?: string | null
  /** The allergy card (allergies.ts; his ruling 15 Nov 2026, "Allergy card, peanuts split"). Column `allergies` (migration 20261118120000); missing before it runs, read as none. Always read through allergiesOf. */
  allergies?: import('./allergies').AllergyRecord[] | null
  /** The coach's running summary of older chat turns and the time it runs to (chat-summary.ts). Column `chat_summary` (migration 20261117120000); missing before it runs. */
  chat_summary?: { text: string; through: string } | null
  /** A plan pause (his ruling 14 Nov 2026, "Add a pause"): the local date it began, null while the plan runs. */
  plan_paused_since?: string | null
  /** A fat-loss stall change he said yes to (calorie-adjustment.ts): a trim, a maintenance break, the last change. Column `calorie_adjustment` (migration 20261211150000, not run); read with select('*'), missing before it runs. */
  calorie_adjustment?: import('./calorie-adjustment').CalorieAdjustment | null
  /** A running goal ('run_20' | '5k' | '10k' | 'half'), his 13 Nov 2026 strategy slice 6 (src/lib/running.ts). Asked in setup (optional) or told to the coach. Column `running_goal` (migration 20261114120000, not run). */
  running_goal?: string | null
  /** A race date (YYYY-MM-DD), told to the COACH only (his ruling of 13 Nov 2026). Column `running_race_date`. */
  running_race_date?: string | null
  /** The longest he says he runs non-stop now, in minutes (told to the coach). Column `running_base_minutes`. */
  running_base_minutes?: number | null
  /** How many cardio days a week he wants as sessions of their own, 0-3 (his ruling 24 Nov 2026, "A"; src/lib/cardio-days.ts). Asked in setup only of someone who loves cardio; on Profile for everyone. Column `cardio_days_per_week` (migration 20261124160000, not run); missing before it runs. */
  cardio_days_per_week?: number | null
  /** The training he enjoys, any of 'circuits' | 'hiit' | 'classes' | 'jumps' (his ruling 15 Dec 2026, "One optional setup question"; src/lib/workout-types.ts). Column `enjoyed_training` (migration 20261215120000, not run); missing before it runs. */
  enjoyed_training?: string[] | null
  /** NOT A COLUMN: the plan week the running ladder starts, worked out by a rebuild from the plan it replaces (running.ts runningStartWeek). Absent means week 1. */
  running_start_week?: number
  /** NOT A COLUMN: how many of the last weeks hold training or cardio he logged, worked out by a rebuild (training-base.ts). Absent is not known. */
  training_base_weeks?: number
  /** NOT A COLUMN: the plan block (0 = the first) an edit is for, and whether late pregnancy's exercise rules hold in it (edit-week.ts forWeek). Absent: the first block. */
  plan_week?: { block: number; late: boolean }
  /** NOT A COLUMN: this is a blueprint plan being priced, so the sheet's own shares apply (session-blueprints.ts PRICES). */
  sheet_prices?: true
  /** NOT A COLUMN: bodyweight moves he has logged for real (training-base.ts provenMovesOf). Absent is not known. */
  proven_moves?: readonly string[]
  /** How much he is happy to repeat meals (slice 4e): 'variety' (default) | 'some' | 'same'. Column `meal_variety`, migration 20261113140000, not run. */
  meal_variety?: 'variety' | 'some' | 'same' | null
  /** The starter tier (slice 4b): false hides calories and macros on Nutrition and Home. Column `show_numbers`, same migration. Absent reads as true. */
  show_numbers?: boolean | null
  weekly_schedule?: Record<string, string | null>
  created_at?: string
  bmr?: number
  tdee?: number
  calorie_target?: number
  protein_g?: number
  carbs_g?: number
  fat_g?: number
  /**
   * Working weights the trainee reported during onboarding ("I know my
   * numbers") — verified data, not a bodyweight-multiplier guess. Present
   * only when skip_calibration_week is true.
   */
  known_squat_kg?: number
  known_bench_kg?: number
  known_deadlift_kg?: number
  /**
   * True when onboarding collected known working lifts, so week 1 should
   * seed loads from them instead of running a calibration week. Absent or
   * false means the trainee didn't know their numbers and week 1 of the
   * mesocycle is a calibration week instead.
   */
  skip_calibration_week?: boolean
  /**
   * Self-reported recovery capacity (sleep, stress, physical job) — scales
   * weekly set volume (low x0.75, moderate x0.9, high x1.0) and, for low
   * capacity with 5+ training days selected, trims one day back to rest.
   */
  recovery_capacity: RecoveryCapacity
  /**
   * How the trainee feels about cardio — scales conditioning frequency in
   * GOAL_POLICIES (src/lib/goal-policies.ts). 'avoid' still gets a minimum
   * viable dose for fat_loss/conditioning goals (diet/engine-work still
   * needs it) but zero appended cardio for hypertrophy/functional.
   */
  conditioning_preference: ConditioningPreference
  /**
   * What a new-and-currently-inactive trainee said they actually WANT, when
   * their goal did not already settle it — 'move_more' (walks, building up)
   * or 'train' (real sessions from week one). Read only by isStartingOut().
   *
   * Absent for everyone else, and absent for anyone who was never asked:
   * see the migration's note on why the null case keeps the walking plan
   * rather than defaulting someone into loaded sessions.
   */
  start_preference?: StartPreference
  /**
   * M0 nutrition inputs. weight_kg above is formally "onboarding weight,
   * immutable" — the live weight series lives in daily_metrics, and
   * nutrition-targets.ts prefers the latest weigh-in over this value.
   * meals_per_day (2|3|4) + include_snacks drive slot ratios from M1;
   * cooking_time_preference steers pool generation. All optional with
   * matching DB defaults so pre-M0 profiles keep working.
   */
  meals_per_day?: number
  include_snacks?: boolean
  /**
   * Cook once, eat twice: tomorrow's lunch is tonight's dinner, resized to the
   * lunch budget. Ashley, 19 Sep 2026 — a setting, on by default, so undefined
   * reads as TRUE everywhere rather than as off.
   */
  batch_cooking?: boolean
  /**
   * Meals somebody else cooks for him, by weekday (Ashley, 11 Nov 2026, "Set days + optional menu"): each meal maps
   * to the weekdays it is cooked for him, Monday = 1. They stay in the day's plan, counted, and are never shopped
   * for (meals-elsewhere.ts). Absent or `{}`: nothing is. A json column added by migration 20261111120000; before it
   * lands the app reads nothing and the setting says it cannot be saved yet.
   */
  meals_elsewhere?: Partial<Record<'breakfast' | 'lunch' | 'dinner' | 'snack', (1 | 2 | 3 | 4 | 5 | 6 | 7)[]>>
  cooking_time_preference?: CookingTimePreference
  /**
   * Meal-realism round: onboarding's optional (skippable) food-preference
   * questions. favorite_cuisines steers generate-meals's cuisine selection
   * toward these; breakfast_style steers the breakfast slot's prompt
   * guidance only (does not change whether a breakfast slot exists —
   * meals_per_day/include_snacks own that). Both default to empty/undefined
   * ("no preference") for pre-round profiles.
   */
  favorite_cuisines?: string[]
  /**
   * @deprecated Fix — food/exercise preferences have two competing stores:
   * this column duplicated user_facts (kind='food_preference',
   * polarity='dislike', hardness='hard'), which alone now backs the hard
   * food-dislike filter (fact-compiler.ts's compileFoodDislikes) — the
   * chat never saw this column, only user_facts, so a dislike entered here
   * was invisible to it. Existing values were migrated into user_facts by
   * 20260807100000_backfill_profile_preferences_to_facts.sql. No code
   * reads or writes this column anymore; kept only so the column itself
   * (and any value still sitting in it) isn't silently lost.
   */
  disliked_foods?: string[]
  /** Onboarding's "exercises to avoid" answer. Like disliked_foods this is NOT a profile column — it becomes user_facts rows (kind 'exercise_preference') at signup, the same shape a later "never give me burpees" chat turn produces. Held here only to carry the in-memory answer from onboarding to first generation. */
  disliked_exercises?: string[]
  /** Setup's "what do you usually eat?" answer, one entry per meal or food. NOT a profile column: it becomes user_facts likes at signup, the rows Profile's "Foods and meals I like" writes. */
  usual_foods?: string[]
  breakfast_style?: BreakfastStyle
  /**
   * Dashboard round: a plain user-editable daily hydration goal in
   * millilitres. 2000 is a neutral starting default (a round, commonly-
   * cited baseline) — deliberately NEVER computed from weight/activity/
   * goal, per VISION-ARCHITECTURE.md §5's "must never suggest or default
   * to a hydration target beyond a neutral starting value" rule.
   */
  water_target_ml?: number
  /**
   * Macro-accuracy round, Part 2: user-adjustable macro split. Governs the
   * STANDARD_STATIC, non-conditioning-goal target formula only (see
   * getProfileMacroSplit/computeMacroSplitTargets in macro-calculator.ts) —
   * DYNAMIC_CSCS and the conditioning goal keep their own established
   * formulas and ignore these fields. All three optional; undefined resolves
   * to the 'balanced' preset (2.0 g/kg protein, 25% fat), bit-identical to
   * the app's pre-existing hardcoded default.
   */
  macro_split_preset?: 'balanced' | 'higher_protein' | 'lower_carb' | 'higher_carb' | 'custom'
  /** Only meaningful when macro_split_preset is 'custom' — a named preset always resolves from its own fixed values. */
  macro_protein_per_kg?: number
  /** Only meaningful when macro_split_preset is 'custom'. Fraction (0.25 = 25%), not a percentage integer. */
  macro_fat_percent?: number
}

export type CookingTimePreference = 'quick' | 'moderate' | 'loves_cooking'
export type BreakfastStyle = 'quick_cold' | 'cooked' | 'skip'

export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active'
/** No separate 'endurance' or 'maintain' value (differentiation-audit schema note) — see goal-policies.ts's file-level "Mapping note" for why: 'conditioning' already covers the endurance outcome, and 'functional' covers general-health/maintenance. */
export type FitnessGoal = 'fat_loss' | 'hypertrophy' | 'functional' | 'conditioning'

/**
 * Whether someone starting from nothing wants to build up gently or start
 * training properly. Asked ONLY when their goal leaves it open — see
 * isStartingOut (starting-out.ts) for which goals settle it without asking.
 */
export type StartPreference = 'move_more' | 'train'
export type EquipmentAccess = 'full_gym' | 'home_gym' | 'minimalist' | 'bodyweight'
/**
 * Deliberately has no 'conditioning' value, even though FitnessGoal does
 * (differentiation-audit schema note): training_style answers "what kind of
 * exercise selection/session structure do you want" (bodybuilding-style
 * isolation work vs. functional/athletic movement vs. combat-sport prep vs.
 * a hybrid), while fitness_goal answers "what outcome are you training
 * for" (including endurance/conditioning as an outcome) — see
 * goal-policies.ts's GOAL_POLICIES for how a conditioning GOAL already
 * reshapes rep ranges, rest, and accessory selection regardless of which
 * style is picked. Adding a redundant 'conditioning' style would let the
 * two axes fight over the same territory (a conditioning-style bodybuilder
 * vs. a conditioning-goal bodybuilder would mean two different things with
 * no clear precedence rule) rather than compose cleanly, so this is a
 * deliberate 3-real-values-plus-hybrid set, not an oversight.
 */
export type TrainingStyle = 'functional' | 'bodybuilding' | 'combat' | 'hybrid'
export type TrainingExperience = 'beginner' | 'novice' | 'intermediate' | 'advanced'
export type CoachingPersona = 'drill_sergeant' | 'analytical' | 'supportive' | 'hype'
export type SessionDuration = '20-30' | '30-45' | '45-60' | '60-90' | '90+'
/** No longer stored on UserProfile (was a duplicate of preferred_time — see the recovery_capacity/conditioning_preference migration). Still used locally by OnboardingFlow's time-of-day question to derive preferred_time. */
export type TrainingTime = 'morning' | 'midday' | 'evening' | 'night' | 'varies'
export type RecoveryCapacity = 'low' | 'moderate' | 'high'
export type ConditioningPreference = 'love' | 'tolerate' | 'avoid'
export type WorkoutSplit = 'ppl' | 'upper_lower' | 'full_body' | 'bro_split' | 'ai_recommendation'
export type MacroCalculationMode = 'STANDARD_STATIC' | 'DYNAMIC_CSCS'

export interface TrainingDay {
  day: string
  available: boolean
}

export interface MacroTargets {
  calories: number
  protein: number
  carbs: number
  fat: number
}

export type ExerciseTier = 'tier_0_primer' | 'tier_1_primary' | 'tier_2_secondary' | 'tier_3_isolation' | 'tier_4_finisher'
export type FatigueCost = 'low' | 'moderate' | 'high'
export type MesocycleMovementPattern = 'push' | 'pull' | 'hinge' | 'squat' | 'carry' | 'rotation' | 'isolation'

/** Why a stand-in took his lift's place (Exercise.stands_in_for). */
export type StandInReason = 'pregnancy' | 'injury' | 'kit' | 'ban' | 'health'

export interface Exercise {
  /** The place on the day's blueprint this exercise fills (session-blueprints.ts). Absent on a plan from the old generator. */
  slot?: string
  /**
   * He asked for this many sets ("more" or "less" for a day): the owner of the week's volume leaves them as they are (block-volume.ts)
   * in the plan's own weeks. A rebuild writes the row afresh and the mark goes with it: a rebuild carries which lifts are
   * his, never the prescription (the lead's ruling, 11 Dec 2026).
   */
  sets_by_person?: boolean
  /** The first session back after weeks away has been decided for this row (come-back.ts): true, it was made smaller; false, he asked for the full session. */
  eased_back?: boolean
  /**
   * On a row whose low reps that day became 8-10: what its card asked then, and what the same card would have asked for the planned set, back from the
   * same break (come-back-plan.ts). A log of the first is read as the second (eased-log.ts), so the lift goes on from its ordinary returning weight.
   */
  back_from?: { kg: number | null; as_kg: number | null; as_added_kg?: number | null }
  id?: string
  name: string
  sets: number
  reps: string
  rest: string
  substitution: string
  superset_label?: string
  /** How `reps` should be read/rendered — 'reps' (a count), 'time' (a hold duration), 'distance_load' (a measured walk with an explicit kg load), 'intervals' (rounds of work:rest). See PrescriptionType in exercise-db.ts. */
  prescription_type?: import('./exercise-db').PrescriptionType
  movement_pattern?: MesocycleMovementPattern
  tier?: ExerciseTier
  fatigue_cost?: FatigueCost
  /**
   * Prescribed lifting speed, canonical eccentric-pause-concentric notation
   * ('4-1-1'). Present only where tempo is the actual progression lever — a
   * rep-based lift with no weight to add — so absence means "no tempo
   * instruction", never "we forgot". Rendered in plain English via
   * describeTempo (periodization.ts); '4-1-1' means nothing to a trainee.
   */
  tempo?: string
  /**
   * Weight ADDED to bodyweight — a dip belt, a dumbbell between the feet, a
   * loaded backpack. Deliberately NOT suggested_load_kg: putting 17.5 there
   * would render "17.5kg" beside "Pull-Ups", which reads as *lift 17.5kg*.
   * Only ever set on the four entries carrying accepts_added_load, and only
   * on the low-rep weeks where adding weight is the point.
   */
  suggested_added_load_kg?: number | null
  /** Target effort level for working sets, e.g. 'RPE 6-7'. */
  intensity?: string
  /** Plain-English guidance on picking a starting load. */
  load_guidance?: string
  /** Suggested starting weight, e.g. '~60kg' or 'Bodyweight'. */
  suggested_load?: string
  /** Numeric starting weight in kg; null for bodyweight movements. */
  suggested_load_kg?: number | null
  /**
   * Where suggested_load_kg came from: 'known_weight' when anchored to a
   * working weight the trainee reported during onboarding, 'estimate' when
   * it's a population standards-table guess built from body metrics they
   * gave us, 'assumed_body' when one or more of those metrics was never
   * given and had to be substituted (however each was subsequently
   * ramped/capped) — see LoadPrescription.load_source in load-prescription.ts.
   * undefined for bodyweight movements/primers, where no weight is shown.
   * The UI layers a fourth 'logged' state on top of this once real logged
   * history exists for the exercise (see getDoubleProgressionRecommendation)
   * — that state is never persisted here, only computed at render time.
   *
   * Written into mesocycle_weeks.days JSONB, so rows predating 'assumed_body'
   * are still out there carrying 'estimate'; isUnverifiedLoadSource() treats
   * both (and undefined) as "still a guess".
   */
  // 'related_lift' is TODAY'S ROW only (liveRowExercise, 30 Nov 2026): a lift never logged, priced from the same lift
  // on the other free-weight implement (related-lift-price.ts). Never written into a plan.
  // 'ramp_estimate' (the lead's review of 3d32785, M2): a later block's number priced from a calibration ramp's sets
  // (calibration-anchor.ts priceLaterBlocksFromMax): AN ESTIMATE from what he built up to, never his history. It stays
  // inside the coherence clamps (load_from_log is never set on it) and the coach calls it an estimate.
  // 'log_forecast' (the lead's review of W4+W5, item 5, 19 Dec 2026): a week AHEAD re-forecast from his log
  // (reforecast.ts). A forecast, never his history: no load_from_log, so the coherence clamps, the one-weight pass and the
  // ramp pricer still treat it as printed plan, and the coach calls it the plan's forecast.
  load_source?: 'estimate' | 'known_weight' | 'assumed_body' | 'related_lift' | 'ramp_estimate' | 'log_forecast'
  /** (Item 6) The logged session (its id) whose re-forecast of this lift he UNDID: that same log never re-forecasts this
   *  lift again, on any phone, across a week or a block; a newer session does. Written on every row of the lift ahead. */
  forecast_undone?: string
  /**
   * WHAT THIS ROW SAID BEFORE THE RE-FORECAST WROTE IT, and the session it was written from (reforecast.ts, 22 Dec 2026):
   * the plan's own number, which a corrected or deleted log goes back to and a lift the card held climbs back to. `read` is
   * the sets as they stood then, so a set edited since is seen. Set and cleared only where a forecast is written.
   */
  forecast_base?: { kg: number; source?: Exercise['load_source']; log?: true; hold?: Exercise['load_hold']; session: string; date: string; read: string }
  /** (B5e F2) This week's number is the testing week's FIND-YOUR-WEIGHT price, for a lift never logged in an ordinary week
   *  of a plan that tests (mesocycle-edit.ts recomputeLoad): a starting guess, which the 28-week hold never records. */
  find_weight_price?: boolean
  /** With load_source 'related_lift': the logged lift the number came from, e.g. "Neutral-Grip Dumbbell Press". */
  load_source_from?: string
  /**
   * (3 Nov 2026) This week's number is a weight she LIFTED, written in by a calibration anchor, the beat-target offer
   * or a rebuild carrying an earned weight (patchBlockFromLiftedKg). The proportion clamps in enforceLoadCoherence keep
   * GUESSES in line with each other; they never pull a lifted weight down to match another lift's guess.
   */
  load_from_log?: boolean
  /** An advanced lifter's forecast toward his own price (blueprint-load.ts): the plan's ordinary weight and reps, put back the day he logs the lift. */
  climb_from?: { kg: number; reps: string }
  /** He has logged it since, so the forecast never climbs on its own again. */
  climb_stopped?: true
  /**
   * HE SET THIS WEEK'S WEIGHT HIMSELF ("Change weight", advise then allow, item 12, 28 Nov 2026). Today's card shows it
   * rather than the log's progression for this session, and the week's settle passes (one weight per prescription, the
   * coherence clamps) leave it as he set it. Only on the week he changed; the next session reads his log as usual.
   */
  weight_set_by_user?: boolean
  /**
   * What is holding this week's weight where it is, when something is —
   * LoadPrescription.hold as computed for this slot's NATURAL prescription
   * (before any rep bump re-prescribed it), plus one the generator adds
   * afterwards:
   *   'ceiling'    the unverified ramp reached the standards estimate
   *   'implement'  the improvised-implement safety cap, or a forced price clamped at the implement's realistic ceiling
   *   'stated_limit'
   *                at the heaviest dumbbell/kettlebell the trainee has said
   *                they own (see LoadPrescription.hold)
   *   'floor'      rounded up to the bar / the lightest pair
   *   'matched'    lowered by enforceOneWeightPerPrescription to match the
   *                same lift's other slot this week
   *   'unaffordable_step'
   *                one real notch of this implement is more than 12% of the
   *                current load (2kg is 27% of a 7.5kg lateral raise), so
   *                exercise-plan.ts holds the weight flat and ramps reps
   *                instead — its `loadStepUnaffordable`. A DECISION, not a
   *                limit, and the right one; it had nowhere to be recorded
   *                until 19 Sep 2026, which is why it was the commonest
   *                reason a weight stopped moving and the one thing no
   *                screen could explain. Measured that day: 236 of the 241
   *                unexplained repeated weeks in a 1,024-plan sweep.
   * The load_guidance sentence says the first three in words; this is the
   * same fact in a form a measurement can read. Absent otherwise.
   *   'coherence'  (3 Nov 2026) lowered to stay in proportion with another lift: the day's main lift, the flat press,
   *                or the same muscle group's lightest this week. It moves again when that lift does.
   */
  load_hold?: 'ceiling' | 'implement' | 'stated_limit' | 'floor' | 'matched' | 'unaffordable_step' | 'coherence'
  /**
   * ON A TESTING-WEEK SLOT ONLY: the heaviest weight this slot's later weeks have already been written from
   * (calibration-anchor.ts, 18 Nov 2026). Evidence is used once: the same sets never write the plan a second time, so
   * a weight lowered afterwards (an ease-off, a correction) is not quietly raised again the next time the plan loads.
   * A heavier set logged later is new evidence and anchors again. Never shown; changes nothing about this week.
   */
  calibration_anchored_kg?: number
  /**
   * ON A CALIBRATION-RAMP SLOT ONLY (the lead's review of 3d32785, M5): the max its later blocks were last priced from,
   * rounded to 0.01 kg. Evidence is used once: the same sets never reprice the later blocks again (an edit made since is
   * left standing); different evidence (another set that changes the max) prices them again. Never shown.
   */
  ramp_priced_max_kg?: number
  /**
   * THE CALIBRATION RAMP (calibration-ramp.ts, Builder B5g, 12 Dec 2026): this main lift's build-up is a ramp to a target
   * set, set 1. 'first' on the plan's testing week (priced at the estimate, no discount); 'block' on a block start (a
   * short ramp from the carried estimate whose answer re-anchors the block, in place of the block-start offer); 'light' on
   * the testing week for a beginner or a novice's spinal lift (two light rungs, the testing week's discounted aim).
   */
  calibration_ramp?: 'first' | 'block' | 'light'
  /**
   * THE EXERCISE THIS ONE REPLACED, by her choice (a swap), so a later rebuild can put her choice back where the
   * fresh plan brings the old one (run 5, H28, 11 Oct 2026: a rebuild dropped a Dumbbell Rows swap and handed back
   * the lift she had swapped out). Only a swap writes it; generation never does.
   */
  swapped_for?: string
  /** He put this exercise on the session himself (session-edit.ts), so a health tick advises about it and never takes it off (hisOwnPick). */
  added_by_person?: boolean
  /** Generation only, never saved: the sets a low-recovery week is over by, or -1 on work put in for a short muscle (block-volume.ts takes as many off elsewhere). */
  week_over?: number
  /** Generation only, never saved: put in because the day had time to spare, so the first to go where a block's longer rests leave none. */
  spare_work?: boolean
  /** An easier version in the main lift's place on day one (exercise-plan.ts slotRole): it keeps the main lift's sets. Generation only. */
  in_main_place?: true
  /**
   * A STAND-IN'S PROVENANCE (the lead's ruling K3, 11 Dec 2026): this lift took the place of HIS lift `name` because a hard
   * stop ruled that one out (`reason`: her pregnancy weeks, an injury or ease-off, his kit, his never-again list). On
   * every road, once `name` passes the same check again, it comes back and this goes (keep-his-lifts.ts
   * bringBackStandIns). Written by the keep pass and the kept-day stops; generation never writes it.
   */
  stands_in_for?: {
    name: string
    reason: StandInReason
    /**
     * THE ROLE HIS LIFT HAD IN THE SESSION (B6 third review, A): the movement and tier of the slot HE held, read when the
     * stand-in was written. His lift comes back into that role (a main squat swapped for a tier-2 leg press returns as the
     * main lift, never as an accessory), and the keep pass matches it to a fresh slot by it. The stand-in's own movement
     * and tier are its catalogue entry's, never his slot's. Absent on stand-ins written before it: his lift then keeps its
     * own catalogue role.
     */
    slot?: { movement_pattern?: MesocycleMovementPattern; tier?: ExerciseTier }
  }
  /**
   * What the frozen-load rep bump did this week, when it ran at all (the
   * weight did not move from last week and the lift is eligible):
   *   'bought'       a rep was added on top of the phase's range
   *   'capped'       already MAX_FROZEN_LOAD_REP_BUMP reps above it — held by design
   *   'range_fixed'  no permitted bump size can change this rep range (the
   *                  experience floor under a negative phase shift) — the
   *                  lever is mechanically absent, a prescription decision
   *   'band'         declined by the 25% divergence backstop
   *   'matched'      whatever the bump did, the rep target was then set to
   *                  the one this lift already shows at this weight this
   *                  week (one target per lift per week)
   *   'held'         the week is held at the cap (the backstop, or the estimate for a lifter the
   *                  app may not progress freely): it repeats the week before, weight AND reps,
   *                  by decision (the lead's review, 18 Dec 2026)
   * Absent when the bump was not in question (weight moved, deload, carry…).
   */
  rep_bump?: 'bought' | 'capped' | 'range_fixed' | 'band' | 'matched' | 'held'
  /**
   * The carry twin of `rep_bump` — what the frozen-load DISTANCE ramp did
   * this week, when it ran at all (a carry, weight unchanged from last
   * loading week):
   *   'walked'  the carry goes further this week than last
   *   'capped'  already MAX_FROZEN_CARRY_DISTANCE_STEPS steps up — held by
   *             design, and there is no lever left
   * Absent when the ramp was not in question (not a carry, weight moved,
   * deload). Added 5 Sep 2026: without it a carry parked at its distance cap
   * was indistinguishable, to anything reading a plan, from one still
   * progressing — and 490 of 4,892 carry slots in the sweep sit at the cap.
   */
  distance_bump?: 'walked' | 'capped'
  /**
   * Per-set load breakdown for externally-loaded work — the last entry is
   * always the top/working set (same value as suggested_load_kg). Ramps
   * progressively across sets for compounds in strength/power phases;
   * flat/straight (every entry equal) otherwise. null for bodyweight
   * movements or primers, where a single load doesn't apply.
   */
  per_set_load?: { set_number: number; load_kg: number; display: string }[] | null
  /**
   * Ramp-up-visibility fix: the day's warmup.ramp_ups (warmup.ts) already
   * computed a build-up scheme for every qualifying externally-loaded
   * compound, but it lived ONLY on WorkoutDay.warmup — a day-level block
   * with no code path back onto the Exercise it belongs to, and the UI
   * only ever rendered that block, collapsed by default, with no visual
   * tie to this exercise's row. This is the same RampBlock, copied onto
   * the specific Exercise it applies to (see exercise-plan.ts's day-build
   * loop) so the exercise row itself can render it — undefined for
   * anything that didn't qualify (bodyweight work, isolation, a light
   * tier2 accessory below the ramp threshold).
   */
  ramp_up?: import('./warmup').RampBlock
  /**
   * Present only for an assistance-loaded exercise (ExerciseEntry.assistance
   * — today, only Pull-Ups (Assisted)); mutually exclusive with
   * suggested_load_kg, never both set. Unlike load, LOWER is progress here —
   * see load-prescription.ts's prescribeAssistance and AssistanceChip.tsx,
   * which render this with an inverted (down = good) cue instead of
   * LoadChip's up = good framing.
   */
  suggested_assistance_kg?: number | null
  /** True once suggested_assistance_kg has reached 0 — full bodyweight range on the assisted machine, the natural cue to try the real (unassisted) exercise next. */
  assistance_ready_to_graduate?: boolean
  /**
   * VISION.md Step 2 ("where a choice is non-obvious, say why"). Set only
   * when this exercise's win over its runner-up at generation time was
   * decided by one identifiable factor (see explainWinner in
   * exercise-plan.ts) — most exercises won't have one, by design. undefined
   * for the primer (its selection is a plain shuffle, out of scope) and for
   * anything chosen outside initial generation (manual swaps, substitutions).
   */
  selection_note?: string
  /** A jump-training block in the movement-prep slot (workout-types.ts): foot contacts, never a weight. */
  jump_block?: boolean
  /**
   * VISION.md Step 4 ("logged sets... should feed the next block"). Set only
   * on week 1 of a block whose starting weight was held flat because the
   * PREVIOUS block showed no real progress (neither more weight nor more
   * reps) across at least two real logged-session comparisons — see
   * block-review.ts's didExerciseStallInBlock. Read by TodayPanel in
   * preference to the live single-session progression note for that one
   * week, then falls back to the normal live note from week 2 onward. This
   * is an automatic hold, not a proposal — the trainee can always log a
   * heavier weight than it suggests, same as any other suggested load.
   */
  block_hold_note?: string
}

export interface MesocycleWeek {
  week_number: number
  label: string
  days: WorkoutDay[]
  /** Which periodization block this week belongs to (1-indexed). */
  block_number?: number
  week_in_block?: number
  phase_label?: string
  phase_focus?: string
  is_deload?: boolean
  coach_note?: string
  /** True for week 1 when the trainee didn't report known working weights — loads are deliberately capped so they can find their numbers. */
  isCalibrationWeek?: boolean
}

export interface RecommendedCardio {
  activity: string
  duration: number
  targetRpe: number
  timing: 'post_session' | 'independent_session' | 'rest_day'
  reason: string
  /**
   * True when this entry exists only to fill a day that ran short on time
   * (see applyDurationFiller in exercise-plan.ts) rather than counting
   * toward the goal's actual weekly conditioning-frequency target. Distinct
   * from the assignConditioningNotes-driven entries, which DO count toward
   * that target — conflating the two inflated the conditioning-day count for
   * any user whose conditioning_preference expected fewer (or zero) sessions.
   */
  is_filler?: boolean
  /**
   * EASY CARDIO ON A REST DAY THAT IS PART OF THE PLAN (fat loss on the session sheets, the lead's ruling 2 Jan 2027, left to them by the owner). The one flag: screens and the coach stop
   * calling it optional. Everything else about the day is a rest day's, on purpose (no exercises, no plannedActivity, timing 'rest_day'), so skipping it is never a missed
   * workout, a session due, or a word from the coach.
   */
  in_plan?: true
  /** His picked format (workout-types.ts): the stations and the numbers the card and the round timer read. */
  format?: TrainingFormat
}

/**
 * A CONDITIONING OR CLASS FORMAT HE PICKED (workout-types.ts, his ruling 15 Dec 2026). `rounds` counts every work
 * interval the round timer runs (an EMOM: one a minute; an AMRAP: one countdown). `eased`: the week's hard-day budget
 * kept the stations at an easy pace (hard-days.ts).
 */
export interface TrainingFormat {
  type: 'hiit' | 'circuits' | 'classes'
  kind: 'emom' | 'amrap' | 'tabata' | 'circuit' | 'class'
  stations: string[]
  minutes: number
  rounds: number
  workSeconds: number
  restSeconds: number
  /** Tabata and a class: how many blocks. */
  blocks?: number
  /** EMOM and AMRAP: reps of each move. */
  reps?: number
  eased?: boolean
  /** Made lighter or shorter for one day (lighter-today, the readiness check-in, an easier week, shorten): fewer rounds, RPE 7 at most. */
  lightened?: boolean
  /** The goal conditioning this format took the place of (null: a session of its own, with none before it), so a format
   *  whose stations an edit rules out can go back to it (workout-types.ts settleFormatsAndJumps). */
  was?: { activity: string; duration: number; targetRpe: number; reason: string } | null
}

/**
 * An activity-shaped day's ENTIRE prescription — a walk, a swim, a ride,
 * expressed as duration and effort rather than sets and reps.
 *
 * Deliberately a SIBLING of recommendedCardio, not a reuse of it: that field
 * means "an optional add-on attached to a gym day" (or a filler on a rest
 * day), and conflating the two would make "is this the whole session or an
 * extra?" unanswerable from the data. A WorkoutDay carrying this field has
 * exercises: [] and is the complete plan for that day.
 *
 * CORRECTED 15 Sep 2026: this said "nothing generates these yet". One does —
 * toStartingOutDay in starting-out.ts, the beginner's walking plan — and had
 * for some time. The stale note is worth recording rather than just deleting,
 * because it is exactly what let the field go unrendered: the type said
 * nothing produced these, so nobody looked for a screen that had to show one.
 * Rendered by ActiveRecoveryCard (the day itself), ProgramBrowse (the week
 * list) and TodayPanel (tomorrow's preview and the peek).
 */
export interface PlannedActivity {
  /** Plain activity name as the user would say it — "Walk", "Swim". */
  activity: string
  /** Minutes for this single session. */
  duration: number
  /**
   * Perceived-effort target on the same 1-10 scale RecommendedCardio uses,
   * so both surfaces can render effort identically. Optional: a first
   * walking prescription may deliberately carry no effort target at all.
   */
  targetRpe?: number
  /** Coach-voice reason this session is what it is, same role as Exercise.selection_note. */
  reason?: string
  /**
   * THE ROUNDS, WHEN THE SESSION IS INTERVALS (Ashley, 23 Nov 2026): "4 × 3 min, 1 min rest" on the bike is started on
   * the round timer from the day's card and logged when it ends. Read through plannedRoundsOf (planned-rounds.ts),
   * which also reads a protocol written into `activity`; absent, the session is minutes and effort as before.
   */
  rounds?: { rounds: number; workSeconds: number; restSeconds: number }
  /** HE put this session on the day (the coach's cardio card, on his yes): an update to the latest version keeps it (plan-update.ts). */
  placed_by_person?: boolean
  /** ...but the session was the APP'S suggestion he accepted (the coach's conditioning week, B5e F6): the hard-day budget
   *  (hard-days.ts) may still ease it, as it does the app's own added work. */
  app_suggested?: boolean
  /** His picked format, for a class-style session (workout-types.ts). */
  format?: TrainingFormat
}

export interface WorkoutDay {
  /** The blueprint day this is (session-blueprints.ts DAY_TYPES): a day that has one is never rebalanced by the old passes. */
  day_type?: string
  /** ...and which of the sheet's four blocks it was written for: a repeated block keeps its own, whatever number the plan gives it (blueprint-edit.ts sheetBlockOf). */
  sheet_block?: number
  /** On the first day of the week a plan is drawn from, never on a saved one: that week without its extra hamstring work (exercise-plan.ts generateMesocycle). */
  drawn_without?: WorkoutDay[]
  /** Only drawn as rest from her due date on (due-date-rest.ts); the stored plan still holds the session. No save takes it (mesocycle-shape.ts). */
  drawn_rest?: true
  day: string
  focus: string
  exercises: Exercise[]
  /** He re-ordered this day himself (moveExerciseInSession, every surface): the saved-plan compound repair leaves his
   *  order alone (compound-repair.ts, the lead's sweep of 3 Dec 2026). */
  order_set_by_person?: boolean
  /** A session HE ADDED to a day the plan left without one (session-edit.ts, 5 Dec 2026): the day as it was before
   *  (`prior`), so taking the session off puts it back exactly. `prior: null` means the plan had no row that day. */
  added_session?: { prior: WorkoutDay | null }
  /** This walk stands where training would be, because he is waiting for a GP (gp-walks.ts): what the offer to build training back reads. */
  waiting_for_gp?: true
  warmup?: import('./warmup').WarmupBlock
  conditioning_note?: string
  recommendedCardio?: RecommendedCardio
  /**
   * The optional mobility close-out for a day that ALREADY carries its own
   * cardio and still runs short of the time the trainee set aside. Always
   * `is_filler: true`, always `post_session`, always mobility — the day has
   * had its conditioning. See applyDurationFiller in exercise-plan.ts.
   *
   * A SECOND field rather than a second use of recommendedCardio because a
   * day can hold only one of those, and that one limit is exactly why these
   * days were skipped: until 23 Sep 2026 the filler passed over any day that
   * already had cardio, so the one day of the week that got the goal's cardio
   * was reliably the SHORTEST. Like every filler it is elastic — see
   * yieldFillerTo in session-duration.ts.
   */
  mobilityFiller?: RecommendedCardio
  /**
   * Set when this day's whole prescription is an activity rather than a gym
   * session — see PlannedActivity. Mutually exclusive with a populated
   * exercises array in practice, though nothing enforces that structurally.
   * A day carrying this ALSO carries is_scheduled: it is a session, not a
   * rest day, and every reader deciding "is this a session?" must ask the
   * flag rather than counting exercises.
   */
  plannedActivity?: PlannedActivity
  /**
   * Whether this day is a SCHEDULED training day, independent of whether it
   * carries gym exercises. Before this existed, "scheduled" was inferred
   * downstream as `exercises.length > 0` (dashboard-data.ts's streak input),
   * which silently means an activity day — walk, swim, no exercises array —
   * could never count as scheduled, so logging it would never build a
   * streak. Readers should prefer this field and fall back to the old
   * inference only when it's absent (pre-existing stored plans).
   */
  is_scheduled?: boolean
  /**
   * Plain-language note for the case a block's exercise structure had to
   * lose a whole exercise (not just sets) to fit that block's own real
   * rest cost — see sizeBlockToRestBudget in exercise-plan.ts. Set once per
   * block, only on days it actually applies to; never implies a defect,
   * just explains why this block looks lighter than an earlier one.
   */
  block_size_note?: string
  /**
   * Set when this ONE day was deliberately cut down to fit the time somebody
   * actually had — "I've only got 25 minutes today", 13 Sep 2026. Holds the
   * number of minutes that was asked for.
   *
   * Rides in the week row's existing `days` jsonb, so it costs no migration.
   *
   * It earns its place twice. The screen says the session was shortened on
   * purpose rather than showing a thin day with no explanation; and
   * describeSessionShortfall reads it and stays QUIET, because warning that a
   * deliberately shortened session is short is the app arguing with a decision
   * the person just made.
   *
   * Scoped by which week row gets written, not by anything here: a shortening
   * saved with scope 'today' touches only this week, so the same day next week
   * is the full session again.
   */
  shortened_to_minutes?: number
  /**
   * Which version of the app's programming built this day (plan-update.ts, his "yes add the update my plan button",
   * 11 Dec 2026). Rides in the week row's `days` jsonb, so it costs no migration; a day with none was built before
   * versions were stamped and reads as version 1. The plan reads "older" when a session ahead carries less than
   * PLAN_ENGINE_VERSION, and only then is "Update my plan" offered.
   */
  engine_version?: number
  /**
   * Set when this ONE day was swapped for a different KIND of session —
   * "let's do a cardio workout today", Ashley's live test 19 Oct 2026, and
   * her ruling of 20 Oct: "Drop it, today only". See session-kind.ts.
   *
   * Rides in the week row's `days` jsonb like `shortened_to_minutes`, so it
   * costs no migration. It carries the PLANNED day and any other day the
   * week's balance pass touched, so "put my planned session back" restores
   * the week exactly, after a reload too.
   */
  kind_today?: import('./session-kind-marker').KindTodayMarker
  /**
   * Set when "make it easier" took this ONE day a step lighter (1 Nov 2026, whole-app test): the shorter session it
   * leaves is her choice, so the "runs shorter than you asked for, your equipment..." note must not explain it.
   * Rides in the week row's `days` jsonb like `shortened_to_minutes`; scoped by which week row is written.
   */
  lightened_today?: boolean
  /** A few sets fewer in the two weeks after a first session back (come-back-plan.ts): the date the plan's own sets return. */
  easing_back_until?: string
  /** The planned day and a fingerprint of what "make it easier" left, so Undo can put it back exactly (lighter-today.ts). */
  lightened_from?: import('./lighter-today').LightenedFrom
}

export interface ConstraintTraceEntry {
  exercise: string
  stage: 'equipment' | 'injury' | 'style' | 'skill' | 'time_cap' | 'exclusion' | 'structure'
  reason: string
  /** Present only on time_cap rest-trim entries (trimWeekRestForBudget) — how many seconds this one cut removed, so a magnitude report can aggregate real numbers instead of parsing `reason` strings. */
  secondsCut?: number
}

export interface ConstraintTrace {
  equipment_filtered: ConstraintTraceEntry[]
  injury_filtered: ConstraintTraceEntry[]
  style_filtered: ConstraintTraceEntry[]
  skill_filtered: ConstraintTraceEntry[]
  time_cap_adjusted: ConstraintTraceEntry[]
  exclusion_filtered: ConstraintTraceEntry[]
  /** Weekly-aggregate corrections (push:pull balance, squat/hinge/push/pull pattern coverage) that no single day's own selection can see — see balanceWeeklyStructure in exercise-plan.ts. */
  /** Exercises the weekly-volume step put in: the low-recovery trim keeps them and takes other work instead. */
  volume_added?: string[]
  structure_adjusted: ConstraintTraceEntry[]
  pool_size_after_each_stage: { equipment: number; injury: number; style: number; skill: number; final: number }
}

export interface PlanResult {
  plan: WorkoutDay[]
  constraint_trace: ConstraintTrace
  /**
   * Exercise names that filled a REQUIRED track slot somewhere in the base
   * plan (see selectExercisesForTrack's requiredNames, threaded here via
   * balanceWeeklyStructure's weeklyRequiredNames) — carried forward so any
   * later trimming pass (sizeBlockToRestBudget in exercise-plan.ts) can
   * extend the same "never silently drop a required slot" protection
   * stageTimeCap already applies at generation time.
   */
  requiredNames: string[]
}

export interface Meal {
  id?: string
  name: string
  calories: number
  protein: number
  carbs: number
  fat: number
  portion_size: string
  prep: string
  substitution: string
  ingredients?: string[]
  is_verified?: boolean
  /** Somebody else cooks this meal for him (meals-elsewhere.ts): the kitchen's portion, not his to move or re-size. */
  cooked_elsewhere?: boolean
  sub_calories?: number
  sub_protein?: number
  sub_carbs?: number
  sub_fat?: number
  sub_portion_size?: string
  sub_prep?: string
  sub_ingredients?: string[]
}

export interface MealPlanDay {
  meal: string
  items: Meal[]
}

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export type DayName = typeof DAY_NAMES[number]

export type MessageStatus = 'pending' | 'streaming' | 'complete' | 'failed'

/**
 * VISION-ARCHITECTURE.md §2/§3 — a turn that produced a plan-mutation
 * proposal, an append-only receipt, or a natural-language-logging
 * clarification renders ONE of these (D1: never the model's own prose on
 * that turn). Ephemeral/client-side only — not persisted to
 * chat_messages.action_data or restored across a reload; the underlying
 * pending_actions row is the durable record.
 */
export interface ChatPendingActionView {
  id: string
  kind: string
  status: import('./pending-actions-store').PendingActionStatus
  diff: import('./pending-actions-store').ProposalDiff
  /**
   * When the offer stops working (pending_actions.expires_at). Carried onto
   * the card so it can LOOK expired once it is (L33) and so the coach's
   * history can say the offer is closed (H22.1) — until 9 Oct 2026 the only
   * way either found out was somebody tapping a dead button. Optional:
   * cards cached before that date do not have it.
   */
  expiresAt?: string
  /** A line under a still-live offer: why the last tap did nothing ("couldn't reach the server"). Never stored. */
  notice?: string
  /** Greyed because a newer offer for the same thing replaced it (6 Dec 2026): says so, never "ask me again". Never stored. */
  superseded?: boolean
}

export interface ChatReceiptView {
  kind: 'log_workout' | 'propose_fat_loss_change' | 'propose_cardio_remove' | 'propose_session_delete' | 'propose_exercise_swap' | 'propose_exercise_add' | 'propose_exercise_remove' | 'propose_exercise_reorder' | 'propose_meal_swap' | 'propose_custom_meal' | 'propose_meal_food_add' | 'propose_meal_food_remove' | 'propose_meal_food_replace' | 'propose_meal_food_resize' | 'propose_injury_adaptation' | 'propose_injury_as_lasting' | 'propose_injury_recovered' | 'propose_equipment_adaptation' | 'propose_kit_change' | 'propose_volume_change' | 'propose_session_shorten' | 'propose_session_length' | 'propose_running_goal' | 'propose_schedule_change' | 'propose_style_change' | 'propose_goal_change' | 'propose_concurrent_activity' | 'propose_rest_day' | 'propose_train_today' | 'propose_own_workout' | 'propose_lift_effort' | 'propose_exercise_dose' | 'propose_meals_elsewhere' | 'propose_freestyle_day' | 'propose_cardio_days' | 'propose_enjoyed_training' | 'propose_macro_split' | 'propose_missed_session' | 'propose_block_decision' | 'propose_readiness_lighter' | 'propose_session_activity_swap' | 'propose_weigh_in' | 'memory_fact_saved' | 'memory_goal_saved' | 'memory_context_fact_saved' | 'display_name_saved' | 'grocery_item_added' | 'grocery_item_removed' | 'grocery_day_added' | 'water_logged' | 'steps_logged'
  title: string
  rows: { label: string; detail: string; note?: string }[]
  summary?: string
  status: 'done' | 'partial' | 'failed'
  result?: import('./pending-actions-store').PendingActionReceipt
  /** Opaque undo handle: a set's natural-key tuple (JSON), a meal event's clientId, or a pending_actions id for a swap's pre_image restore. */
  undoToken?: string
  resolvedAt?: string
}

export interface ChatClarificationView {
  contextLines?: string[]
  prompt: string
  options: { label: string; value: string }[]
  /**
   * Set when the answer is typed rather than picked — a weight, a sets×reps.
   * A question with neither options nor this is one nobody can answer, which
   * is what produced the endless correction loop (Ashley, 8 Sep 2026).
   */
  answerPlaceholder?: string
  /** Correlates the chosen answer back to the parse session awaiting it. */
  resolverId: string
}

export interface ChatMessage {
  id?: string
  profile_id?: string
  role: 'user' | 'assistant'
  content: string
  status?: MessageStatus
  action?: PlanAction
  pendingAction?: ChatPendingActionView
  receipt?: ChatReceiptView
  clarification?: ChatClarificationView
  quickReplies?: string[]
  created_at?: string
  /**
   * A COACH REMINDER the server wrote into the chat (6 Nov 2026, her "Chat,
   * with a shortcut"): which moment it was, and the small button under it.
   */
  reminder?: { moment: string; shortcut: 'exercise' | 'nutrition' | null }
  /** The chat's opener bubble about today's session (never saved): its "Feeling good" opens the session (4 Dec 2026). */
  opensSession?: boolean
  /**
   * THE MESSAGE THIS ONE REPLIES TO (his request 22 Nov 2026, "1, build it": swipe or hold to reply, WhatsApp's
   * way). A quote: who said it and its first words, kept with the reply. chat-reply.ts.
   */
  replyTo?: import('./chat-reply').ReplyRef
  /**
   * How this turn's request ENDED, when the turn itself no longer says:
   * 'refused' on a reply that is the app declining to build a card, and the
   * last known outcome of a card whose view was dropped when history was
   * re-read from the server. Never rendered — read only by the history the
   * coach is sent (chat-plan-context.ts, stampTurnOutcome).
   */
  outcome?: import('./chat-plan-context').TurnOutcome
  /**
   * WHAT THE BUBBLE SHOWS once its card was applied (6 Dec 2026, his live chat: "Want me to put...?" stayed on screen
   * above its own "Scheduled" receipt, a question still asking after the answer). The offer's question is left out;
   * `content` keeps it for the coach's history, stamped with the outcome. Absent: the bubble shows `content`.
   */
  shownContent?: string
}

// ReplaceFoodAction/ReplaceExerciseAction are gone — categorically
// superseded by propose_meal_swap/propose_exercise_swap's pending-action
// rail (ChatPendingActionView/ChatReceiptView above), not merely disabled.

export interface BanExerciseAction {
  type: 'ban_exercise'
  exercise_name: string
  reason: string
}

export interface LogWorkoutSessionAction {
  type: 'log_workout_session'
  day: string
  logs: Array<{ exercise_name: string; sets_completed: number; reps_completed: number; weight_kg: number }>
}

export interface LogWeightAction {
  type: 'log_weight'
  weight_kg: number
}

export interface LogWorkoutSetAction {
  type: 'log_workout_set'
  exercise_name: string
  set_number: number
  reps: number
  weight_kg: number
  is_bodyweight?: boolean
  rpe?: number
}

/**
 * The coach marked a day as deliberately swapped for another activity.
 *
 * The edge function has ALREADY written workout_sessions.swapped_for_activity
 * by the time this arrives — it only emits the action when its own write
 * succeeded (`action: dbSuccess ? {...} : undefined`). So the client's job is
 * purely to refresh, exactly like log_workout_session.
 *
 * MISSING FROM THIS UNION UNTIL NOW, which is the whole reason this type
 * exists: applyPlanAction fell through to `return false` and told the user
 * "Action failed — the change was not applied" about a write that HAD landed.
 * The comment on LogWorkoutSetAction's branch describes the identical bug,
 * one action type earlier. See test:chat-actions, which now makes it
 * impossible to add a server action and forget the client half.
 */
export interface SwapSessionForActivityAction {
  type: 'swap_session_for_activity'
  activity_name: string
  date?: string
}

// AdjustVolumeAction/UpdateScheduleAction are gone too (audit §2.4), one
// round after replace_food/replace_exercise and for the same reason: both
// are propose_volume_change / propose_schedule_change on the pending-action
// rail now, which never routes through PlanAction.
export type PlanAction = BanExerciseAction | LogWorkoutSessionAction | LogWeightAction | LogWorkoutSetAction | SwapSessionForActivityAction

// ============================================================================
// Daily Tracking Types (connects workout engine to nutrition/carb-cycling)
// ============================================================================

export interface DailyMetric {
  id?: string
  profile_id: string
  date: string
  weight_kg: number
  body_fat_percentage?: number
  created_at?: string
  updated_at?: string
}

export type WorkoutSplitType =
  | 'REST'
  | 'FULL_BODY_POWER'
  | 'PUSH'
  | 'PULL'
  | 'LEGS'
  | 'UPPER'
  | 'LOWER'
  | 'CHEST_TRICEPS'
  | 'BACK_BICEPS'
  | 'SHOULDERS_ABS'
  | 'CONDITIONING'

export interface DailyNutritionTarget {
  id?: string
  profile_id: string
  date: string
  workout_split: WorkoutSplitType
  target_calories: number
  target_protein_g: number
  target_carbs_g: number
  target_fats_g: number
  calculated_bmr?: number
  estimated_eee?: number
  calculated_tdee?: number
  /** The weight (kg) actually used to derive this snapshot's targets — the 7-day-average anchor from getEffectiveTargetWeightKg, not necessarily the latest single weigh-in. Null on rows written before this field existed. */
  calculated_weight_kg?: number | null
  created_at?: string
  updated_at?: string
}

export interface WorkoutSession {
  id?: string
  profile_id: string
  date: string
  split_type: string
  duration_minutes: number
  is_completed: boolean
  nutrition_target_id?: string
  created_at?: string
  updated_at?: string
  /** Stamped by ensureSessionSynced on the first set saved that day. */
  started_at?: string
  /** Stamped by markSessionCompleted (explicit Finish, or the stale auto-close). */
  finished_at?: string
  week_number?: number | null
  day?: string | null
  notes?: string | null
  /**
   * Set when the trainee deliberately swapped this day's lifting for something
   * else ("I'm doing Muay Thai instead") — the activity's name, as they said
   * it. Absence means an ordinary session, so no existing row changes meaning.
   *
   * Exists because the coach used to reply "I'll make sure today is marked as
   * a rest day" and had no tool that could: classifyDay ends
   * `dateStr < todayStr ? 'missed' : 'due'` with nothing in between, so a day
   * announced in advance showed as MISSED the next morning. What they did
   * instead goes to cardio_logs, not here — one fact, one home.
   */
  swapped_for_activity?: string | null
  /**
   * Set when the trainee chose to rest a prescribed training day and said so
   * ("rest day today") — with nothing in its place. Distinct from
   * swapped_for_activity above, which names what they did INSTEAD: this is
   * the answer with no activity in it, and the two must not share a column
   * because their marks say opposite things (work happened elsewhere, versus
   * no work happened and that was the plan).
   *
   * Exists because the coach replied "I will mark today as a rest day for
   * you" and had no tool that could — the same shape swapped_for_activity was
   * added to fix, caught again on 31 Aug 2026 in its plainer form.
   */
  deliberate_rest?: boolean | null
  /**
   * "I missed it" — the person said this day's session did not happen, and
   * nothing replaced it. Distinct from deliberate_rest on purpose (Ashley,
   * 10 Sep 2026: a missed day stays missed; it is not a rest she chose) and
   * from the week strip's own inference, which marks a bare past day missed
   * without anyone saying so. Column added by migration
   * 20260910160000_add_marked_missed.
   */
  marked_missed?: boolean | null
  /**
   * Set when this date's prescribed session is being RUN ON ANOTHER DAY —
   * "I'll do it tomorrow". The third answer neither column above can hold:
   * swapped_for_activity says work happened elsewhere, deliberate_rest says
   * no work happened and that was the plan, and this one says the work is
   * still owed, on a named day.
   *
   * ON THE ORIGIN ROW ONLY. The receiving day is derived (session-move.ts's
   * sessionForDate), never stored, so the two ends of a move cannot drift
   * apart — the failure this repo has now found four times, most recently
   * with the week strip drawing a swap glyph while TodayPanel went on
   * offering "Start workout" for the same day.
   */
  moved_to_date?: string | null
  /**
   * How the session felt, in the trainee's own answer to the coach asking.
   * The document Ashley shared ("The Coach's Decision Stack") rates affect
   * DURING exercise as the strongest predictor of whether someone comes back
   * — stronger than any programming variable — and the app had no way to
   * capture it: attendance and load both move only after someone has already
   * begun leaving.
   *
   * Absent means NEVER ASKED. Not "fine", not "declined to say". The coach's
   * context line keys on that absence, so absence is also what stops the
   * question being asked twice.
   */
  felt?: SessionFeel | null
  /**
   * What they actually said, verbatim, alongside the bucket — "brutal but
   * good" and "just miserable" are the same `felt` and not the same sentence.
   * Kept for the same reason record_fact keeps a note beside its structured
   * field, and it is the half that makes the coach's next reply worth reading.
   */
  felt_note?: string | null
}

/**
 * The four buckets, mirrored by a CHECK constraint in
 * 20260902140000_add_session_feel.sql. Ordered easy -> rough deliberately:
 * `FEEL_SCALE.indexOf` is how session-feel.ts compares two answers without a
 * second lookup table.
 */
export type SessionFeel = 'easy' | 'good' | 'hard' | 'rough'
export const FEEL_SCALE: SessionFeel[] = ['easy', 'good', 'hard', 'rough']

export interface WorkoutExerciseRow {
  id?: string
  workout_session_id: string
  exercise_name: string
  tier: number
  execution_order: number
  sets: number
  reps_scheme: string
  rest_seconds: number
  rpe_target?: number
  is_superset: boolean
  superset_group_id?: string
  created_at?: string
  updated_at?: string
}

export interface ExerciseSetLog {
  id?: string
  user_id: string
  date: string
  exercise_name: string
  /** Stable slug identity (C0) — present on every row written through set-log-store; absent only on pre-C0 legacy shapes. */
  exercise_id?: string
  set_number: number
  weight_kg: number
  reps_completed: number
  is_bodyweight: boolean
  /** What reps_completed counts: reps, seconds (holds/intervals), or meters (carries). */
  unit?: 'reps' | 'seconds' | 'meters'
  rpe?: number | null
  is_warmup?: boolean
  /**
   * 0 (or absent) = a set in its own right. 1, 2, ... = a DROP hanging off the
   * set with the same `set_number` — the continuation you do straight after it
   * with less weight and no rest.
   *
   * Ashley's ruling, 19 Sep 2026, from three options: a drop gets a proper
   * marker, over being stored as an ordinary extra set. The rejected option is
   * why the column is worth its migration — with drops numbered 4 and 5, every
   * reader outside the exercise screen would have counted five sets where
   * three were performed.
   *
   * WHAT IT COUNTS TOWARD: volume, yes. The set count, a personal best, and
   * the weight next week anchors to, no — a drop is done in a deliberately
   * fatigued state with no rest, so it is the easier half of one effort rather
   * than a fresh attempt. See docs/plans/ramp-and-working-sets.md.
   */
  drop_index?: number
  completed_at?: string
  /**
   * WHERE THIS ROW STANDS WITH THE SERVER. Absent on a row the server has —
   * which is every row read from it, so nothing that predates this field has
   * to change.
   *
   *   saving  — on this phone, its first attempt to send under way (normally
   *             gone in under a second)
   *   waiting — on this phone, an attempt has failed or the phone is offline;
   *             it sends itself when a request gets through
   *   failed  — the server refused it, or the app gave up. Kept on this phone
   *             and on the grid until someone retries or deletes it.
   *
   * Never a column: it is set by set-log-store's read and nowhere else, and no
   * write path spreads one of these rows. Added 9 Oct 2026 (H20) so a set that
   * has not reached the server can be on the grid AND say so — before it, a
   * set that gave up left the screen altogether.
   */
  syncStatus?: 'saving' | 'waiting' | 'failed'
  /**
   * Assistance used (kg), for an assistance-loaded exercise (today, only
   * Pull-Ups (Assisted)) — undefined/null for every ordinary set. Column
   * exists (migration 20260811100000); the write path (SetGrid.tsx logging
   * UI, set-log-store.ts save/sync) and the inverted progression read-back
   * are not wired yet — see this round's decision log.
   */
  assistance_kg?: number | null
  /**
   * Weight ADDED to bodyweight for this set — a dip belt, a dumbbell between
   * the feet, a loaded backpack. NULL for every ordinary lift.
   *
   * Deliberately not weight_kg with is_bodyweight switched on: that column
   * means the weight of the thing you lifted, and making it mean two things
   * depending on a flag is the one-field-two-questions defect this repo keeps
   * relearning. A weighted pull-up is weight_kg 0, is_bodyweight true,
   * added_load_kg 15.
   */
  added_load_kg?: number | null
  /**
   * A CIRCUIT SET (circuit scoring, 19 Dec 2026): a weighted station of a designed circuit. It is in the lift's history and
   * counts for personal bests, and NEVER drives progression (isCircuitSet, circuit-score.ts). Absent on every other set,
   * and on a database that has not run the circuit migration.
   */
  circuit?: boolean
  /**
   * HIS OWN WORKOUT'S SET, never the plan's session (own-day.ts withOwnMarks, 23 Dec 2026). A mark made as the rows are
   * read, never a column. It is in the lift's history like any set; the plan's ticks and counts leave it out.
   */
  own?: boolean
}

export interface CardioLog {
  id?: string
  user_id: string
  date: string
  activity_name: string
  duration_minutes: number
  intensity_rpe: number
  avg_heart_rate?: number | null
  /** The highest heart rate over the session (health-heart.ts, 24 Nov 2026). Absent before its migration. */
  max_heart_rate?: number | null
  notes?: string | null
  /** How far, in km, only when she gave it (Sam, 20 Oct 2026). Absent on a database without the column yet. */
  distance_km?: number | null
  /** A RECORDED WALK OR RUN (activity-recording.ts, 25 Nov 2026): when Start was tapped (completed_at is End), the
   *  steps and calories the phone read for that window, and whether the calories are the app's estimate. Absent on
   *  every other log, and on a database before 20261125140000. */
  started_at?: string | null
  steps?: number | null
  active_kcal?: number | null
  kcal_estimated?: boolean | null
  completed_at?: string
}
