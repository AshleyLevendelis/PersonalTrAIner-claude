// ---------------------------------------------------------------------------
// THE PROFILE SCREEN, ON A REAL MOUNT.
//
// Until 13 Sep 2026 nothing in this folder mounted ProfileScreen at all:
// real.tsx reproduces App's settings wrapper and hands ProfileMenu an
// `onOpenProfile={noop}`, so tapping the gear opened a dropdown whose
// "Profile" item did nothing. Every Profile row the app has ever shipped was
// therefore verified by source check only — including three new ones that cap
// every prescribed weight.
//
// WHY A FOURTH ENTRY POINT RATHER THAN A FLAG ON real.tsx: the same argument
// chat.tsx makes for itself. real.tsx renders its screens inside a
// `max-w-md px-4 pb-40 pt-14` main, and ProfileScreen is a full-screen Dialog
// — measuring one inside the other answers a question about the harness.
//
// WHAT IS REPRODUCED RATHER THAN REAL, stated so the result is not overread.
// App owns the profile state and the persistence around a ceiling correction:
// it merges the patch, re-prices, saves only the weeks that moved, reverts on
// a failed save. That plumbing is reproduced here, so this page CANNOT be
// evidence about it — `test:setup-answers` §8 is what holds it, by source.
//
// What IS real and is the whole point: ProfileScreen itself, its rows and
// their gating, and `repriceForCorrectedProfile` / `describeReprice` from
// src/lib/reprice-plan.ts, called with a real generated mesocycle. The
// receipt this page displays is the app's own sentence, not a restatement —
// a harness that restates what it is testing will eventually disagree with
// it, and the disagreement looks like a bug in the app.
//
// ?fullgym=1 — the SAME page with a full-gym tier, because the rows must be
// ABSENT there. assembleProfile discards all three ceilings for a full-gym
// answer, so offering them would be a control that cannot take effect.
// ---------------------------------------------------------------------------
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SetNewPasswordScreen } from '../src/components/SetNewPasswordScreen'
import { setSupabaseClient } from '@/lib/supabase'
import './fake-health'
import './fake-strap'
import { makeFakeSupabase, type Db } from './fake-supabase'
import { generateMesocycle, setRandomSource, resetRandomSource } from '@/lib/exercise-plan'
import { seededRngFromKey } from '@/lib/seeded-random'
import { repriceForCorrectedProfile, repriceableWeekNumbers, describeReprice } from '@/lib/reprice-plan'
import { ProfileScreen } from '@/components/ProfileScreen'
import { makeKitController, clearKitStatements } from '@/lib/kit-change'
import type { MyMealsSource } from '@/lib/my-meals'
import { getPools } from '@/lib/meal-store'
import { computeTargets } from '@/lib/nutrition-targets'
import { useServablePools } from '@/hooks/useServablePools'
import { compileFoodDislikes } from '@/lib/fact-compiler'
import { computeSlotBudgets, verifyProposal, type PoolOption } from '@/lib/meal-generation'
import { MEAL_LIBRARY } from '@/lib/meal-library-data'
import { fitDishToBudget } from '@/lib/meal-library'
import type { MacroTargets } from '@/lib/types'
import type { MealSlotName } from '@/lib/meal-store'
import { profileWithKit } from '@/lib/kit-list'
import { compileKitStatements, kitFactsIn } from '@/lib/fact-compiler'
import type { UserFactRow } from '@/lib/memory-store'
import { getExerciseEntry } from '@/lib/exercise-db'
import { planDaysInWindow } from '@/lib/plan-guard'
import { banOnScreen } from '@/lib/screen-ban'
import { loadPlanEditContext } from '@/lib/plan-edit-context'
import { AppearanceProvider } from '@/hooks/useAppearance'
import type { UserProfile, MesocycleWeek } from '@/lib/types'
import { setDevClockOverride } from '@/lib/dev-clock'
import { ANCHOR_ISO, anchorDate, anchorNowMs, iso as isoOf } from './anchor.mjs'
import '@/index.css'

const PROFILE_ID = 'harness-profile'

// PINNED BEFORE FIRST RENDER — see .tour-harness/anchor.mjs. One fixed
// "today" for every run, so a driver's day-name assertions stop depending on
// what day it is where the machine is.
setDevClockOverride(PROFILE_ID, ANCHOR_ISO)
const FULL_GYM = new URLSearchParams(location.search).get('fullgym') === '1'
// INPUT ONLY. The fixture picks the DIET; the sentence under the picker is
// whatever ProfileScreen and the phrasebook decide to print for it. Writing
// the caveat text here would be the harness testing itself — the `?prep=1`
// mistake of 18 Sep 2026, which spent weeks proving a fixture's own number
// reached the screen.
const KETO = new URLSearchParams(location.search).get('keto') === '1'
// ?style=combat — a profile that ALREADY HOLDS a training style the pickers
// no longer offer (Ashley's August 2026 ruling took combat out of them). The
// fixture only sets the stored value; what the Style row then shows and
// offers is ProfileScreen's own doing.
const STYLE = new URLSearchParams(location.search).get('style')
// ?reminders=live — the profile row as it reads AFTER the reach-out migration:
// the switches column is present (empty = all on). Without it the row is as
// it reads today, and the Reminders section must say "not live yet" and offer
// no switch. The column's PRESENCE is the signal, so it is the only thing set.
const REMINDERS_LIVE = new URLSearchParams(location.search).get('reminders') === 'live'
// ?likes=1 — FOODS AND MEALS SHE LIKES (27 Sep 2026). Two meals already
// hearted, a like the coach recorded and a food she avoids, so the driver can
// see the screen show both kinds of like, take one of each away, add one of
// its own, and be refused a like of the food she avoids.
const LIKES = new URLSearchParams(location.search).get('likes') === '1'
// ?walker=1 — ON THE PATHWAY (his 13 Nov 2026 strategy, slice 3): the answers starting-out.ts reads, so Profile shows
// the "Also enjoy" row. verify:pathway taps it.
const WALKER = new URLSearchParams(location.search).get('walker') === '1'
// ?runner=1 — a 5 km running goal (strategy slice 6), so Profile shows the goal and a change offers the rebuild.
const RUNNER = new URLSearchParams(location.search).get('runner') === '1'
// &keptclash=1 — a hearted dinner, kept in the pool the way a heart survives a
// regenerate, with mushrooms in it: the food this seed already avoids. The
// Profile list must keep it and mark it (Ashley's ruling, 27 Sep 2026).
const KEPT_CLASH = LIKES && new URLSearchParams(location.search).get('keptclash') === '1'
// ?kit=1 — THE KIT LIST (Ashley, 9 Oct 2026: "Remember what they say"). A
// Minimalist profile with nothing said yet, so the ticks start from the
// choice's own assumption. The controller is the app's own builder
// (kit-change.ts makeKitController) over a real generated plan and the fake
// database; what this page reproduces is only App's "take the new plan and
// re-read the facts" — which is all `onSaved` is.
const KIT = new URLSearchParams(location.search).get('kit') === '1'
// ?ease=1 — A TEMPORARY CHANGE RUNNING (live test, 19 Oct 2026): Profile's Injuries row read "None" during a knee
// ease-off. A running knee ease-off, a running bodyweight-only week, and a shoulder ease-off that already ENDED, so
// the driver can see the rows name the running two and not the finished one. Rows shaped as the store writes them.
const EASE = new URLSearchParams(location.search).get('ease') === '1'
// ?mymeals=1 — HIS OWN MEALS (Ashley, 11 Nov 2026: "My usual meals first"). INPUT only: a plan seeded the way a
// new plan is (the app's own library, each dish re-portioned to his meal and passed through the app's own check, up
// to a hundred a meal, as a plan made since 9 Nov holds), and one food he avoids (mushrooms). What the form reads, refuses, sizes and saves is
// my-meals.ts through the app's own controller builder. A hand-written pool of two dishes a meal was tried first, then
// the library's first eight: neither had room in it, so no meal of any size could land a day and the card only ever
// said "kept at your amounts".
const MYMEALS = new URLSearchParams(location.search).get('mymeals') === '1'
const EASE_ROWS = EASE ? [
  { id: 'ease-knee', kind: 'injury', status: 'active', injury_code: 'knees', equipment_override: null, starts_at: new Date(anchorNowMs() - 2 * 86400000).toISOString(), expires_at: new Date(anchorNowMs() + 6 * 86400000).toISOString() },
  { id: 'ease-kit', kind: 'equipment', status: 'active', injury_code: null, equipment_override: 'bodyweight', starts_at: new Date(anchorNowMs() - 1 * 86400000).toISOString(), expires_at: new Date(anchorNowMs() + 3 * 86400000).toISOString() },
  { id: 'ease-old', kind: 'injury', status: 'active', injury_code: 'shoulders', equipment_override: null, starts_at: new Date(anchorNowMs() - 20 * 86400000).toISOString(), expires_at: new Date(anchorNowMs() - 6 * 86400000).toISOString() },
] : []
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const availableIdx = new Set([0, 1, 3, 4])

// home_gym by default. NOT real.tsx's ?legcurl=1, which also flips the split
// to push/pull/legs — a second change this page has no opinion about.
// ?enjoy=hiit,jumps — THE TRAINING HE ENJOYS (workout-types.ts, verify:workout-types), as INPUT; &age=N his age.
const ENJOY = (new URLSearchParams(location.search).get('enjoy') ?? '').split(',').filter(Boolean)
const AGE = Number(new URLSearchParams(location.search).get('age') ?? 30)
const baseProfile: UserProfile = {
  id: PROFILE_ID,
  enjoyed_training: ENJOY,
  age: AGE, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  // 'build_muscle' sat here until 17 Sep 2026 and is not a FitnessGoal at
  // all — the four are fat_loss, hypertrophy, functional, conditioning. It
  // never showed because nothing on this screen rendered the goal; the
  // moment a Goal row existed it would have drawn an empty box. A fixture
  // value outside its own union is invisible until something reads it.
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  equipment_access: FULL_GYM ? 'full_gym' : KIT ? 'minimalist' : 'home_gym',
  // ?ease=1 also has a LASTING injury on file, so the Injuries row carries both: the case a long row has to survive.
  injuries: EASE ? ['lower_back'] : [], training_style: (STYLE ?? 'bodybuilding') as UserProfile['training_style'],
  training_experience: 'intermediate', session_duration_preference: '60-90',
  workout_split_preference: 'upper_lower',
  training_days: DAYS.map((day, i) => ({ day, available: availableIdx.has(i) })),
  weekly_schedule: {}, dietary_preferences: KETO ? ['keto'] : [], concurrent_activities: [],
  exercise_exclusions: [] as unknown as never, macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
  // ANSWERED, so the row renders with a value and the driver's change is a
  // CORRECTION rather than a first answer — same reasoning as the ceilings
  // below. 'train' is the answer that produced this (lifting) plan, so
  // switching to 'move_more' is the interesting direction: it is the one that
  // means the plan on screen is the wrong KIND of plan.
  start_preference: 'train',
  ...(RUNNER ? { running_goal: '5k' } : {}),
  ...(WALKER ? { start_preference: 'move_more' as const, training_experience: 'beginner' as const, activity_level: 'sedentary' as const, fitness_goal: 'fat_loss' as const, enjoyed_activities: [] } : {}),
  // SKIPPED THE CALIBRATION WEEK, with the three lifts answered — the case
  // where correcting one genuinely changes the plan, and so the case worth
  // driving. Her ruling's other half (a calibrated plan is told the correction
  // changes nothing) is held by test:setup-answers §9 off the source.
  skip_calibration_week: true,
  known_squat_kg: 100,
  known_bench_kg: 60,
  known_deadlift_kg: 120,
  // A STATED CEILING ALREADY SET, so the rows render with a value in them and
  // the driver's edit is a CORRECTION rather than a first answer — which is
  // the case this feature exists for.
  max_dumbbell_kg: 30,
  max_single_implement_kg: 32,
  max_improvised_kg: 20,
  created_at: new Date(anchorNowMs() - 9 * 86400000).toISOString(),
} as UserProfile

setRandomSource(seededRngFromKey('profile-harness'))
const MESO = generateMesocycle(baseProfile)
resetRandomSource()

const db: Db = {
  fitness_profiles: [{ ...baseProfile, ...(REMINDERS_LIVE ? { notification_switches: {} } : {}) }],
  daily_metrics: [], water_logs: [], exercise_set_logs: [], workout_sessions: [],
  cardio_logs: [], daily_steps: [], meal_events: [], user_facts: [], user_goals: [],
  favorite_meals: LIKES ? [
    { id: 'fav-1', profile_id: PROFILE_ID, name: 'Salmon traybake', meal_slot: 'dinner', calories: 700, protein: 45, carbs: 60, fat: 25, times_used: 1 },
    { id: 'fav-2', profile_id: PROFILE_ID, name: 'Overnight oats', meal_slot: 'breakfast', calories: 450, protein: 25, carbs: 60, fat: 12, times_used: 1 },
    ...(KEPT_CLASH ? [{ id: 'fav-3', profile_id: PROFILE_ID, name: 'Chicken and mushroom risotto', meal_slot: 'dinner', calories: 760, protein: 40, carbs: 95, fat: 24, times_used: 1 }] : []),
  ] : [],
  meal_plan_slots: KEPT_CLASH ? [
    { id: 'slot-1', profile_id: PROFILE_ID, slot: 'dinner', pool_index: 0, name: 'Chicken and mushroom risotto',
      ingredients: [{ name: 'chicken breast', quantity: 115, unit: 'g' }, { name: 'cooked basmati rice', quantity: 420, unit: 'g' }, { name: 'mushrooms', quantity: 100, unit: 'g' }],
      macros: { kcal: 760, protein: 40, carbs: 95, fat: 24 }, tags: ['favourite'], prep: '' },
    { id: 'slot-2', profile_id: PROFILE_ID, slot: 'breakfast', pool_index: 0, name: 'Overnight oats',
      ingredients: [{ name: 'oats', quantity: 80, unit: 'g' }, { name: 'semi-skimmed milk', quantity: 250, unit: 'ml' }],
      macros: { kcal: 450, protein: 25, carbs: 60, fat: 12 }, tags: ['favourite'], prep: '' },
  ] : [],
} as unknown as Db
if (MYMEALS) {
  const targets = computeTargets(baseProfile)
  const budgets = computeSlotBudgets(targets, baseProfile.meals_per_day, baseProfile.include_snacks) as Partial<Record<MealSlotName, MacroTargets>>
  for (const [slot, budget] of Object.entries(budgets) as [MealSlotName, MacroTargets][]) {
    let i = 0
    for (const dish of MEAL_LIBRARY) {
      if (dish.slot !== slot || i >= 100) continue
      const o = verifyProposal(fitDishToBudget(dish, budget).dish, slot, budget, baseProfile.dietary_preferences ?? [], [], ['mushroom'])
      if (!o) continue
      ;(db.meal_plan_slots as unknown as Record<string, unknown>[]).push({
        id: `mm-${slot}-${i}`, profile_id: PROFILE_ID, slot, pool_index: i, name: o.name, ingredients: o.ingredients,
        macros: { kcal: o.macros.calories, protein: o.macros.protein, carbs: o.macros.carbs, fat: o.macros.fat }, tags: o.tags ?? [], prep: '',
        created_at: new Date(anchorNowMs() - 86400000).toISOString(),
      })
      i++
    }
  }
  ;(db.user_facts as unknown as Record<string, unknown>[]).push({
    id: 'fact-avoid-mm', profile_id: PROFILE_ID, kind: 'food_preference', status: 'active', source: 'manual',
    raw_phrase: 'mushrooms', display_text: "won't eat/do mushrooms", polarity: 'dislike', hardness: 'hard',
    resolved_refs: ['mushroom'], retired_at: null, created_at: new Date(anchorNowMs() - 86400000).toISOString(),
  })
}
if (LIKES) {
  ;(db.user_facts as unknown as Record<string, unknown>[]).push({
    id: 'fact-like-1', profile_id: PROFILE_ID, kind: 'food_preference', status: 'active', source: 'chat',
    raw_phrase: 'I love a good curry', display_text: 'likes curry', polarity: 'like', hardness: 'soft',
    resolved_refs: ['curry'], retired_at: null, created_at: new Date(anchorNowMs() - 86400000).toISOString(),
  }, {
    // A food she avoids, so the driver can try to like it and be refused.
    id: 'fact-avoid-1', profile_id: PROFILE_ID, kind: 'food_preference', status: 'active', source: 'manual',
    raw_phrase: 'mushrooms', display_text: "won't eat/do mushrooms", polarity: 'dislike', hardness: 'hard',
    resolved_refs: ['mushroom'], retired_at: null, created_at: new Date(anchorNowMs() - 86400000).toISOString(),
  })
}
// ?remembers=1 — TWO STORED NOTES FOR THE "REMEMBERS" LIST, written the way rows saved before 19 Nov 2026 are: an
// exercise he banned from the screen (the old one label for foods and exercises, source "manual", hardness "hard")
// and a timing rule told to the coach. INPUT ONLY: what the screen makes of them is the app's.
if (new URLSearchParams(location.search).get('remembers') === '1') {
  ;(db.user_facts as unknown as Record<string, unknown>[]).push({
    id: 'fact-ban-1', profile_id: PROFILE_ID, kind: 'exercise_preference', status: 'active', source: 'manual',
    raw_phrase: 'Barbell Squats', display_text: "won't eat/do Barbell Squats", polarity: 'dislike', hardness: 'hard',
    resolved_refs: ['Barbell Squats'], retired_at: null, created_at: '2026-09-16T10:00:00.000Z',
  }, {
    id: 'fact-timing-1', profile_id: PROFILE_ID, kind: 'timing_rule', status: 'active', source: 'chat',
    raw_phrase: 'no caffeine before training', display_text: 'no caffeine before training', polarity: null, hardness: 'soft',
    timing_relation: 'before', timing_anchor: 'training', timing_slot: null,
    resolved_refs: [], retired_at: null, created_at: '2026-09-20T10:00:00.000Z',
  })
}
// The Account row (20 Nov 2026): ?account=none|saved|confirming|unknown, ?confirm=1 for a project that asks for
// the address to be confirmed. Default (no param) is no signed-in user, the page as it always was.
const ACCOUNT = new URLSearchParams(location.search).get('account')
const ACCOUNT_USER = ACCOUNT === 'saved' ? { id: 'u1', email: 'sam@example.com' }
  : ACCOUNT === 'confirming' ? { id: 'u1', email: null, new_email: 'sam@example.com' }
  : ACCOUNT === 'none' ? { id: 'u1', email: null }
  : null
setSupabaseClient(makeFakeSupabase(db, {
  ...(ACCOUNT_USER ? { session: { user: ACCOUNT_USER } } : {}),
  confirmEmail: new URLSearchParams(location.search).get('confirm') === '1',
}) as never)
// Read back by reminders.mjs: what the screen WROTE, not what it shows.
;(window as unknown as { __fakeDb: Db }).__fakeDb = db

function Harness() {
  // ITS OWN STATE, because fake-supabase's update() mutates the row in `db`
  // and never the object handed to components. Without this the rows would
  // show the old number after every save and the driver would be reading a
  // stale screen. real.tsx makes the same move for its mesocycle.
  const [profile, setProfile] = useState<UserProfile>(baseProfile)
  const [mesocycle, setMesocycle] = useState<MesocycleWeek[]>(MESO)
  ;(window as unknown as { __meso: MesocycleWeek[] }).__meso = mesocycle
  const [receipt, setReceipt] = useState<string | null>(null)
  // App holds this in a dialog; here it is a plain element, for the same
  // reason the receipt is: this page reproduces App's plumbing so the SCREEN
  // can be driven, and test:rebuild-offer §4 holds App's own half by source
  // (nothing rebuilds without a confirm, raised from exactly one place).
  const [invalidation, setInvalidation] = useState<{ title: string; detail: string } | null>(null)
  const [open, setOpen] = useState(true)
  // THE KIT LIST (?kit=1). App's two lines, reproduced: the remembered facts
  // as read from the database, and the profile derived from them with the
  // app's own functions. Everything the ticks do goes through the app's
  // controller builder.
  const readFacts = () => (db.user_facts as unknown as UserFactRow[]).filter(f => f.status === 'active')
  const [facts, setFacts] = useState<UserFactRow[]>(readFacts)
  const shown = KIT ? profileWithKit(profile, compileKitStatements(facts)) : profile
  const kitOnFile = kitFactsIn(facts).map(k => ({ id: k.fact.id, statement: k.statement }))
  const kit = KIT ? makeKitController({
    profile: shown, mesocycle, planCreatedAt: shown.created_at, exclusions: [], onFile: kitOnFile,
    onSaved: result => { setMesocycle(result.mesocycle); setFacts(readFacts()) },
  }) : null

  // HIS OWN MEALS (?mymeals=1). App's lines, reproduced: the meals as read from the table through the app's own
  // read and its own restriction marking, and the targets from the app's own calculation. The section builds its
  // controller from this, as it does in the app.
  const [storedPools, setStoredPools] = useState<Partial<Record<MealSlotName, PoolOption[]>>>({})
  const reloadPools = async () => setStoredPools(await getPools(PROFILE_ID))
  useEffect(() => { if (MYMEALS) void reloadPools() }, [])
  const servablePools = useServablePools(storedPools, profile.dietary_preferences, facts)
  const myMeals: MyMealsSource | null = MYMEALS ? {
    context: {
      profileId: PROFILE_ID, targets: computeTargets(profile),
      mealsPerDay: profile.meals_per_day, includeSnacks: profile.include_snacks,
      dietaryPreferences: profile.dietary_preferences ?? [], dislikedFoods: compileFoodDislikes(facts),
      todayDate: ANCHOR_ISO, pools: servablePools,
    },
    reload: reloadPools,
  } : null

  // App's handler, reproduced — see the header. The two functions it calls are
  // the real ones.
  const onCeilingsCorrected = (patch: Partial<UserProfile>) => {
    const corrected = { ...profile, ...patch } as UserProfile
    const { mesocycle: repriced, changes } = repriceForCorrectedProfile(
      mesocycle, profile, corrected, repriceableWeekNumbers(mesocycle, 1),
    )
    if (changes.length === 0) return
    setMesocycle(repriced)
    setReceipt(describeReprice(changes))
  }

  return (
    <AppearanceProvider>
      <div className="min-h-[100dvh] bg-background text-foreground">
        {/* Reopening is how the driver checks a saved value survives the
            dialog closing — Profile has no other route in this page. */}
        <button type="button" data-testid="open-profile" className="m-4 h-11 px-4" onClick={() => setOpen(true)}>
          Open Profile
        </button>
        {receipt && (
          <p className="m-4 text-sm" data-testid="reprice-receipt">{receipt}</p>
        )}
        {invalidation && (
          <div className="m-4 text-sm" data-testid="plan-invalidation">
            <p data-testid="plan-invalidation-title">{invalidation.title}</p>
            <p data-testid="plan-invalidation-detail">{invalidation.detail}</p>
          </div>
        )}
        {/* THE PLAN'S OWN WEIGHTS, so the driver can check the receipt against
            what the plan actually holds rather than against itself. */}
        <div hidden data-testid="plan-weights">{JSON.stringify(
          mesocycle.flatMap(w => w.days.flatMap(d => d.exercises
            .filter(e => e.suggested_load_kg != null)
            .map(e => ({ w: w.week_number, d: d.day, n: e.name, kg: e.suggested_load_kg })))),
        )}</div>
        {/* THE PLAN'S EXERCISE NAMES (?kit=1), so the driver checks a saved
            kit change against what the plan now holds, not against the
            sentence that announced it. */}
        {KIT && (() => {
          // Read off the app's own catalogue and the warm-up's own drill name:
          // the measurement, not the answer. Split at TODAY (the plan's own
          // date window), because days already behind her are never rewritten.
          const fromToday = new Set(planDaysInWindow(mesocycle, { planCreatedAt: shown.created_at, today: ANCHOR_ISO, moves: [] }).map(r => `${r.weekNumber}|${r.dayName}`))
          const bandsOn = (d: MesocycleWeek['days'][number]) => [
            ...d.exercises.filter(e => { const x = getExerciseEntry(e.name); return !!x && !x.equipment_alternatives && x.equipment.includes('resistance band') }).map(e => e.name),
            ...(d.warmup?.mobility ?? []).filter(m => m.name === 'Band Pull-Aparts').map(m => m.name),
          ]
          const split = (ahead: boolean) => [...new Set(mesocycle.flatMap(w => w.days.filter(d => fromToday.has(`${w.week_number}|${d.day}`) === ahead).flatMap(bandsOn)))]
          return <div hidden data-testid="plan-needs-bands">{JSON.stringify({ fromToday: split(true), before: split(false), daysAhead: fromToday.size })}</div>
        })()}
        <ProfileScreen
          exercisePlan={mesocycle[0].days}
          // App's ban, through the app's own function (screen-ban.ts); __meso lets a driver read what the plan holds.
          planBan={{
            mesocycle,
            loadGuard: name => loadPlanEditContext(shown, mesocycle, shown.created_at).then(c => c.banGuard(name)),
            ban: name => banOnScreen({ profile: shown, mesocycle, exerciseName: name, exclusions: [], planCreatedAt: shown.created_at, show: m => { setMesocycle(m); (window as unknown as { __meso: MesocycleWeek[] }).__meso = m }, reloadMemory: async () => { setFacts(readFacts()) } }),
          }}
          open={open}
          onOpenChange={setOpen}
          profile={shown}
          latestWeightKg={80}
          onProfileChanged={patch => setProfile(prev => ({ ...prev, ...patch }))}
          onCeilingsCorrected={onCeilingsCorrected}
          kit={kit}
          myMeals={myMeals}
          onEquipmentChoiceChanged={KIT ? async () => { await clearKitStatements(kitOnFile); setFacts(readFacts()) } : undefined}
          onPlanInvalidated={inv => { (window as unknown as { __invalidations?: number }).__invalidations = ((window as unknown as { __invalidations?: number }).__invalidations ?? 0) + 1; setInvalidation(inv) }}
          onMemoryChanged={() => {}}
          revealSpeed="normal"
          onRevealSpeedChange={() => {}}
          onNewPlan={() => {}}
          backLabel="Home"
          calorieTarget={2350}
          activeAdaptations={EASE_ROWS as never}
        />
      </div>
    </AppearanceProvider>
  )
}

// ?newpassword=1 (23 Nov 2026): the REAL page a reset link opens, on the fake sign-in. App's half (that it shows this
// instead of starting, off the address it opened at) is held by test:account-auth, by source.
const NEW_PASSWORD = new URLSearchParams(location.search).get('newpassword') === '1'
createRoot(document.getElementById('root')!).render(<StrictMode>{NEW_PASSWORD ? <SetNewPasswordScreen onCancel={() => {}} /> : <Harness />}</StrictMode>)
