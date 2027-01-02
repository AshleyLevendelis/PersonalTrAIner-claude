// ---------------------------------------------------------------------------
// The merged "what this app knows about me" surface — Profile (identity,
// metrics, training setup, injuries, dietary/cooking settings) plus
// everything that used to live on the separate Memory screen (goals, food/
// exercise preferences, timing rules, hard constraints, tone & context),
// each still showing provenance and delete exactly as Memory did. The
// goals/facts/context sections below are relocated verbatim from
// MemoryScreen.tsx — same components, same store calls, same edit/delete
// semantics (edit touches display_text only; delete is a real DB delete,
// not retire — see that file's original doc comment for why).
// ---------------------------------------------------------------------------

import { SymptomsSection, TrainingNowSection } from '@/components/profile/HealthScreenSection'
import { gpHoldState, SYMPTOMS_NOT_READ, symptomsInWords, currentTrainingInWords, waitsForGp, withHealthAnswers } from '@/lib/gp-hold'
import { healthSaveSay, saveHealthScreen, keepHealthScreen, type HealthScreenPatch } from '@/lib/gp-hold-store'
import { PlanUpdateLine } from '@/components/exercise/PlanUpdateLine'
import type { PlanUpdateController } from '@/lib/plan-version'
import { WATER_UNITS, WATER_UNIT_LABEL, quickWaterChips } from '@/lib/water-units'
import { useWaterUnit } from '@/lib/water-unit-store'
import { TOUR_OPENS, useTourStage } from '@/lib/tour-stage'
import { allergiesOf, allergyLine } from '@/lib/allergies'
import { PAUSE_WORDS, planPausedSince, pausedForDueDateOf } from '@/lib/plan-pause'
import { otherInjuryOutcome, PELVIC_PREGNANCY_LINE } from '@/lib/other-injury'
import { likeClash, likeRefusal as likeRefusalWords } from '@/lib/named-food-clash'
import { HURT_KINDS, RED_FLAG_ADVICE, type HurtKind } from '@/lib/edit-reason'
import { mentionsSymptom } from '@/lib/red-flag'
import { HEALTH_CONDITION_OPTIONS, healthConditionsOf, hasHealthCondition, healthConditionLine, mealRestrictionsOf, isPregnant, pregnancyWeeksOn, DUE_DATE_ASK, zonesBarred } from '@/lib/health-conditions'
import { ENJOYED_ACTIVITY_OPTIONS } from '@/lib/pathway'
import { RUNNING_GOAL_OPTIONS, isRunningGoal, raceDateWords } from '@/lib/running'
import { MEAL_VARIETY_OPTIONS } from '@/lib/freestyle'
import { isMissingColumnError } from '@/lib/missing-column'
import { loadSwitches, remindersSummary } from '@/lib/coach-reach-out'
import { readFoodList, unreadFoodLine, type FoodListSide } from '@/lib/food-list'
import { containsPhrase } from '@/lib/meal-ingredients'
import { isStartingOut } from '@/lib/starting-out'
import { useEffect, useMemo, useRef, useState, Suspense } from 'react'
import { useBackCloses } from '@/lib/back-closes'
import { lazyWithReload } from '@/lib/chunk-reload'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { BodyStage } from '@/components/BodyStage'
import { bodyFor } from '@/hooks/useBodyShapes'
import { Badge } from '@/components/ui/badge'
import { factText, factSourceLine, wontText, timingRuleEffect, APPLIES_AT_NEXT_REBUILD } from '@/lib/fact-display'
import { Input } from '@/components/ui/input'
import { ageOn, birthDateBounds, todayLocal } from '@/lib/body-units'
import { MINIMUM_AGE } from '@/lib/minimum-age'
import { Separator } from '@/components/ui/separator'
import { InsightBanner } from '@/components/ui/insight-banner'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Pencil, Trash2, Check, X, Plus, ChevronRight, Heart } from 'lucide-react'
import { watchFavouriteNames, unmarkFavourite } from '@/lib/favourite-meals'
import {
  getAllFacts, getAllGoals, getAllContextFacts, createFact, createContextFact,
  deleteFactPermanently, deleteGoalPermanently, deleteContextFactPermanently,
  type UserFactRow, type UserGoalRow, type UserContextFactRow,
} from '@/lib/memory-store'
import { resolveFoodTarget, compileFoodDislikes } from '@/lib/fact-compiler'
import { markRestrictionBreakers, favouritesStillAllowed } from '@/lib/meal-restriction-check'
import { getPools, type MealSlotName } from '@/lib/meal-store'
import type { PoolOption } from '@/lib/meal-generation'
import { skipsBreakfast } from '@/lib/meal-generation'
import { checkFactConflict } from '@/lib/memory-reconcile'
import { supabase } from '@/lib/supabase'
import { computeGoalProgress } from '@/lib/goal-progress'
import { GoalWeightSetter } from '@/components/GoalWeightSetter'
import { derivedStepsTargetFor, STEP_TARGET_MIN, STEP_TARGET_MAX } from '@/lib/steps-target'
import { TesterSection } from '@/components/profile/TesterSection'
import { updateProfileField, saveMealsElsewhere } from '@/lib/profile-store'
import { useAppearance } from '@/hooks/useAppearance'
import { AppearanceSection } from '@/components/AppearanceSection'
import { THEME_PREVIEWS } from '@/lib/appearance-palette'
import type { ThemeName, AccentOverride } from '@/lib/appearance-store'
import type { RevealSpeed } from '@/lib/reveal-speed-store'
import {
  EXPERIENCE_OPTIONS, EQUIPMENT_OPTIONS, styleOptionsFor, RECOVERY_OPTIONS, START_PREFERENCE_OPTIONS,
  CONDITIONING_PREF_OPTIONS, ACTIVITY_OPTIONS, DIETARY_OPTIONS, FAVORITE_CUISINE_OPTIONS,
  INJURY_OPTIONS, COOKING_TIME_OPTIONS, MEALS_PER_DAY_OPTIONS, DURATION_OPTIONS, BREAKFAST_STYLE_OPTIONS,
  DAYS_FULL, partitionInjuries, GOAL_OPTIONS,
} from '@/lib/onboarding-slots'
import { detectPlanInvalidation, type PlanInvalidation } from '@/lib/plan-invalidation'
import type { PlanAdaptationRow } from '@/lib/plan-adaptations-store'
import { ActiveAdaptationLines } from '@/components/exercise/ActiveAdaptationLines'
import { activeChangeLines } from '@/lib/effective-constraints'
import { getAppNow, getLocalDateString } from '@/lib/dev-clock'
import { getShopDay, setShopDay, defaultShopDay, DAY_NAMES, type DayName } from '@/lib/shop-day-store'
import type { BanOutcome } from '@/lib/screen-ban'
import type { DayGuard } from '@/lib/plan-guard'
import type { MesocycleWeek, UserProfile, TrainingDay, TrainingExperience, EquipmentAccess, TrainingStyle, WorkoutDay, StartPreference, FitnessGoal } from '@/lib/types'
import { describeActivity, activityFromForm, withActivity, type SportEffort, type TimeOfDay } from '@/lib/concurrent-activity'
import { resolveExerciseName } from '@/lib/set-parse'
import { resolveExerciseDislike } from '@/lib/fact-compiler'
import { buildDataExport, downloadExport, summariseExport, deleteMyAccount, ACCOUNT_DELETE_NOT_READY } from '@/lib/user-data'
import { dietTargetCaveat, WORKING_WEIGHT_LIFTS, workingWeightProfileNote, WORKOUT_TYPE_WORDS } from '@/lib/coach-voice'
import { WORKOUT_TYPES, enjoyedTrainingOf, type WorkoutType } from '@/lib/enjoyed-training'
import { personJumpsHeldLine as personJumpsHeld } from '@/lib/jump-gates'
import { KitTicks } from '@/components/KitTicks'
import type { KitController } from '@/lib/kit-change'
import type { MyMealsSource } from '@/lib/my-meals'
import { MyMealsSection } from '@/components/MyMealsSection'
import { MealsElsewhereSection } from '@/components/MealsElsewhereSection'
import { checkWeighIn, profileWeightQuestionText, weighInYesLabel, WEIGH_IN_NO_LABEL, type WeighInCheck } from '@/lib/weigh-in-check'

// LOADED WHEN PROFILE OPENS, not with the app: the reminders screen and its
// push plumbing are needed by nobody on first paint (test:bundle holds the
// main chunk to a budget, and this was the kilobyte that crossed it).
const BanExerciseSheet = lazyWithReload(() => import('@/components/exercise/BanExerciseSheet').then(m => ({ default: m.BanExerciseSheet })))
import { AccountSection } from '@/components/AccountSection'
import { isHealthStepsConnected, phonePlatform } from '@/lib/steps-store'
import { accountRowValue, readAccountStatus, type AccountStatus } from '@/lib/auth'
import { cardioDaysPickerOptions, recommendCardioDays } from '@/lib/cardio-days-advice'
import { heartZonesOn } from '@/lib/heart-zones'
// Only the phone app draws it, so it is not in the website's first download.
const HealthStepsSection = lazyWithReload(() => import('@/components/HealthStepsSection').then(m => ({ default: m.HealthStepsSection })))
const HealthHeartSection = lazyWithReload(() => import('@/components/HealthStepsSection').then(m => ({ default: m.HealthHeartSection })))
const HealthWorkoutsSection = lazyWithReload(() => import('@/components/HealthStepsSection').then(m => ({ default: m.HealthWorkoutsSection })))
const HealthSleepSection = lazyWithReload(() => import('@/components/HealthStepsSection').then(m => ({ default: m.HealthSleepSection })))
const HeartStrapSection = lazyWithReload(() => import('@/components/HealthStepsSection').then(m => ({ default: m.HeartStrapSection })))
const HealthReportSection = lazyWithReload(() => import('@/components/HealthStepsSection').then(m => ({ default: m.HealthReportSection })))
const WatchAppSection = lazyWithReload(() => import('@/components/WatchAppSection').then(m => ({ default: m.WatchAppSection })))
const PhoneAppNeededSection = lazyWithReload(() => import('@/components/WatchAppSection').then(m => ({ default: m.PhoneAppNeededSection })))
const RemindersSection = lazyWithReload(() => import('@/components/RemindersSection').then(m => ({ default: m.RemindersSection })))

const GENDER_OPTIONS = [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }]

// THEME/ACCENT tables moved to src/lib/appearance-palette.ts — the settings
// sheet is no longer the only reader (the live preview needs them too), and
// they now carry the light-canvas flag and the dark accent step.
// The canonical day ordering now comes from the shared slot module rather
// than a second hand-typed copy that could drift.
const DAY_ORDER = DAYS_FULL

/**
 * "Work it out for me" is a real option, not a null wearing a label: it is the
 * derived default (the day before the week's first training day), and it moves
 * with the plan. Naming the day it currently resolves to means the row says
 * what will actually happen rather than only what the setting is.
 */
const SHOP_DAY_OPTIONS = (plan: WorkoutDay[] | undefined) => [
  { value: 'auto', label: 'Work it out for me', description: `Currently ${defaultShopDay(plan)} — the day before your week starts` },
  ...DAY_NAMES.map(d => ({ value: d, label: d, description: `Shop on ${d}` })),
]

/** Her stored choice, or 'auto' when she has not made one. */
function readShopDayChoice(): string {
  // getShopDay falls back to the derived day, which is indistinguishable from
  // a choice — so the picker asks whether a choice EXISTS by comparing the two
  // against a plan-less derivation. Cheap, and it keeps the store's own
  // "unset" meaning in one place rather than exporting a second reader.
  const stored = getShopDay(undefined)
  return stored === defaultShopDay(undefined) ? 'auto' : stored
}

interface ProfileScreenProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  profile: UserProfile
  /** For the shopping-day picker's automatic option — the day before the week's first training day. */
  exercisePlan?: WorkoutDay[]
  latestWeightKg?: number | null
  /** Fired after any profile-field edit — App.tsx merges the patch into its own profile state, no refetch needed. */
  onProfileChanged: (patch: Partial<UserProfile>) => void
  /**
   * Fired when the edit just made leaves the existing plan wrong — an injury
   * added, or equipment changed (audit §2.1).
   *
   * This screen does NOT rebuild anything itself: App owns the mesocycle, and
   * a rebuild rewrites the weeks ahead. It reports, App asks, and only an
   * explicit confirm changes a plan.
   */
  onPlanInvalidated?: (invalidation: PlanInvalidation) => void
  /**
   * AN EXERCISE TO AVOID THAT IS IN THE PLAN GOES THROUGH THE BAN (QA round 2, 8 Nov 2026). Adding one here wrote the
   * preference and left every session holding it untouched, while the ⋮ menu's ban and the coach's both take it out:
   * one wish, two outcomes depending on the door. With this, an add that names an exercise the plan holds opens the
   * ⋮ menu's own "Stop giving you X?" sheet and runs the same ban; one the plan does not hold is saved as before.
   */
  planBan?: { mesocycle: MesocycleWeek[]; loadGuard: (exerciseName: string) => Promise<DayGuard>; ban: (exerciseName: string) => Promise<BanOutcome | void> }
  /**
   * "UPDATE MY PLAN" (his "yes add the update my plan button", 11 Dec 2026): Training's row, always there; a tap runs the
   * same trial and card as the Exercise line and the coach (one controller, App's). Absent: no plan to update.
   */
  planUpdate?: PlanUpdateController | null
  /** Walks he was given while waiting for a GP are still ahead (gp-walks.ts): Health check goes on offering the training plan. */
  gpWalksAhead?: boolean
  /** Temporary changes to the plan running now — listed under Injuries with "End now" (M25). */
  activeAdaptations?: PlanAdaptationRow[]
  endingAdaptationId?: string | null
  onEndAdaptation?: (id: string) => Promise<string | null>
  /**
   * Fired after a corrected implement ceiling is SAVED — the three numbers
   * that cap every prescribed weight.
   *
   * Separate from `onPlanInvalidated` on purpose, and the separation is the
   * point: those fields invalidate the PLAN (which exercises it holds) and end
   * in a confirm dialog. A ceiling invalidates only the WEIGHTS, and Ashley's
   * ruling of 13 Sep 2026 was to apply it rather than ask — the same shape
   * ceiling-reconcile already runs on. Reporting it the same way would put a
   * "Rebuild my plan" dialog in front of a change that must not rebuild
   * anything.
   */
  onCeilingsCorrected?: (corrected: Partial<UserProfile>) => void
  /** Fired after any memory (goal/fact/context) edit/delete — same contract MemoryScreen had. */
  onMemoryChanged: () => void | Promise<void>
  /** Chat receipt deep-links land here, scrolled to the relevant memory section. 'dietary' — surfacing round — is where the meal-plan "unrecognised restriction" banner's "Open Profile" button lands. */
  initialSection?: 'goals' | 'facts' | 'context' | 'dietary' | 'myMeals' | 'health' | 'testing'
  /** What the top bar's "‹" goes back to — the tab Profile was opened from (2d). */
  backLabel?: string
  /** Today's calorie target, for the stat strip — App's own macros, never worked out again here. */
  calorieTarget?: number | null
  /** Chat typewriter reveal-speed preference — see reveal-speed-store.ts. */
  revealSpeed: RevealSpeed
  onRevealSpeedChange: (speed: RevealSpeed) => void
  /** Opens App.tsx's existing New Plan confirm dialog — the footer's only job. */
  onNewPlan: () => void
  /** App > Replay the tour (4 Dec 2026): Profile's App group offers it beside the gear's. */
  onReplayTour?: () => void
  /** Pause or resume the plan (his ruling 14 Nov 2026, "Add a pause"); null when done, else the sentence to show. */
  onPlanPause?: (pause: boolean) => Promise<string | null>
  /**
   * The kit list's one controller (kit-change.ts) — the same object the
   * coach's card is handed. Absent before there is a profile to save to.
   */
  kit?: KitController | null
  /**
   * His own meals (my-meals.ts): what the list and the add form on "Foods and meals I like" are planned against, the
   * same targets, diet and avoids App is using. Absent before there are targets to size a meal to.
   */
  myMeals?: MyMealsSource | null
  /**
   * A new equipment choice starts the kit list again. Awaited BEFORE the
   * rebuild is offered, so a yes rebuilds around the new choice and not the
   * old choice's list.
   */
  onEquipmentChoiceChanged?: () => Promise<void>
}

// ---- Shared small field-row components (scoped to this screen) -----------

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div
      className="flex items-center justify-between gap-2 border-t border-[color:var(--hairline)] py-2 first:border-t-0 first:pt-0 last:pb-0"
    >
      <span className="shrink-0 text-[0.875rem] text-muted-foreground">{label}</span>
      {children}
    </div>
  )
}

/**
 * ADD A MEMORY BY HAND (tidy-up item 10, his ruling 4 Dec 2026, "Build as recommended"): only the coach could add one.
 * Saved in his words as a note (the same kind the coach keeps: it shapes how the coach talks, never the plan), listed
 * below with Edit and Delete. Something that belongs in a row the plan and meals follow (an allergy, a food to avoid)
 * is pointed there, never refused: the note is still his to keep.
 */
export const MEMORY_ADD_PLACEHOLDER = 'Something your trainer should know'
export function memoryRowHint(text: string): string | null {
  if (/\b(allerg\w*|anaphyla\w*|epipen|coeliac|celiac)\b/i.test(text)) return 'An allergy also goes on Profile, Food, Allergies, so your meals follow it.'
  if (/\b(intoleran\w*|don'?t eat|do not eat|never eat|can'?t eat)\b/i.test(text)) return 'A food you never eat also goes on Profile, Food, Foods to avoid, so your meals follow it.'
  if (MEMORY_PAIN.test(text)) return 'An injury also goes on Profile, Injuries & health, so your plan works around it.'
  return null
}
/**
 * A NOTE ABOUT PAIN IS TRIAGED FIRST (the lead's review, 5 Dec 2026; his 15 Sep ruling, "pain is triaged before it is
 * acted on, everywhere it is reported"): the app's three answers (HURT_KINDS). Sharp, one-sided or getting worse gets
 * RED_FLAG_ADVICE and NOTHING is saved; the other two save the note with where each goes next.
 */
// THE APP'S OWN WORDS FOR IT (the lead's second review): a symptom (red-flag.ts, mentionsSymptom: chest tightness, dizzy,
// numb, short of breath, a swollen calf, bleeding...) goes to RED_FLAG_ADVICE at once, as the chat does; other pain
// words get the three-way question.
const MEMORY_PAIN = /\b(injur\w*|hurts?|hurting|pain\w*|sore|ache\w*|aching|tweak\w*|strain\w*|sprain\w*|niggle\w*|twinge\w*|throbb\w*|burning|stiff\w*|torn|tear|pulled)\b/i
export const MEMORY_NIGGLE_LINE = 'For a few easier days on that area, tell the chat which part it is.'
function AddMemoryBox({ profileId, onSaved }: { profileId: string; onSaved: () => Promise<void> }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [askingHurt, setAskingHurt] = useState(false)
  const save = async (hurt: HurtKind | null = null) => {
    const t = text.trim()
    if (!t || busy) return
    if (!hurt && mentionsSymptom(t)) { setAskingHurt(false); setNote({ ok: true, text: RED_FLAG_ADVICE }); return }
    if (!hurt && MEMORY_PAIN.test(t)) { setAskingHurt(true); setNote(null); return }
    setAskingHurt(false)
    if (hurt === 'red_flag') { setNote({ ok: true, text: RED_FLAG_ADVICE }); return }
    setBusy(true)
    let saved = false
    try {
      await createContextFact({ profileId, source: 'manual', rawPhrase: t, displayText: t })
      saved = true
      setText('')
      const hint = hurt === 'niggle' ? MEMORY_NIGGLE_LINE : memoryRowHint(t)
      setNote({ ok: true, text: hint ? `Saved. ${hint}` : 'Saved. Your Personal TrAIner reads it before every reply.' })
      // THE SAVE AND THE LIST ARE TWO THINGS (the lead's review): a list that fails to refresh never reads as a failed
      // save, and the box is already empty, so a retry cannot save it twice.
      await onSaved().catch(err => {
        console.error('[profile] the memory list did not refresh', err)
        setNote({ ok: true, text: "Saved. The list didn't refresh, so it shows next time you open this." })
      })
    } catch (err) {
      console.error('[profile] adding a memory failed', err)
      if (!saved) setNote({ ok: false, text: "That didn't save. Check your connection and try again." })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-1.5" data-testid="memory-add">
      <div className="flex gap-2">
        <Input value={text} onChange={e => { setText(e.target.value); setNote(null); setAskingHurt(false) }} onKeyDown={e => { if (e.key === 'Enter') void save() }}
          placeholder={MEMORY_ADD_PLACEHOLDER} aria-label={MEMORY_ADD_PLACEHOLDER} maxLength={300} className="h-11 min-w-0 flex-1 text-sm" data-testid="memory-add-input" />
        <Button size="icon" className="size-11 shrink-0" disabled={!text.trim() || busy} onClick={() => void save()} aria-label="Remember this" data-testid="memory-add-save">
          <Plus className="size-4" />
        </Button>
      </div>
      {askingHurt && (
        <div role="group" aria-label="What kind of pain is it?" className="space-y-1.5" data-testid="memory-hurt">
          <p className="text-xs text-muted-foreground">What kind is it?</p>
          {HURT_KINDS.map(h => (
            <Button key={h.kind} variant="outline" className="h-11 w-full justify-start text-[0.8125rem]" disabled={busy} data-hurt-kind={h.kind} onClick={() => void save(h.kind)}>{h.label}</Button>
          ))}
        </div>
      )}
      {note && <p role="status" className={`text-xs ${note.ok ? 'text-muted-foreground' : 'text-destructive'}`} data-testid="memory-add-note">{note.text}</p>}
    </div>
  )
}

/** What Start a new plan does, said beside it (4 Dec 2026). True to App's confirm: nothing is deleted. */
export const NEW_PLAN_LINE = "Answers setup again and builds a fresh plan. Your current plan and history stay saved but can't be opened from here."

/**
 * ONE OF FOUR — design handoff 2d (10 Oct 2026). Profile was four collapsible
 * groups with every editor inside; it is now four titled lists of rows, each
 * row showing the current answer and opening the editors it names on a page
 * of their own (`sheetBody`). The editors are the same ones, moved, not
 * rebuilt — the handoff's own rule: "every field the current screen edits
 * must still be reachable from one of these rows".
 */
function ProfileGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    // min-w-0: a row's summary is one line that truncates, and a long one (a running ease-off, 19 Oct 2026) must not
    // widen the whole group past the phone's edge.
    <section className="min-w-0 scroll-mt-4 space-y-2" data-profile-group={label}>
      <h3 className="text-[1.1875rem] font-semibold tracking-[-.02em]">{label}</h3>
      <div className="body-panel px-[18px]">{children}</div>
    </section>
  )
}

/** `health`: the row says a health answer, so it is private wherever its sheet is. */
function SheetRow({ label, value, onOpen, health = false }: { label: string; value: string; onOpen: () => void; health?: boolean }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex min-h-[54px] w-full items-center gap-3 text-left [&:not(:first-child)]:border-t"
      style={{ borderColor: 'color-mix(in srgb, var(--foreground) 7%, transparent)' }}
      data-profile-row={label}
      data-tester-private={health ? '' : undefined}
      data-no-log={health ? '' : undefined}
    >
      {/* LARGE TEXT (2 Jan 2027): a value left less than 7rem beside its label takes the line under it, never a word cut in two. */}
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 py-1.5">
      <span className="text-[1rem]">{label}</span>
      {/* TWO LINES, NOT ONE (4 Dec 2026): "Injuries & health" is a longer label, and a running ease-off ("Easing off
          your knees until 22 Sep") must stay readable beside it, not be cut off (verify:profile-temporary 2c). */}
      <span data-row-value className="line-clamp-3 min-w-0 flex-[1_1_7rem] break-words text-right text-[0.875rem] leading-snug text-muted-foreground">{value}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-[color:var(--text-dim)]" aria-hidden />
    </button>
  )
}

// Off first paint (18 Nov 2026: the sheet's editor put first paint 1 kB over its ceiling): fetched when the sheet opens.
const HeartZonesSection = lazyWithReload(() => import('@/components/profile/HeartZonesSection').then(m => ({ default: m.HeartZonesSection })))
const AllergiesEditor = lazyWithReload(() => import('@/components/profile/AllergiesEditor').then(m => ({ default: m.AllergiesEditor })))

type ProfileSheet =
  | 'body' | 'goal' | 'injuries' | 'healthCheck' | 'trainingNow'
  | 'schedule' | 'equipment' | 'lifts' | 'style' | 'exavoid'
  | 'allergies' | 'diet' | 'likes' | 'avoid' | 'meals' | 'water'
  | 'tone' | 'remembers' | 'appearance' | 'reminders' | 'account' | 'health' | 'testing'
  | 'activity' | 'numbers' | 'pause' | 'heart' | 'watchdata' | 'watch' | 'phoneapp' | 'zones'

/** Sheets holding a health answer: left out of a tester's log altogether as well as a report's picture and issue (test:gp-hold
 *  derives which they are from what each sheet draws). */
const HEALTH_SHEETS = new Set<string>(['injuries', 'healthCheck', 'trainingNow', 'allergies'])
/** Sheets whose contents a tester's report never shows: body, health, allergies, memories, the account. */
const PRIVATE_SHEETS = new Set<string>(['body', 'goal', 'remembers', 'account', ...HEALTH_SHEETS])

const SHEET_TITLE: Record<ProfileSheet, string> = {
  body: 'Height & weight', goal: 'Goal', injuries: 'Injuries & health', healthCheck: 'Health check', trainingNow: 'Training now',
  schedule: 'Schedule', equipment: 'Equipment', lifts: 'Known lifts', style: 'Style & recovery', exavoid: 'Exercises to avoid',
  activity: 'Daily activity', numbers: 'Calories & macros', pause: 'Pause my plan', heart: 'Heart rate & strap', watchdata: 'Watch workouts & sleep', watch: 'Watch app', phoneapp: 'Phone & watch', zones: 'Heart-rate zones',
  allergies: 'Allergies', diet: 'Diet', likes: 'Foods you like', avoid: 'Foods to avoid', meals: 'Meals & shopping', water: 'Water',
  tone: 'Chat replies', remembers: 'What it remembers', appearance: 'Appearance', reminders: 'Reminders', account: 'Account', health: 'Steps', testing: 'Help test the app',
}

/** A deep link names a section; this is the sheet that holds it, so its scroll still lands. */
const SHEET_FOR_SECTION: Record<NonNullable<ProfileScreenProps['initialSection']>, ProfileSheet> = {
  goals: 'goal', facts: 'remembers', context: 'remembers', dietary: 'diet',
  // Nutrition's swap list links here: "Add a meal you already eat" (11 Nov 2026).
  myMeals: 'likes',
  // The corner heart (25 Nov 2026) opens the strap's row, in the phone's health sheet.
  health: 'heart',
  // The tester invite link (?tester=1) and the bug button's way back (tester toolkit, 25 Nov 2026).
  testing: 'testing',
}

/**
 * value may be undefined — a body metric the user hasn't given. The field
 * stays fully editable in that state (the slot stays OPEN, per the refusal
 * ruling); it just starts empty and shows a "Not set" placeholder rather
 * than pretending to hold a number.
 */
/**
 * THE AGE, SET BY A DATE OF BIRTH (Ashley, 9 Nov 2026, option 1: keep the birthday so the age goes up on its own). The
 * date picker is the control; the age it makes is said beside it and saved with it. With no date of birth yet, the
 * age recorded at setup is shown and the picker is empty, so picking one is how the age starts keeping itself current.
 */
function DateOfBirthField({ dateOfBirth, age, onSave }: { dateOfBirth?: string | null; age?: number; onSave: (dateOfBirth: string, age: number) => void }) {
  const today = todayLocal()
  // FROM 16, AS SETUP STOPS (his 26 Nov "16+" ruling, applied to Profile 4 Dec 2026): it allowed 13-15 here.
  const { min, max } = birthDateBounds(today, MINIMUM_AGE, 100)
  const [input, setInput] = useState(dateOfBirth ?? '')
  const [refused, setRefused] = useState(false)
  useEffect(() => { setInput(dateOfBirth ?? '') }, [dateOfBirth])
  const picked = input ? ageOn(input, today) : null
  const commit = (v: string) => {
    setInput(v)
    const a = v ? ageOn(v, today) : null
    const ok = a != null && a >= MINIMUM_AGE && a <= 100
    setRefused(v !== '' && !ok)
    if (ok && v !== dateOfBirth) onSave(v, a!)
  }
  return (
    <div className="flex flex-col items-end gap-1" data-testid="profile-dob">
      <Input id="profile-dob" type="date" min={min} max={max} value={input} aria-label="Date of birth"
        onChange={e => commit(e.target.value)} className="h-11 w-44 text-sm" />
      <span className="text-xs text-muted-foreground" data-testid="profile-dob-age">
        {refused ? (picked != null && picked < MINIMUM_AGE ? `This app is for ${MINIMUM_AGE} and over.` : `Pick a date that makes you between ${MINIMUM_AGE} and 100.`)
          : picked != null ? `${picked} years`
          : age != null ? `${age} years. Pick your date of birth to keep it up to date.` : 'Not set'}
      </span>
    </div>
  )
}

function EditableTextField({
  value, unit, onSave, min, max, placeholder,
}: { value?: number; unit?: string; onSave: (n: number) => void; min?: number; max?: number
     /** Shown when nothing is set — used by Daily steps to display the value the field would take from elsewhere, so an empty box reads as a default rather than a gap. */
     placeholder?: string }) {
  const [input, setInput] = useState(value == null ? '' : String(value))
  // A NUMBER OUTSIDE THE RANGE SAYS WHY IT WENT BACK (QA round 2, 8 Nov 2026): 500 kg dumbbells or age 12 snapped
  // back to the old value without a word, which reads as a field that did not take the typing.
  const [outOfRange, setOutOfRange] = useState(false)
  useEffect(() => { setInput(value == null ? '' : String(value)) }, [value])
  const commit = () => {
    const n = Number(input)
    const inRange = Number.isFinite(n) && (min == null || n >= min) && (max == null || n <= max)
    setOutOfRange(input.trim() !== '' && !inRange)
    if (inRange && n !== value) onSave(n)
    else setInput(value == null ? '' : String(value))
  }
  const range = min != null && max != null ? `between ${min} and ${max}` : min != null ? `at least ${min}` : max != null ? `at most ${max}` : ''
  return (
    <div className="flex flex-wrap items-center justify-end gap-1">
      <Input
        type="number"
        value={input}
        onChange={e => setInput(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        placeholder={placeholder}
        // 44px, NOT 28px, AND AN INPUT IS THE ONE CONTROL THAT CANNOT CHEAT
        // THIS. The app's tap-target bar is a 44px thumb reach, and 68
        // controls meet it with `hit-slop-44`, which expands the touch area
        // via ::after without changing the layout. ::after does not render on
        // a replaced element, so an input has no such escape: its reach IS
        // its height. Probed at 390x844 on the three weight-cap rows, all
        // three were 28px and two of the three lost a tap to the dead space
        // of a neighbouring row. Lifts every numeric Profile row — age,
        // height, onboarding weight, daily steps — which had the same defect
        // and had never been measured, because ProfileScreen was mounted in
        // no browser harness until 13 Sep 2026.
        className={placeholder ? 'h-11 w-44 text-sm text-right' : 'h-11 w-20 text-sm text-right'}
      />
      {unit && <span className="text-xs text-muted-foreground">{unit}</span>}
      {outOfRange && range && (
        <p role="status" data-testid="number-out-of-range" className="basis-full text-right text-[0.6875rem] text-muted-foreground">
          That has to be {range}{unit ? ` ${unit}` : ''}, so it wasn't changed.
        </p>
      )}
    </div>
  )
}

/**
 * A free-text field. Despite its name, EditableTextField above is numeric —
 * it coerces with Number() and validates against min/max — so a plain string
 * needs its own control rather than a fifth parameter on that one.
 *
 * Blank is a real answer here: the name is optional throughout (see
 * canDeclineSlot in onboarding-slots.ts), and clearing it simply means the
 * coach stops using one rather than being a validation error.
 */
function EditableStringField({
  value, placeholder, maxLength = 30, onSave,
}: { value?: string; placeholder?: string; maxLength?: number; onSave: (v: string) => void }) {
  const [input, setInput] = useState(value ?? '')
  useEffect(() => { setInput(value ?? '') }, [value])
  const commit = () => {
    const next = input.trim().slice(0, maxLength)
    if (next !== (value ?? '')) onSave(next)
    else setInput(value ?? '')
  }
  return (
    <Input
      value={input}
      placeholder={placeholder}
      maxLength={maxLength}
      onChange={e => setInput(e.target.value)}
      onBlur={commit}
      onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
      className="h-11 w-32 text-sm text-right"
    />
  )
}

/**
 * value may be undefined — see EditableTextField. Renders unselected, still choosable.
 *
 * Options carrying a `description` show it under the label IN THE OPEN LIST.
 * Roadmap item 11: changing your equipment here used to offer four bare words
 * ("Minimalist"), while onboarding showed the same four with a description
 * beside each — so the one screen where you CHANGE the answer was the one that
 * told you least about it. The trigger stays label-only (see SelectItem).
 */
function EditableSelectField<T extends string | number>({
  value, options, onSave,
}: { value?: T; options: { value: T; label: string; description?: string }[]; onSave: (v: T) => void }) {
  return (
    <Select value={value == null ? undefined : String(value)} onValueChange={v => {
      const match = options.find(o => String(o.value) === v)
      if (match) onSave(match.value)
    }}>
      <SelectTrigger className="h-11 w-auto text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map(o => (
          <SelectItem key={String(o.value)} value={String(o.value)} hint={o.description}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/**
 * THE TYPED WORD SURVIVES A FAILED SAVE.
 *
 * This renders the "Foods to avoid" list, among others, and until 5 Sep 2026
 * `add` cleared the input before the save had even been awaited — `onSave`
 * returned `void`, so a rejected write was an unhandled promise rejection and
 * nothing else. Someone typing "shellfish" on a bad connection watched the box
 * empty, saw no tag, saw no error, and had every reason to read that as the
 * app having taken it. On this particular field that reading is dangerous.
 *
 * So the input is cleared only once the save resolves, the button is held
 * while it is in flight (which also stops a double-tap writing twice), and a
 * rejection leaves the word exactly where the user typed it. The caller is
 * responsible for the message — see saveDislikedFoods and savePatch, which
 * both put one in this screen's existing error banner.
 */
function EditableTagList({
  values, onSave, placeholder, resetKey = 0, inputTestId, split, foodSide,
}: {
  values: string[]; onSave: (next: string[]) => void | Promise<void>; placeholder: string; resetKey?: number; inputTestId?: string
  /** How one typed entry becomes several (Foods to avoid: "mushrooms and pork" is two foods, test log H12). Absent: the entry is one tag. */
  split?: (typed: string) => string[]
  /**
   * A FOOD LIST, READ AS ONE (18 Nov 2026): "I don't eat pork" is the food pork, and words that cannot be read as a
   * food for this list are said under the box and left in it, never saved as a row that protects nothing.
   */
  foodSide?: FoodListSide
}) {
  const [input, setInput] = useState('')
  const [unreadNote, setUnreadNote] = useState<string | null>(null)
  // Cleared from outside when the caller finished the add another way (a picked name).
  useEffect(() => { if (resetKey > 0) setInput('') }, [resetKey])
  const [saving, setSaving] = useState(false)
  const add = async () => {
    const typed = input.trim()
    const read = foodSide ? readFoodList(typed, foodSide) : { foods: split ? split(typed) : [typed], unread: [] as string[] }
    const fresh = read.foods.filter((v, i, all) => v && !values.includes(v) && all.indexOf(v) === i)
    const note = foodSide ? unreadFoodLine(read.unread, foodSide) : null
    setUnreadNote(note)
    // What could not be read stays in the box, so nothing he typed is lost.
    if (fresh.length === 0) { setInput(read.unread.join(', ')); return }
    setSaving(true)
    try {
      await onSave([...values, ...fresh])
      setInput(read.unread.join(', '))
    } catch {
      // Left in the box on purpose. The caller has shown the error; retyping
      // a word you already typed is the thing this avoids.
    } finally {
      setSaving(false)
    }
  }
  const remove = async (v: string) => {
    setSaving(true)
    // Nothing to preserve on a removal — the tag stays visible because
    // `values` only changes once the caller's reload confirms it did.
    try { await onSave(values.filter(x => x !== v)) } catch { /* caller surfaces it */ }
    finally { setSaving(false) }
  }
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-x-2.5 gap-y-2.5">
        {values.map(v => (
          <Badge key={v} variant="secondary" className="text-[0.625rem] gap-1 pr-1">
            {v}
            <button type="button" onClick={() => void remove(v)} disabled={saving} aria-label={`Remove ${v}`} className="hit-slop-44 disabled:opacity-50"><X className="size-2.5" /></button>
          </Badge>
        ))}
        {values.length === 0 && <span className="text-xs text-muted-foreground">None yet</span>}
      </div>
      <div className="flex items-center gap-1.5">
        <Input
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') void add() }}
          placeholder={placeholder}
          className="h-11 text-xs flex-1 min-w-0"
          data-testid={inputTestId}
        />
        <Button size="icon" variant="outline" aria-label="Add" className="size-11 shrink-0" onClick={() => void add()} disabled={!input.trim() || saving}>
          <Plus className="size-3.5" />
        </Button>
      </div>
      {unreadNote && <p role="status" className="text-xs text-[color:var(--role-warn-text)]" data-testid="food-list-unread">{unreadNote}</p>}
    </div>
  )
}

/** The same training days, ticked the same way (order-free). */
function sameDayList(a: readonly TrainingDay[], b: readonly TrainingDay[]): boolean {
  const on = (l: readonly TrainingDay[]) => l.filter(d => d.available).map(d => d.day).sort().join(',')
  return on(a) === on(b)
}

function TrainingDaysEditor({ days, onSave }: { days: TrainingDay[]; onSave: (next: TrainingDay[]) => void }) {
  const available = days.filter(d => d.available).map(d => d.day)
  // A plan needs at least one training day (QA round 2, 8 Nov 2026): unticking the last one stored zero days, offered
  // a rebuild, and the rebuild crashed with a raw error on Home. The last day stays ticked and the screen says why.
  const [needsOne, setNeedsOne] = useState(false)
  return (
    <div className="space-y-1.5">
      <ToggleGroup
        type="multiple"
        value={available}
        onValueChange={(next: string[]) => {
          if (next.length === 0) { setNeedsOne(true); return }
          setNeedsOne(false)
          onSave(DAY_ORDER.map(day => ({ day, available: next.includes(day) })))
        }}
        spacing={1}
        className="grid w-full grid-cols-7 gap-1"
      >
        {DAY_ORDER.map(day => (
          <ToggleGroupItem key={day} value={day} className="h-11 w-full rounded-xl border px-0 text-[0.75rem] data-[state=on]:border-primary data-[state=on]:bg-primary/15 data-[state=on]:font-semibold data-[state=on]:text-primary-text">{day.slice(0, 3)}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      {needsOne && (
        <p role="status" data-testid="days-need-one" className="text-[0.75rem] text-muted-foreground">
          Your plan needs at least one training day. Pick another day first, then untick this one.
        </p>
      )}
    </div>
  )
}

// ---- Relocated Memory helpers (verbatim from MemoryScreen.tsx) -----------

const FACT_KIND_LABEL: Record<UserFactRow['kind'], string> = {
  food_preference: 'Food preferences',
  exercise_preference: 'Exercise preferences',
  timing_rule: 'Timing rules',
  hard_constraint: 'Hard constraints',
}

function ProvenanceBadge({ source, createdAt }: { source: string; createdAt: string }) {
  // In words, never the stored label ("manual · Sep 16, 2026").
  return <span className="text-[0.625rem] text-muted-foreground" data-testid="fact-source">{factSourceLine(source, createdAt)}</span>
}

function EffectLine({ text }: { text: string }) {
  return <p className="text-[0.6875rem] text-muted-foreground italic mt-0.5">{text}</p>
}

function factEffect(fact: UserFactRow): string {
  if (fact.kind === 'food_preference' || fact.kind === 'exercise_preference') {
    const n = fact.resolved_refs?.length ?? 0
    // A FOOD DISLIKE IS ALWAYS A BAN NOW (Ashley's ruling, 30 Aug 2026), so
    // this reads polarity rather than hardness for food. It still read
    // hardness after that change shipped, which meant a softly-worded dislike
    // was being enforced as a filter while this screen told the user it
    // "biases suggestions — nothing removed" — the same false-effect claim
    // that ruling existed to remove, pointing the other way.
    if (fact.kind === 'food_preference' && fact.polarity === 'dislike') return 'excluded from your meals'
    if (fact.hardness === 'hard') {
      return fact.kind === 'exercise_preference' ? `excludes ${n} exercise${n === 1 ? '' : 's'}` : 'excluded from your meals'
    }
    return 'biases suggestions — nothing removed'
  }
  if (fact.kind === 'timing_rule') {
    return timingRuleEffect(fact.timing_anchor, fact.timing_slot)
  }
  return APPLIES_AT_NEXT_REBUILD
}

export function ProfileScreen({ planUpdate, gpWalksAhead = false, open, onOpenChange, profile, latestWeightKg, onProfileChanged, onPlanInvalidated, activeAdaptations, endingAdaptationId, onEndAdaptation, onCeilingsCorrected, onMemoryChanged, initialSection, revealSpeed, onRevealSpeedChange, onNewPlan, onReplayTour, onPlanPause, exercisePlan, planBan, backLabel = 'Back', calorieTarget, kit, myMeals, onEquipmentChoiceChanged }: ProfileScreenProps) {
  const [pauseBusy, setPauseBusy] = useState(false)
  const [pauseNote, setPauseNote] = useState<string | null>(null)
  // Read once on mount: the store is the owner, this is the control's echo of
  // it. `null` means she has not chosen, which the picker shows as automatic.
  const [shopDayChoice, setShopDayChoice] = useState<string>(() => readShopDayChoice())
  // What the shared weigh-in check made of the last weight typed here (see the
  // weight row). Held, not acted on.
  const [weightCheck, setWeightCheck] = useState<WeighInCheck | null>(null)
  // A weight far from the one it replaces, typed and NOT YET SAVED: Ashley's
  // ruling of 9 Oct 2026 is to ask first and save only on yes.
  const [weightAsking, setWeightAsking] = useState<{ kg: number; differenceKg: number; previousKg: number } | null>(null)
  // Bumped by "No, change it" so the box goes back to the saved figure.
  const [weightFieldKey, setWeightFieldKey] = useState(0)
  const weightFieldRef = useRef<HTMLSpanElement>(null)
  const [facts, setFacts] = useState<UserFactRow[]>([])
  const [goals, setGoals] = useState<UserGoalRow[]>([])
  const [contextFacts, setContextFacts] = useState<UserContextFactRow[]>([])
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const [loading, setLoading] = useState(false)
  const [armedDeleteKey, setArmedDeleteKey] = useState<string | null>(null)
  /** One place this screen reports a write that didn't land — savePatch's revert, and the six memory edit/delete handlers below. Declared here with the rest of the state rather than beside its first user, because it now has six. */
  const [saveError, setSaveError] = useState<string | null>(null)
  const armedDeleteTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const appearance = useAppearance()
  const goalsRef = useRef<HTMLDivElement>(null)
  const factsRef = useRef<HTMLDivElement>(null)
  const contextRef = useRef<HTMLDivElement>(null)
  const dietaryRef = useRef<HTMLDivElement>(null)
  const myMealsRef = useRef<HTMLDivElement>(null)

  const profileId = profile.id

  const reload = async () => {
    if (!profileId) return
    setLoading(true)
    try {
      const [f, g, c] = await Promise.all([getAllFacts(profileId), getAllGoals(profileId), getAllContextFacts(profileId)])
      setFacts(f.filter(x => x.status === 'active'))
      setGoals(g.filter(x => x.status !== 'superseded'))
      setContextFacts(c.filter(x => x.status === 'active'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { if (open) void reload() }, [open, profileId])


  useEffect(() => {
    if (!open || !initialSection) return
    const ref = initialSection === 'goals' ? goalsRef : initialSection === 'facts' ? factsRef : initialSection === 'dietary' ? dietaryRef : initialSection === 'myMeals' ? myMealsRef : contextRef
    // Content loads async (reload() above) — give it a tick before scrolling.
    const t = setTimeout(() => ref.current?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 150)
    return () => clearTimeout(t)
  }, [open, initialSection])

  const startEdit = (id: string, current: string) => { setEditingId(id); setEditValue(current) }
  const cancelEdit = () => { setEditingId(null); setEditValue('') }

  /**
   * Audit §3.4 — these three ignored the error the update returns. Supabase
   * does not throw on a failed write; it hands back `{ error }`, which was
   * dropped. reload() then refetched and the user's correction silently
   * reverted on screen with no explanation. Not a lie, but this is the one
   * place someone goes to fix what the coach believes about them, and
   * "your edit vanished" is a bad thing to leave them guessing about.
   */
  const saveMemoryEdit = async (
    table: 'user_facts' | 'user_goals' | 'user_context_facts',
    id: string,
    noun: string,
  ) => {
    const { error } = await supabase.from(table).update({ display_text: editValue }).eq('id', id)
    if (error) {
      console.error(`Editing ${noun} failed:`, error)
      setSaveError(`Couldn't save that ${noun} — check your connection and try again.`)
      return
    }
    setSaveError(null)
    cancelEdit(); await reload(); await onMemoryChanged()
  }
  const saveFactEdit = (id: string) => saveMemoryEdit('user_facts', id, 'note')
  const saveGoalEdit = (id: string) => saveMemoryEdit('user_goals', id, 'goal')
  const saveContextEdit = (id: string) => saveMemoryEdit('user_context_facts', id, 'note')

  /**
   * The delete helpers DO throw (memory-store checks the error and rethrows),
   * so these were failing loudly into an unhandled rejection — invisible to
   * the user in exactly the same way. Same treatment: the row stays, and the
   * screen says why.
   */
  const runDelete = async (fn: () => Promise<void>, noun: string) => {
    try {
      await fn()
      setSaveError(null)
      await reload(); await onMemoryChanged()
    } catch (err) {
      console.error(`Deleting ${noun} failed:`, err)
      setSaveError(`Couldn't remove that ${noun} — check your connection and try again.`)
    }
  }
  const deleteFact = (id: string) => runDelete(() => deleteFactPermanently(id), 'note')
  const deleteGoal = (id: string) => runDelete(() => deleteGoalPermanently(id), 'goal')
  const deleteContext = (id: string) => runDelete(() => deleteContextFactPermanently(id), 'note')

  /** Armed-then-confirm delete (no window.confirm — clashes with the app's
   * themed UI and is silently suppressible in PWA contexts). First tap arms
   * a 3s window; a second tap on the same row within it actually deletes. */
  const requestDelete = (key: string, action: () => Promise<void>) => {
    if (armedDeleteTimer.current) clearTimeout(armedDeleteTimer.current)
    if (armedDeleteKey !== key) {
      setArmedDeleteKey(key)
      armedDeleteTimer.current = setTimeout(() => setArmedDeleteKey(prev => (prev === key ? null : prev)), 3000)
      return
    }
    setArmedDeleteKey(null)
    void action()
  }

  // Fix — food/exercise preferences have two competing stores: this is now
  // the ONE editable list for hard food dislikes, whether created here or
  // by "I hate marmite" in chat — both call the same createFact shape, so
  // both land as one row here. Excluded from the generic FOOD PREFERENCES
  // card group below (via `grouped`) so nothing renders twice.
  // Every food dislike, not only the hard-worded ones. Filtering to 'hard'
  // left a softly-filed ban enforced but ABSENT from the list of what is
  // banned, so the two halves of this screen disagreed about the same row.
  const hardFoodDislikes = facts.filter(f => f.kind === 'food_preference' && f.polarity === 'dislike')
  const hardFoodDislikeValues = hardFoodDislikes.map(f => f.resolved_refs?.[0] ?? f.display_text)

  /**
   * SAFETY-ADJACENT, AND IT SAYS SO WHEN IT FAILS.
   *
   * This is the write behind "Foods to avoid". Every one of these calls can
   * reject, and none of them was caught — so a failed add left no tag, no
   * message, and an empty input box, which reads as success. Under CLAUDE.md
   * this is dietary enforcement, and the one thing it must never do is let
   * someone believe a food is excluded when the app has no record of it.
   *
   * The reload runs whether or not the writes landed, because Promise.all can
   * fail with some of them already applied and the list has to show what is
   * actually stored, not what was attempted. Then it rethrows, which is what
   * keeps the typed word in the box for a retry.
   */
  /** "Peanut butter", "Peanut butter and almonds": the foods named in a line, the first capitalised. */
  const listInWords = (xs: string[]) => { const t = xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`; return t.charAt(0).toUpperCase() + t.slice(1) }
  const saveDislikedFoods = async (next: string[]) => {
    if (!profileId) return
    const added = next.filter(v => !hardFoodDislikeValues.includes(v))
    const removed = hardFoodDislikes.filter(f => !next.includes(f.resolved_refs?.[0] ?? f.display_text))
    try {
      await Promise.all([
        ...added.map(v => createFact({
          profileId, kind: 'food_preference', source: 'manual',
          rawPhrase: v, displayText: wontText('food_preference', v),
          polarity: 'dislike', hardness: 'hard', resolvedRefs: resolveFoodTarget(v),
        })),
        ...removed.map(f => deleteFactPermanently(f.id)),
      ])
    } catch (err) {
      console.error('Saving foods to avoid failed:', err)
      await reload().catch(() => {})
      await Promise.resolve(onMemoryChanged()).catch(() => {})
      setSaveError(
        added.length > 0
          ? "That wasn't saved, so it is NOT being avoided yet. Check your connection and add it again."
          : "That wasn't removed — it's still being avoided. Check your connection and try again.",
      )
      throw err
    }
    setSaveError(null)
    // A FOOD IS NEVER BOTH LIKED AND AVOIDED (the testers' report, 4 Dec 2026, S2 #13): "peanut butter" added to Foods to
    // avoid stayed in Foods you like. An avoid always saves (it is the safer instruction, and may be an allergy he has
    // not ticked); a like it catches could never be served, so it comes off, matched by the avoid filter's own matcher
    // (the like side's refusal uses it too), and a line under the box says so. Never silent.
    const caught = added.length > 0 ? foodLikes.filter(f => added.some(a => a.trim() && containsPhrase('', [f.resolved_refs?.[0] ?? f.display_text], a))) : []
    let off: string[] = []
    if (caught.length > 0) {
      const settled = await Promise.allSettled(caught.map(f => deleteFactPermanently(f.id)))
      off = caught.filter((_, i) => settled[i].status === 'fulfilled').map(f => f.resolved_refs?.[0] ?? f.display_text)
    }
    setAvoidTookLike(caught.length === 0 ? null : off.length === caught.length
      ? `${listInWords(off)} ${off.length === 1 ? 'is' : 'are'} off your foods you like now: ${off.length === 1 ? 'it is' : 'they are'} on your foods to avoid.`
      : `${listInWords(caught.map(f => f.resolved_refs?.[0] ?? f.display_text))} couldn't be taken off your foods you like. Check your connection: your meals still leave ${caught.length === 1 ? 'it' : 'them'} out.`)
    await reload()
    await onMemoryChanged()
  }
  const [avoidTookLike, setAvoidTookLike] = useState<string | null>(null)

  /**
   * EXERCISES SHE NEVER WANTS TO SEE — added 14 Sep 2026, closing the half of
   * this the screen could not do.
   *
   * CLAUDE.md recorded exercise dislikes as `coach only`. Measured on 14 Sep,
   * that was half wrong: this screen already LISTS every exercise_preference
   * fact with edit and delete, so an existing one could always be changed or
   * removed here. What it could not do was ADD one — and the whole group is
   * hidden when there are none, so a first dislike had no screen route at all.
   * The accurate line was "edit and delete on both, add on the coach only",
   * and this closes it.
   *
   * THE SAME SHAPE AS "FOODS TO AVOID", deliberately: same component, same
   * create/delete pair, same failure handling. A dislike that silently failed
   * to save would leave someone believing an exercise is banned when the app
   * has no record of it — the exercise version of the one thing the dietary
   * list must never do.
   */
  const exerciseDislikes = facts.filter(f => f.kind === 'exercise_preference' && f.polarity === 'dislike')
  const exerciseDislikeValues = exerciseDislikes.map(f => f.resolved_refs?.[0] ?? f.display_text)

  const [exerciseAvoidAsk, setExerciseAvoidAsk] = useState<{ typed: string; reason: string; candidates: string[] } | null>(null)
  const [exerciseAvoidReset, setExerciseAvoidReset] = useState(0)
  /** The name she tapped, for the word she typed: saved exactly as a resolved add is. */
  // The exercise whose ban sheet is open (an avoid added here that the plan holds).
  const [avoidBanTarget, setAvoidBanTarget] = useState<string | null>(null)
  const planHolds = (name: string) => !!planBan && planBan.mesocycle.some(w => w.days.some(d => d.exercises.some(e => e.name.toLowerCase() === name.toLowerCase())))
  const pickExerciseDislike = async (typed: string, name: string) => {
    if (!profileId) return
    if (!exerciseDislikeValues.includes(name) && planHolds(name)) {
      setExerciseAvoidAsk(null)
      setExerciseAvoidReset(k => k + 1)
      setAvoidBanTarget(name)
      return
    }
    try {
      if (!exerciseDislikeValues.includes(name)) {
        await createFact({
          profileId, kind: 'exercise_preference', source: 'manual',
          rawPhrase: typed, displayText: `won't do ${name}`,
          polarity: 'dislike', hardness: 'hard', resolvedRefs: [name],
        })
      }
      setExerciseAvoidAsk(null)
      setExerciseAvoidReset(k => k + 1)
      setSaveError(null)
      await reload()
      await onMemoryChanged()
    } catch (err) {
      console.error('Saving an exercise to avoid failed:', err)
      setExerciseAvoidAsk(a => a ? { ...a, reason: "That wasn't saved, so it is NOT being avoided yet. Check your connection and tap it again." } : a)
    }
  }

  const saveDislikedExercises = async (next: string[]) => {
    if (!profileId) return
    const added = next.filter(v => !exerciseDislikeValues.includes(v))
    const removed = exerciseDislikes.filter(f => !next.includes(f.resolved_refs?.[0] ?? f.display_text))

    // RESOLVED AGAINST THE CATALOGUE, NEVER STORED AS TYPED.
    //
    // The exclusion filter matches a FULL exercise name, case-insensitively
    // (exercise-plan.ts: `ex.toLowerCase() === e.name.toLowerCase()`). So
    // "squats" stored verbatim matches nothing the catalogue is called —
    // the tag would sit on this screen looking like a ban and never remove a
    // single exercise. A control that appears to work and does not is worse
    // than no control.
    //
    // AND AMBIGUITY IS A QUESTION, NOT A GUESS — the rule the coach's ban card
    // already follows, for the same reason and off the same resolver. "row"
    // resolves to "Rowing Machine", a cardio machine; banning it on a guess is
    // silent and permanent.
    const resolutions: { typed: string; name: string }[] = []
    setExerciseAvoidAsk(null)
    for (const typed of added) {
      const out = resolveExerciseDislike(typed, resolveExerciseName)
      if (out.ok) { resolutions.push({ typed, name: out.name }); continue }
      // ASKED WHERE SHE TYPED, WITH THE ANSWERS AS BUTTONS (user test 8 Oct 2026,
      // finding 31): this went to the sheet's top-of-page error, about 1,700px above
      // the field, as a question with nothing to tap, so the + looked dead.
      setExerciseAvoidAsk({ typed, reason: out.reason, candidates: out.candidates ?? [] })
      throw new Error('unresolved exercise dislike')
    }

    // One in the plan goes to the ban sheet (planBan above); the sheet's ban records the preference itself.
    const toBan = resolutions.find(r => planHolds(r.name))
    const toSave = resolutions.filter(r => r !== toBan)
    try {
      await Promise.all([
        ...toSave.map(({ typed, name }) => createFact({
          profileId, kind: 'exercise_preference', source: 'manual',
          rawPhrase: typed, displayText: `won't do ${name}`,
          polarity: 'dislike', hardness: 'hard', resolvedRefs: [name],
        })),
        ...removed.map(f => deleteFactPermanently(f.id)),
      ])
    } catch (err) {
      console.error('Saving exercises to avoid failed:', err)
      await reload().catch(() => {})
      await Promise.resolve(onMemoryChanged()).catch(() => {})
      setSaveError(
        added.length > 0
          ? "That wasn't saved, so it is NOT being avoided yet. Check your connection and add it again."
          : "That wasn't removed — it's still being avoided. Check your connection and try again.",
      )
      throw err
    }
    setSaveError(null)
    await reload()
    await onMemoryChanged()
    if (toBan) { setExerciseAvoidReset(k => k + 1); setAvoidBanTarget(toBan.name) }
  }

  /**
   * WHAT SHE LIKES — Ashley, 27 Sep 2026, from three options: a "Foods and
   * meals I like" list beside "Foods to avoid", and the coach can add to it.
   * The same rows a "I love salmon" chat turn writes (food_preference, like,
   * soft), so the two surfaces write one list. Until today the screen could
   * only edit or delete a like the coach had recorded, never add one.
   *
   * Stored as typed, NOT resolved against the food database the way an
   * exercise dislike is: a like names a food or a KIND of dish ("a good
   * curry"), it steers rather than filters, and a like the database does not
   * know is still useful to the generator. A dislike is different because it
   * must match to take anything off a plate.
   */
  const foodLikes = facts.filter(f => f.kind === 'food_preference' && f.polarity === 'like')
  const [likeRefusal, setLikeRefusal] = useState<string | null>(null)
  const foodLikeValues = foodLikes.map(f => f.resolved_refs?.[0] ?? f.display_text)
  const saveLikedFoods = async (next: string[]) => {
    if (!profileId) return
    // Case-blind, so "Salmon" beside "salmon" is the like she already has,
    // not a second row.
    const have = new Set(foodLikeValues.map(v => v.toLowerCase()))
    const added = [...new Map(next.filter(v => !have.has(v.toLowerCase())).map(v => [v.toLowerCase(), v])).values()]
    const removed = foodLikes.filter(f => !next.includes(f.resolved_refs?.[0] ?? f.display_text))
    // THE COACH'S RULE, ON THE SCREEN TOO: a like of something on her foods to
    // avoid is a contradiction, and the coach already asks about it before
    // writing. A tag list cannot ask, so it refuses and says where to change it.
    // UNDER THE BOX, not in the banner at the top of the sheet: the banner is
    // for a save that failed, and it sits a scroll away from here, so a
    // refusal shown there looked like a + button that did nothing (found in
    // the driver's screenshot, 27 Sep 2026).
    const clash = added.find(v => checkFactConflict({ kind: 'food_preference', polarity: 'like', resolvedRefs: resolveFoodTarget(v) }, facts).needsConfirmation)
    if (clash) {
      setLikeRefusal(`${clash} is on your foods to avoid. Take it off that list first if you've changed your mind.`)
      throw new Error('like conflicts with a food to avoid')
    }
    // AND THROUGH THE AVOID FILTER'S OWN MATCHER (QA round 2, 8 Nov 2026): "mushrooms" and "button mushrooms" were
    // accepted beside "mushroom" on foods to avoid, because the check above compares names exactly. The meal filter
    // matches the word, so such a like could never be served; it is refused, naming the entry that catches it.
    const avoided = hardFoodDislikeValues
    for (const v of added) {
      const by = avoided.find(a => a.trim() && containsPhrase('', [v], a))
      if (by) {
        setLikeRefusal(`${v} is caught by "${by}" on your foods to avoid, so it can't be in your meals. Take "${by}" off that list first if you've changed your mind.`)
        throw new Error('like caught by a food to avoid')
      }
    }
    // AND HIS DIET AND ALLERGIES (Marcus test, 15 Nov 2026): a like the meals could never serve is not saved.
    for (const v of added) {
      const c = likeClash(v, mealRestrictionsOf(profile))
      if (c) {
        setLikeRefusal(likeRefusalWords(c))
        throw new Error('like clashes with a diet or allergy')
      }
    }
    setLikeRefusal(null)
    try {
      await Promise.all([
        ...added.map(v => createFact({
          profileId, kind: 'food_preference', source: 'manual',
          rawPhrase: v, displayText: `likes ${v}`,
          polarity: 'like', hardness: 'soft', resolvedRefs: resolveFoodTarget(v),
        })),
        ...removed.map(f => deleteFactPermanently(f.id)),
      ])
    } catch (err) {
      console.error('Saving foods you like failed:', err)
      await reload().catch(() => {})
      await Promise.resolve(onMemoryChanged()).catch(() => {})
      setSaveError(added.length > 0
        ? "That wasn't saved, so your meals don't know it yet. Check your connection and add it again."
        : "That wasn't removed — it still counts as a like. Check your connection and try again.")
      throw err
    }
    setSaveError(null)
    await reload()
    await onMemoryChanged()
  }

  /**
   * THE MEALS SHE HAS HEARTED, beside the likes, because they count as likes
   * too and "nothing is learnt behind your back" means nothing that counts is
   * kept off this screen. Removing one here is the same unheart the meal row
   * does, through the same function, so the two cannot disagree.
   */
  const [heartedMeals, setHeartedMeals] = useState<string[]>([])
  const [heartError, setHeartError] = useState<string | null>(null)
  // Read only while the sheet is open: it stays mounted closed, and App already
  // reads the same table at start for the meals.
  useEffect(() => {
    if (!profileId || !open) return
    return watchFavouriteNames(
      profileId,
      n => { setHeartedMeals([...n].sort()); setHeartError(null) },
      () => setHeartError("Couldn't read your hearted meals just now, so this list may be out of date."),
    )
  }, [profileId, open])
  // A HEART THAT NOW CLASHES STAYS LISTED, MARKED — Ashley's ruling, 27 Sep
  // 2026: a kept meal that breaks a restriction added since is not served,
  // "stays in your hearted list, marked as clashing", and comes back if the
  // restriction is lifted. Worked out here from the stored pools and the
  // same check the meal card and the day's pick use, when the sheet opens.
  const [storedPools, setStoredPools] = useState<Partial<Record<MealSlotName, PoolOption[]>>>({})
  useEffect(() => {
    if (!profileId || !open) return
    let live = true
    getPools(profileId).then(p => { if (live) setStoredPools(p) }).catch(err => console.error('Reading meal pools for the hearted list failed:', err))
    return () => { live = false }
  }, [profileId, open])
  const clashingHearts = useMemo(() => {
    const marked = markRestrictionBreakers(storedPools, mealRestrictionsOf(profile), compileFoodDislikes(facts))
    const allowed = new Set(favouritesStillAllowed(marked, heartedMeals).map(n => n.toLowerCase()))
    return new Set(heartedMeals.filter(n => !allowed.has(n.toLowerCase())))
  }, [storedPools, profile.dietary_preferences, profile.health_conditions, facts, heartedMeals])
  const unheart = async (name: string) => {
    if (!profileId) return
    const ok = await unmarkFavourite(profileId, name)
    setHeartError(ok ? null : `${name} is still hearted — that didn't reach the server. Try again in a moment.`)
  }

  const grouped = (['food_preference', 'exercise_preference', 'timing_rule', 'hard_constraint'] as const)
    .map(kind => ({
      kind,
      // Must exclude exactly what the two food lists above INCLUDE — every
      // dislike, and since 27 Sep every like — or one renders twice. Caught by
      // the gate the moment the dislike list widened.
      items: facts.filter(f => f.kind === kind && !(kind === 'food_preference' && (f.polarity === 'dislike' || f.polarity === 'like'))),
    }))
    .filter(g => g.items.length > 0)

  // Editing a field here does NOT recompute macros/targets (no computeTargets/
  // setMacros call) — matches Memory's own edits, which never recomputed
  // anything either. This screen corrects/maintains profile data; live
  // target recalculation off an arbitrary field edit is a separate feature.
  //
  // Fix 0.11 — this used to be pure fire-and-forget: the optimistic
  // onProfileChanged() applied unconditionally and the write's outcome was
  // never observed, so an offline/failed save looked identical to a
  // successful one for the rest of the session and only reverted silently
  // on the next launch. Now the write's rejection reverts the optimistic
  // patch back to the pre-edit values (read from `profile`, captured before
  // the optimistic apply) and surfaces a dismissible error, matching every
  // other confirm-action in this app.
  /**
   * Stored injuries, split into the ones the plan engine acts on and the ones
   * it doesn't. Recomputed on every render from `profile.injuries` rather than
   * held in state, so a save (or its revert) is reflected without a second
   * source of truth to keep in step.
   */
  const { codes: injuryCodes, unrecognised: unrecognisedInjuries } = partitionInjuries(profile.injuries ?? [])

  // --- Your data (audit §1.4) -------------------------------------------
  const [dataBusy, setDataBusy] = useState<'export' | 'delete' | null>(null)
  const [exportNote, setExportNote] = useState<string | null>(null)
  const [deleteArmed, setDeleteArmed] = useState(false)
  const [deleteConfirm, setDeleteConfirm] = useState('')

  const handleDownloadData = async () => {
    if (!profileId) return
    setDataBusy('export')
    setExportNote(null)
    try {
      const exported = await buildDataExport(profileId)
      downloadExport(exported)
      const { total } = summariseExport(exported)
      // An export that quietly omitted a table would be a lie about
      // completeness, so a partial read says so rather than reporting a
      // clean number.
      setExportNote(exported.incomplete.length > 0
        ? `Downloaded ${total} records. ${exported.incomplete.length} part${exported.incomplete.length === 1 ? '' : 's'} couldn't be read — they're listed inside the file.`
        : `Downloaded ${total} records.`)
    } catch (err) {
      console.error('Data export failed:', err)
      setExportNote("Couldn't gather your data — check your connection and try again.")
    } finally {
      setDataBusy(null)
    }
  }

  const handleDeleteEverything = async () => {
    if (!profileId || deleteConfirm.trim().toLowerCase() !== 'delete') return
    setDataBusy('delete')
    // THE WHOLE ACCOUNT, SIGN-IN INCLUDED (his ruling 1 Dec 2026, "Yes, full delete"), all or nothing.
    const result = await deleteMyAccount()
    setDataBusy(null)
    if (!result.ok) {
      setSaveError(result.error === ACCOUNT_DELETE_NOT_READY ? result.error : `Couldn't delete your account, so nothing was deleted — ${result.error ?? 'try again'}.`)
      return
    }
    // The rows are gone; the browser must not keep pointing at them. Reload
    // rather than unwinding App's state by hand — every store, cache and
    // queue is keyed by a profile that no longer exists, and a fresh load is
    // the only state that is honestly consistent.
    //
    // No key-clearing here on purpose. restoreSession already handles "the
    // stored id has no row": it removes the key and drops to onboarding. A
    // second list of keys to clear, living beside handleReset's, is exactly
    // the duplicated rule test:reset-clears-draft exists to prevent — and it
    // would be the copy that goes stale first, because deletion is the path
    // nobody exercises.
    onOpenChange(false)
    window.location.reload()
  }

  /**
   * The three columns `statedCeilingKg` reads. Named once here rather than
   * spelled out at the comparison, so adding a fourth implement cannot leave
   * the re-price silently not firing for it.
   */
  const CEILING_FIELDS = ['max_dumbbell_kg', 'max_single_implement_kg', 'max_improvised_kg'] as const

  /**
   * Whether the three known lifts were ever answered. Onboarding asks them of
   * somebody skipping the calibration week and keeps any that were volunteered
   * otherwise, so "answered" is the honest test for showing the rows rather
   * than the skip flag alone.
   */
  const knownLiftsAnswered = profile.known_squat_kg != null
    || profile.known_bench_kg != null
    || profile.known_deadlift_kg != null

  const savePatch = (patch: Partial<UserProfile>) => {
    if (!profileId) return
    const revertPatch = Object.fromEntries(
      Object.keys(patch).map(k => [k, profile[k as keyof UserProfile]])
    ) as Partial<UserProfile>
    // Computed BEFORE the merge, against the profile as it was. Comparing the
    // patch to an already-updated profile would find no change and offer
    // nothing, which is how this fix would silently do nothing at all.
    const invalidation = detectPlanInvalidation(profile, patch)
    // A CORRECTED CEILING IS A DIFFERENT KIND OF WRONG. Compared here, before
    // the merge, for the same reason the invalidation is.
    const ceilingsMoved = CEILING_FIELDS.some(k => k in patch && patch[k] !== profile[k])
    // A NEW EQUIPMENT CHOICE STARTS THE KIT LIST AGAIN (kit-change.ts).
    const equipmentChoiceMoved = 'equipment_access' in patch && patch.equipment_access !== profile.equipment_access
    onProfileChanged(patch)
    updateProfileField(profileId, patch).then(async () => {
      if (equipmentChoiceMoved) await onEquipmentChoiceChanged?.().catch(err => console.error('Clearing the kit list for a new equipment choice failed:', err))
      // Only once the write actually lands. Offering to rebuild around an
      // injury whose save then failed would rebuild the plan around something
      // the database does not know about.
      if (invalidation) onPlanInvalidated?.(invalidation)
      if (ceilingsMoved) onCeilingsCorrected?.(patch)
    }).catch(err => {
      console.error('Profile field save failed — reverting', err)
      onProfileChanged(revertPatch)
      // A SETTING WHOSE DATABASE STEP HAS NOT RUN is not a connection problem, and saying so would send him to
      // check his signal for nothing.
      if ((['enjoyed_activities', 'meal_variety', 'show_numbers', 'running_goal', 'health_conditions', 'due_date', 'allergies', 'cardio_days_per_week', 'enjoyed_training'] as const).some(c => c in patch && isMissingColumnError(err, c))) {
        setSaveError("That setting isn't switched on yet, so it couldn't be saved. Nothing else has changed.")
        return
      }
      setSaveError("Couldn't save that change — it's been reverted. Check your connection and try again.")
    })
  }

  /**
   * THE HEALTH SCREEN'S ANSWERS (gp-hold.ts). The plan follows a tick from the tap, saved or not: one that could not be saved
   * is kept on the phone and said. Anything else that is refused goes back, as every field does.
   */
  const saveHealthAnswers = (patch: HealthScreenPatch) => {
    if (!profileId) return
    const before = profile, invalidation = detectPlanInvalidation(before, patch)
    const holds = waitsForGp(withHealthAnswers(before, patch)) && 'health_symptoms' in patch
    const landed = (how: 'saved' | 'kept' | 'open_only', now: HealthScreenPatch | null) => {
      const say = healthSaveSay(how)
      if (say) setSaveError(say)
      // Another phone's newer answer stands instead of this one: it is what is shown, and nothing is offered on this one's account.
      if (now) onProfileChanged(now)
      if (invalidation && (!now || waitsForGp(now) === !!invalidation.gpHold)) onPlanInvalidated?.(invalidation)
    }
    onProfileChanged(patch)
    saveHealthScreen(profileId, patch, before).then(done => landed(done.how, done.now)).catch(err => {
      console.error('Saving the health answers failed', err)
      if (holds) { landed(keepHealthScreen(profileId, patch, before) ? 'kept' : 'open_only', null); return }
      // Back as it was, an answer that could not be read included: never turned into "not asked".
      onProfileChanged({ ...Object.fromEntries(Object.keys(patch).map(k => [k, before[k as keyof UserProfile]])), ...(gpHoldState(before) === 'not_known' ? { [SYMPTOMS_NOT_READ]: true } : {}) } as Partial<UserProfile>)
      setSaveError("Couldn't save that change — it's been reverted. Check your connection and try again.")
    })
  }

  // "Fat loss · 4 days/week · Home gym" — read off the profile, never stored.
  // Every part is dropped rather than guessed at when its field is unset, so
  // an activity-format profile (no equipment tier) shows two facts, not a
  // blank where the third should be.
  const shownName = profile.display_name?.trim() || 'Your profile'
  // What this week's plan trains, for the figure beside the name.
  const weekLifts = (exercisePlan ?? []).flatMap(d => d.exercises.map(e => ({ name: e.name, sets: e.sets, tier: e.tier })))
  const identitySummary = [
    GOAL_OPTIONS.find(o => o.value === profile.fitness_goal)?.label,
    // THE DAYS SHE TRAINS, NOT THE LENGTH OF THE ARRAY. training_days is
    // contractually ALWAYS seven entries with an `available` flag —
    // assembleProfile says so in as many words ("ALWAYS a 7-entry array, both
    // formats") — so `.length` is the constant 7 and this line read
    // "7 days/week" for every user in the app, whatever they actually train.
    // Found 13 Sep 2026 by reading a screenshot of a four-day profile.
    // ChatAssistant already counts it correctly; this was the copy that
    // didn't. Zero available still drops the clause, which is the existing
    // rule for a fact we don't have.
    profile.training_days?.filter(d => d.available).length
      ? `${profile.training_days.filter(d => d.available).length} days/week` : null,
    EQUIPMENT_OPTIONS.find(o => o.value === profile.equipment_access)?.label,
  ].filter(Boolean).join(' · ')

  // WHICH SHEET IS OPEN (design handoff 2d, 10 Oct 2026). Profile is a page
  // of rows now; each row opens the editors it names, the same editors as
  // before, on a page of their own. A deep link (initialSection) opens the
  // sheet holding the section it scrolls to, so the scroll still lands.
  const [sheet, setSheet] = useState<ProfileSheet | null>(null)
  // THE DAYS ARE SAVED ONCE, WHEN THE SHEET IS DONE (the QA walker, 11 Dec 2026): each tap saved at once and raised the
  // rebuild question, so moving Friday to Saturday asked twice, and the first question covered the second tap. Taps now
  // change a draft; "Save days", or leaving the sheet by any road (back, the phone's Back, closing Profile), saves every
  // day change together and offers the rebuild once.
  const [daysDraft, setDaysDraft] = useState<TrainingDay[] | null>(null)
  const daysDraftRef = useRef<TrainingDay[] | null>(null)
  const changeDaysDraft = (next: TrainingDay[] | null) => { daysDraftRef.current = next; setDaysDraft(next) }
  const commitDays = () => {
    const draft = daysDraftRef.current
    changeDaysDraft(null)
    if (draft && sameDayList(draft, profile.training_days ?? []) === false) savePatch({ training_days: draft })
  }
  const commitDaysRef = useRef(commitDays)
  commitDaysRef.current = commitDays
  useEffect(() => { if (sheet !== 'schedule') commitDaysRef.current() }, [sheet])
  // THE TRAINING HE ENJOYS, ONE OFFER FOR THE TAPS TOGETHER (P3b, the lead's review; the days' 11 Dec fix, mirrored): each
  // tap saved at once and raised a rebuild offer per tap. Taps change a draft; "Save", or leaving the sheet, saves them
  // together and offers the rebuild once.
  const [picksDraft, setPicksDraft] = useState<WorkoutType[] | null>(null)
  const picksDraftRef = useRef<WorkoutType[] | null>(null)
  const changePicksDraft = (next: WorkoutType[] | null) => { picksDraftRef.current = next; setPicksDraft(next) }
  const samePicks = (a: readonly string[], b: readonly string[]) => [...a].sort().join() === [...b].sort().join()
  const commitPicks = () => {
    const draft = picksDraftRef.current
    changePicksDraft(null)
    if (draft && !samePicks(draft, enjoyedTrainingOf(profile))) savePatch({ enjoyed_training: draft })
  }
  const commitPicksRef = useRef(commitPicks)
  commitPicksRef.current = commitPicks
  useEffect(() => { commitPicksRef.current() }, [sheet])
  const [waterUnit, setWaterUnit] = useWaterUnit()
  // Account row (20 Nov 2026): read once on open; a save inside the sheet hands back the new state.
  const [account, setAccount] = useState<AccountStatus | null>(null)
  // Steps from the phone (20 Nov 2026): only inside the phone app.
  const healthPlatform = phonePlatform()
  const [healthOn, setHealthOn] = useState(isHealthStepsConnected())
  // Read again every time Profile opens (23 Nov 2026): a confirmation link tapped in the phone's browser confirms the
  // address on the server, and the app installed on the home screen only learns it by asking.
  useEffect(() => {
    if (!open) return
    let live = true
    void readAccountStatus().then(st => { if (live) setAccount(st) })
    return () => { live = false }
  }, [open])
  // THE PHONE'S BACK (the Profile walk, 18 Nov 2026): Profile is a layer and a sheet is a layer over it, so Back closes
  // the sheet, then Profile, where it used to leave the tab or the app. Profile first, so the sheet is the top layer.
  // Profile itself is its Dialog's layer (ui/dialog, since 29 Nov 2026), opened first; the sheet is the layer over it.
  useBackCloses(open && sheet != null, () => setSheet(null))
  // The Reminders row's words once the sheet has read or changed them; before that, the profile as loaded.
  const [remindersValue, setRemindersValue] = useState<string | null>(null)
  // Read the setting itself rather than trusting the profile object, which App reshapes on the way in: the row and
  // the sheet must say the same thing. A failed read leaves the row blank, never a level it did not read.
  useEffect(() => {
    if (!profile.id) return
    let cancelled = false
    loadSwitches(profile.id)
      .then(r => { if (!cancelled) setRemindersValue(v => v ?? remindersSummary(r.live ? { notification_switches: r.switches } : null)) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [profile.id])

  // A SHEET OPENS AT ITS TOP (1 Nov 2026, whole-app test): a sheet replaces the page of rows in the same scroller, so
  // one opened from a row far down (Appearance) kept the rows' scroll and opened halfway down, title and back button
  // off screen. The scroller is found from the sheet itself, so this never depends on how the dialog is built.
  const sheetTopRef = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!sheet) return
    let n: HTMLElement | null = sheetTopRef.current
    while (n) {
      const oy = getComputedStyle(n).overflowY
      if ((oy === 'auto' || oy === 'scroll') && n.scrollHeight > n.clientHeight) { n.scrollTop = 0; break }
      n = n.parentElement
    }
  }, [sheet])
  useEffect(() => {
    if (!open) { setSheet(null); return }
    setSheet(initialSection ? SHEET_FOR_SECTION[initialSection] : null)
  }, [open, initialSection])
  // THE TOUR'S PROFILE STOPS OPEN WHAT THEY DESCRIBE (tidy-up, 4 Dec 2026): Reminders, and in the phone app the Watch
  // app sheet (the website's Phone & watch is one "Needs the phone app" sheet, and its stop is not shown there).
  const tourStage = useTourStage()
  useEffect(() => {
    if (!open || !tourStage) return
    if (tourStage === TOUR_OPENS.reminders) setSheet('reminders')
    else if (tourStage === TOUR_OPENS.phoneWatch) setSheet(healthPlatform ? 'watch' : 'phoneapp')
    else if (tourStage === TOUR_OPENS.profile) setSheet(null)
  }, [open, tourStage]) // eslint-disable-line react-hooks/exhaustive-deps
  // THE TOUR'S PROFILE STOP names Goal and Injuries: its card covers the foot of the screen, so those rows come to the top
  // (the name and figure above them take the first screen since 2 Jan 2027).
  useEffect(() => {
    if (!open || sheet || tourStage !== TOUR_OPENS.profile) return
    const t = setTimeout(() => document.querySelector('[data-profile-group="Body & goals"]')?.scrollIntoView({ block: 'start' }), 60)
    return () => clearTimeout(t)
  }, [open, sheet, tourStage])

  // To one decimal everywhere Profile prints it, as Home does (2 Nov 2026; whole-app test §4).
  const nowKg = latestWeightKg != null && latestWeightKg > 0 ? Number(latestWeightKg.toFixed(1)) : profile.weight_kg ?? null
  const goalKg = goals.find(g => g.metric === 'body_weight_kg' && g.status === 'active')?.target_value ?? null
  const availableDays = (profile.training_days ?? []).filter(d => d.available).map(d => d.day.slice(0, 3))
  // EVERY LIFT KNOWN, not only the first (QA round 2, 8 Nov 2026: "Bench 60 kg" with a squat and deadlift stored too
  // read as if the bench were the only one). Short names, so three fit the row at phone width.
  const knownLiftParts = [
    profile.known_squat_kg != null ? `Squat ${profile.known_squat_kg}` : null,
    profile.known_bench_kg != null ? `Bench ${profile.known_bench_kg}` : null,
    profile.known_deadlift_kg != null ? `Deadlift ${profile.known_deadlift_kg}` : null,
  ].filter((x): x is string => x != null)
  const knownLift = knownLiftParts.length === 0 ? 'Not set' : `${knownLiftParts.join(' · ')} kg`
  const rememberedCount = grouped.reduce((n, g) => n + g.items.length, 0) + contextFacts.length
  const listOrNone = (xs: string[], none: string) => xs.length === 0 ? none : xs.length <= 2 ? xs.join(', ') : `${xs.slice(0, 2).join(', ')} +${xs.length - 2}`

  // WHAT EACH SHEET HOLDS. Every editor the old four collapsible groups held
  // is in exactly one of these; test:profile-groups holds that list.
  // PAUSE MY PLAN, its own sheet in Training (4 Dec 2026): it sat in a footer beside Start a new plan.
  const pauseBlock = (): React.ReactNode => {
    if (!onPlanPause) return null

            // The pause as every screen reads it, so a due-date pause (his ruling 22 Nov 2026, "A") shows here too.
            const pausedSince = planPausedSince(profileId) ?? profile.plan_paused_since ?? null
            const forDueDate = pausedForDueDateOf(profileId)
            return (
            <div className="space-y-1" data-testid="plan-pause-row">
              <Button
                variant="outline"
                className="hit-slop-44 h-11 w-full"
                disabled={pauseBusy}
                data-testid={pausedSince ? 'plan-resume-profile' : 'plan-pause-profile'}
                onClick={async () => { setPauseBusy(true); setPauseNote(await onPlanPause(!pausedSince)); setPauseBusy(false) }}
              >
                {pauseBusy ? 'Saving…' : pausedSince ? (forDueDate ? PAUSE_WORDS.dueDateResume : PAUSE_WORDS.resume) : PAUSE_WORDS.pause}
              </Button>
              <p className="text-xs text-muted-foreground" data-testid="plan-pause-note">
                {pauseNote ?? (pausedSince ? (forDueDate ? PAUSE_WORDS.dueDateLine : PAUSE_WORDS.paused(pausedSince)) : 'Nothing is due or counted as missed while paused, and meals carry on.')}
              </p>
            </div>
            )
  }

  const sheetBody = (s: ProfileSheet): React.ReactNode => {
    switch (s) {
      case 'body': return (
                <div className="space-y-2">
          <h3 className="ds-label">Identity &amp; metrics</h3>
          <div className="text-sm">
            <Row label="Name"><EditableStringField value={profile.display_name} placeholder="Not set" onSave={v => savePatch({ display_name: v })} /></Row>
            <Row label="Age"><DateOfBirthField dateOfBirth={profile.date_of_birth} age={profile.age} onSave={(d, a) => savePatch({ date_of_birth: d, age: a })} /></Row>
            <Row label="Gender"><EditableSelectField value={profile.gender} options={GENDER_OPTIONS as { value: 'male' | 'female'; label: string }[]} onSave={v => savePatch({ gender: v })} /></Row>
            <Row label="Height"><EditableTextField value={profile.height_cm} unit="cm" min={100} max={250} onSave={n => savePatch({ height_cm: n })} /></Row>
            {/* The same "is this believable?" check the weigh-in card asks
                (weigh-in-check.ts), against the figure being replaced.
                ASHLEY'S RULING, 9 Oct 2026 — "Ask, and hold the target": a
                surprising figure is asked about and saved only on yes. And a
                saved change CORRECTS the setup figure (his ruling 14 Nov 2026,
                "Correct it now"): App's handleProfilePatched rewrites what the
                targets were worked out from, so they follow at once. Until
                then this field moved nothing: the targets follow the weigh-in
                anchor (verify:setup-weight-correction). */}
            <Row label="Starting weight">
              <span ref={weightFieldRef} data-testid="profile-weight-field" data-weigh-in-check={weightCheck?.verdict}>
                <EditableTextField key={weightFieldKey} value={profile.weight_kg} unit="kg" min={25} max={350} onSave={n => {
                  const verdict = checkWeighIn(n, profile.weight_kg ?? null, 0)
                  setWeightCheck(verdict)
                  if (verdict.verdict === 'surprising' && profile.weight_kg != null) {
                    setWeightAsking({ kg: n, differenceKg: verdict.differenceKg, previousKg: profile.weight_kg })
                    return
                  }
                  setWeightAsking(null)
                  savePatch({ weight_kg: n })
                }} />
              </span>
            </Row>
            {weightAsking && (
              <div role="group" aria-label="Check this weight" data-testid="profile-weight-question" className="space-y-2.5 rounded-xl border border-border bg-[color:var(--surface-raised)] px-3.5 py-3">
                <p className="text-[0.8125rem] leading-snug text-foreground" aria-live="polite">{profileWeightQuestionText(weightAsking.differenceKg, weightAsking.previousKg, weightAsking.kg)}</p>
                <div className="flex gap-2">
                  <Button size="sm" className="h-11 flex-1 text-[0.8125rem]" data-testid="profile-weight-yes" onClick={() => { const kg = weightAsking.kg; setWeightAsking(null); savePatch({ weight_kg: kg }) }}>
                    {weighInYesLabel(weightAsking.kg)}
                  </Button>
                  <Button size="sm" variant="outline" className="h-11 flex-1 text-[0.8125rem]" data-testid="profile-weight-no" onClick={() => {
                    // Nothing was saved. The box goes back to the saved figure,
                    // selected, so the next thing typed replaces it.
                    setWeightAsking(null)
                    setWeightFieldKey(k => k + 1)
                    requestAnimationFrame(() => { const box = weightFieldRef.current?.querySelector('input'); box?.focus(); box?.select() })
                  }}>
                    {WEIGH_IN_NO_LABEL}
                  </Button>
                </div>
              </div>
            )}
            <Row label="Current weight">
              {/* ONE DECIMAL, as Home shows it (2 Nov 2026; whole-app test §4: 79.5 on Home, 79.55 here). */}
              <span className="text-sm" data-testid="profile-current-weight">{latestWeightKg != null && latestWeightKg > 0 ? `${Number(latestWeightKg.toFixed(1))} kg` : 'Log a weigh-in on Home'}</span>
            </Row>
          </div>
        </div>
      )
      case 'goal': return (
        <div className="space-y-4">
          <div className="text-sm">
            {/* WHAT YOU'RE TRAINING FOR — added 17 Sep 2026, and it was the
                last setup answer on NEITHER surface. Not for want of
                machinery: fitness_goal was already in
                PLAN_INVALIDATING_FIELDS, detectPlanInvalidation already had a
                finished goal branch, goal-policies.ts already declared how
                the four goals differ, and macro-calculator.ts already reads
                the goal for the deficit. Every piece existed and nothing
                wrote the field, so someone who chose fat loss and now wants
                to build muscle had exactly one route: a brand-new plan, and
                their history with it.

                FIRST in this group deliberately. It is the answer the other
                three qualify — experience, equipment and starting point all
                describe HOW you pursue a goal — and it is the one the
                identity summary above leads with.

                It carries further than any other row here. savePatch raises
                the rebuild offer for the training half; the food half moves
                on its own, because App's macro effect is keyed on
                fitness_goal and recomputes calories and macros the moment
                this lands. See that effect for the notice that goes with it. */}
            <Row label="Goal"><EditableSelectField value={profile.fitness_goal} options={GOAL_OPTIONS} onSave={v => savePatch({ fitness_goal: v as FitnessGoal })} /></Row>
            <Row label="Experience"><EditableSelectField value={profile.training_experience ?? ''} options={EXPERIENCE_OPTIONS} onSave={v => savePatch({ training_experience: v as TrainingExperience })} /></Row>
            {/* WHERE YOU'RE STARTING FROM — added 14 Sep 2026, on Ashley's
                instruction to close the setup answers that could never be
                changed afterwards. This one was the most consequential of them:
                starting-out.ts reads exactly this field to decide whether the
                app builds the easing-in walking plan or a training plan, so
                being stuck on the wrong answer meant being stuck on the wrong
                KIND of plan with no way to say so.

                It sits on the rebuild path with goal and style, not the
                re-price one, because it does not change a number — it changes
                which plan you have. detectPlanInvalidation offers the rebuild
                and nothing happens until the offer is accepted. */}
            {/* NEVER AN EMPTY BOX (1 Nov 2026, whole-app test): anyone setup never asked saw a blank dropdown. Unset, the
                plan is built from what starting-out.ts decides, so that is what the row shows. */}
            <Row label="Starting from"><EditableSelectField
              value={profile.start_preference ?? (isStartingOut(profile) ? 'move_more' : 'train')}
              options={START_PREFERENCE_OPTIONS}
              onSave={v => savePatch({ start_preference: v as StartPreference })}
            /></Row>
            {/* A RUNNING GOAL (his 13 Nov 2026 strategy, slice 6): runs join the week, built up in minutes and effort,
                never pace (his ruling of 13 Nov 2026). A change saves and offers the rebuild (plan-invalidation.ts).
                A race date is the coach's to ask, so it is shown here only when one is set. */}
            <Row label="Running goal"><div data-testid="profile-running-goal"><EditableSelectField
              value={isRunningGoal(profile.running_goal) ? profile.running_goal : 'none'}
              options={[{ value: 'none', label: 'Not for now' }, ...RUNNING_GOAL_OPTIONS.map(o => ({ value: o.value, label: o.label }))]}
              onSave={v => savePatch({ running_goal: v === 'none' ? null : v })}
            /></div></Row>
            {/* CARDIO DAYS A WEEK (his 24 Nov 2026 "A"): sessions of their own, lifting keeps two. A running goal's runs are
                the cardio, so the row says so instead of offering a choice that would do nothing. */}
            <Row label="Cardio days"><div data-testid="profile-cardio-days">{isRunningGoal(profile.running_goal)
              ? <span className="text-[0.875rem] text-muted-foreground">Your runs</span>
              : <EditableSelectField
                  value={String(profile.cardio_days_per_week ?? 0)}
                  options={cardioDaysPickerOptions(recommendCardioDays(profile).recommended)}
                  onSave={v => savePatch({ cardio_days_per_week: Number(v) })}
                />}</div></Row>
            {isRunningGoal(profile.running_goal) && profile.running_race_date && (
              <Row label="Race day"><span className="text-[0.875rem]" data-testid="profile-race-date">{raceDateWords(profile.running_race_date)}</span></Row>
            )}
            {/* WHAT HE ENJOYS BESIDES WALKING (his 13 Nov 2026 strategy, slice 3): only on the pathway, where one walk a
                week becomes a swim or a ride. A tap saves and offers the rebuild (plan-invalidation.ts). */}
            {isStartingOut(profile) && (
              <Row label="Also enjoy">
                <div className="flex flex-wrap justify-end gap-2" data-testid="profile-enjoyed">
                  {ENJOYED_ACTIVITY_OPTIONS.map(o => {
                    const on = (profile.enjoyed_activities ?? []).includes(o.value)
                    return (
                      <button
                        key={o.value}
                        type="button"
                        aria-pressed={on}
                        data-enjoyed={o.value}
                        className="min-h-[44px] rounded-full px-4 text-[0.875rem]"
                        style={{
                          border: `1px solid ${on ? 'var(--primary)' : 'var(--hairline)'}`,
                          color: on ? 'var(--primary)' : 'var(--foreground)',
                        }}
                        onClick={() => {
                          const current = profile.enjoyed_activities ?? []
                          savePatch({ enjoyed_activities: on ? current.filter(a => a !== o.value) : [...current, o.value] })
                        }}
                      >{o.label}</button>
                    )
                  })}
                </div>
              </Row>
            )}
            {/* THE TRAINING HE ENJOYS (his ruling 15 Dec 2026, "One optional setup question"; workout-types.ts): the four taps
                setup asked, any of them, each saved at once and offered the rebuild (plan-invalidation.ts). Not on the
                pathway, which asks its own question. Why jump training is held back is said under the taps. */}
            {!isStartingOut(profile) && (
              <Row label={WORKOUT_TYPE_WORDS.profileRow}>
                <div className="flex flex-col items-end gap-1">
                  <div className="flex flex-wrap justify-end gap-2" data-testid="profile-enjoyed-training">
                    {WORKOUT_TYPES.map(t => {
                      const on = (picksDraft ?? enjoyedTrainingOf(profile)).includes(t)
                      return (
                        <button
                          key={t}
                          type="button"
                          aria-pressed={on}
                          data-enjoyed-training={t}
                          className="min-h-[44px] rounded-full px-4 text-[0.875rem]"
                          style={{
                            border: `1px solid ${on ? 'var(--primary)' : 'var(--hairline)'}`,
                            color: on ? 'var(--primary)' : 'var(--foreground)',
                          }}
                          onClick={() => {
                            const current = picksDraft ?? enjoyedTrainingOf(profile)
                            const next = WORKOUT_TYPES.filter(x => (x === t ? !on : current.includes(x)))
                            changePicksDraft(samePicks(next, enjoyedTrainingOf(profile)) ? null : next)
                          }}
                        >{WORKOUT_TYPE_WORDS.labels[t]}</button>
                      )
                    })}
                  </div>
                  {picksDraft && (
                    <Button type="button" className="h-11" data-testid="enjoyed-training-save" onClick={commitPicks}>{WORKOUT_TYPE_WORDS.savePicks}</Button>
                  )}
                  {/* THE PICKS ON SCREEN, saved or not (P3d): the line answers the taps he sees, never the last save. */}
                  {personJumpsHeld(picksDraft ? { ...profile, enjoyed_training: picksDraft } : profile) && (
                    <p className="max-w-[16rem] text-right text-[0.8125rem] text-muted-foreground" data-testid="profile-jumps-held">{personJumpsHeld(picksDraft ? { ...profile, enjoyed_training: picksDraft } : profile)}</p>
                  )}
                </div>
              </Row>
            )}
          </div>
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {goals.length > 0 && (
          <div ref={goalsRef} className="space-y-2">
            <h3 className="ds-label">Goals</h3>
            {/* SETTING a goal weight lives here now, next to where a set one
                already appeared. It used to be an input row on the dashboard —
                the only place to create one was a screen it did not belong on,
                and it cost the home screen an input box permanently for
                something people do once. Shown only when there is no body-weight
                goal yet, same condition the dashboard used. */}
            {(() => {
              // THE BASELINE HAS TO BE REAL. A goal weight stores where you
              // started, and computeGoalProgress measures against it — so
              // `?? 0` would have written a fabricated starting weight of zero
              // for anyone who has not weighed in and never stated a weight,
              // and every percentage off it would have been nonsense. Latest
              // weigh-in first, then the weight given at onboarding, and if
              // there is neither, say so instead of inventing one.
              const baseline = latestWeightKg ?? profile.weight_kg ?? null
              const alreadySet = goals.some(g => g.metric === 'body_weight_kg' && g.status === 'active')
              if (!profileId || alreadySet) return null
              if (baseline == null) {
                return (
                  <p className="text-xs text-muted-foreground">
                    Log a weigh-in first — a goal weight needs a starting point to measure from.
                  </p>
                )
              }
              return (
                <GoalWeightSetter
                  profileId={profileId}
                  baselineKg={baseline}
                  onSet={async () => { await reload(); await onMemoryChanged() }}
                />
              )
            })()}
            {goals.map(g => {
              const progress = profileId ? computeGoalProgress(g, profileId, latestWeightKg ?? null) : { current: null, percent: null }
              return (
                <div key={g.id} className="rounded-md border p-2.5 space-y-1">
                  {editingId === g.id ? (
                    <div className="flex items-center gap-2.5">
                      <Input value={editValue} onChange={e => setEditValue(e.target.value)} className="h-11 text-sm" />
                      <Button size="icon" variant="ghost" className="hit-slop-44 size-7" onClick={() => saveGoalEdit(g.id)} aria-label="Save this goal"><Check className="size-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="hit-slop-44 size-7" onClick={cancelEdit} aria-label="Cancel editing"><X className="size-3.5" /></Button>
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium">{g.display_text}</span>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <Button size="icon" variant="ghost" className="hit-slop-44 size-6" onClick={() => startEdit(g.id, g.display_text)} aria-label={`Edit goal: ${g.display_text}`}><Pencil className="size-3" /></Button>
                        <Button
                          size="icon" variant="ghost"
                          className={armedDeleteKey === `goal:${g.id}` ? 'hit-slop-44 size-6 bg-destructive text-destructive-foreground' : 'hit-slop-44 size-6 text-destructive'}
                          onClick={() => requestDelete(`goal:${g.id}`, () => deleteGoal(g.id))}
                          aria-label={armedDeleteKey === `goal:${g.id}` ? 'Tap again to permanently delete this goal' : 'Delete goal'}
                        ><Trash2 className="size-3" /></Button>
                      </div>
                    </div>
                  )}
                  {g.status === 'needs_baseline' && <EffectLine text="Waiting on a baseline before this can be tracked" />}
                  {g.trackable === 'directional' && <EffectLine text="Directional — biases your plan, never reported as a tracked percentage" />}
                  {g.trackable === 'measurable' && g.status === 'active' && (
                    <div className="text-[0.6875rem] text-muted-foreground">
                      {progress.current != null
                        ? `Current: ${progress.current} · Target: ${g.target_value} · ${progress.percent}% there`
                        : `Baseline: ${g.baseline_value} · Target: ${g.target_value} · current not yet known`}
                    </div>
                  )}
                  <ProvenanceBadge source={g.source} createdAt={g.created_at} />
                </div>
              )
            })}
            <Separator className="my-2" />
          </div>
        )}
        </div>
      )
      case 'healthCheck': return <SymptomsSection profile={profile} today={getLocalDateString(getAppNow(profileId))} walksAhead={gpWalksAhead} onSave={saveHealthAnswers} />
      case 'trainingNow': return <TrainingNowSection profile={profile} onSave={saveHealthAnswers} />
      case 'injuries': return (
        <>
        {/* INJURIES MOVED HERE, 6 Sep 2026. It sat between the training
            settings and the dietary ones, which put "my shoulder hurts"
            among the dropdowns. It belongs with the things the Personal
            TrAIner works around and remembers — the handoff's own grouping,
            and the honest one. The picker itself is untouched. */}
        {/* Injuries — a picker, for the same reason the dietary restrictions
            above are one. Audit §2.2: this was free text, and the plan engine
            only understands eight exact codes, so twelve of fourteen ordinary
            entries were stored, shown back, and changed nothing. "Lower back"
            — the field's own placeholder — was one of them. */}
        <div className="space-y-2">
          <h3 className="ds-label">Injuries</h3>
          <div className="space-y-2.5 text-sm">
            <p className="text-[0.6875rem] leading-snug text-muted-foreground">Areas to work around. Picking one changes which exercises your plan gives you.</p>
            {/* WHAT IS BEING EASED OFF RIGHT NOW (M25). A temporary change is
                deliberately not one of the toggles below — it ends on its own
                and must never become a lasting injury — so until 9 Oct 2026 it
                was shown nowhere, and this is where the tester looked. */}
            <ActiveAdaptationLines
              adaptations={activeAdaptations ?? []}
              profileId={profileId}
              endingId={endingAdaptationId}
              onEnd={onEndAdaptation}
              className="space-y-2"
            />
            <ToggleGroup
              type="multiple"
              value={injuryCodes}
              onValueChange={(next: string[]) => savePatch({ injuries: [...next, ...unrecognisedInjuries] })}
              // SEPARATE PILLS, not a joined bar: with no spacing the shared control squares every corner but the ends.
              spacing={1.5}
              className="flex flex-wrap justify-start gap-1.5"
            >
              {INJURY_OPTIONS.map(o => (
                <ToggleGroupItem
                  key={o.value}
                  value={o.value}
                  className="h-11 rounded-full border px-3 text-[0.6875rem] data-[state=on]:border-primary data-[state=on]:text-primary-text"
                >
                  {o.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            {isPregnant(profile) && injuryCodes.includes('hips') && (
              <p className="text-[0.6875rem] leading-snug text-muted-foreground" data-testid="profile-pelvic-pregnancy">{PELVIC_PREGNANCY_LINE}</p>
            )}
            <OtherInjury
              pregnant={isPregnant(profile)}
              onTick={(code) => savePatch({ injuries: [...injuryCodes.filter(c => c !== code), code, ...unrecognisedInjuries] })}
              onSave={(text) => savePatch({ injuries: [...injuryCodes, ...unrecognisedInjuries.filter(u => u.toLowerCase() !== text.toLowerCase()), text] })}
            />
            {unrecognisedInjuries.length > 0 && (
              /* Kept, not deleted. These were typed when the field was free
                 text; they never changed the plan, and quietly removing them
                 would be the same silent discarding this fix is about. Said
                 plainly, with a way to clear each one. */
              <div className="space-y-1.5 pt-2" style={{ borderTop: '1px solid var(--hairline)' }}>
                <p className="text-[0.6875rem] leading-snug text-muted-foreground">
                  These are saved but don't change your plan — the app can only work around the areas above. Tell your Personal TrAIner in Chat about anything else.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {unrecognisedInjuries.map((v: string) => (
                    <span key={v} className="inline-flex items-center gap-1 rounded-full border border-dashed px-2.5 py-1 text-[0.6875rem] text-muted-foreground">
                      {v}
                      <button
                        type="button"
                        aria-label={`Remove ${v}`}
                        className="hit-slop-44 text-muted-foreground hover:text-foreground"
                        onClick={() => savePatch({ injuries: [...injuryCodes, ...unrecognisedInjuries.filter((u: string) => u !== v)] })}
                      >
                        <X className="size-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        {/* WHAT A DOCTOR HAS SAID TO WATCH (his ruling 14 Nov 2026, "Fold into injuries"; health-conditions.ts): the same
            five taps as setup's injuries card, kept apart from the joints above. A change offers the rebuild. */}
        <div className="space-y-2 pt-3" data-testid="profile-health-conditions">
          <h3 className="ds-label">What a doctor has said to watch</h3>
          <div className="flex flex-wrap gap-1.5">
            {HEALTH_CONDITION_OPTIONS.map(o => {
              const on = healthConditionsOf(profile).includes(o.value)
              return (
                <button
                  key={o.value}
                  type="button"
                  aria-pressed={on}
                  data-health={o.value}
                  className="h-11 rounded-full border px-3 text-[0.6875rem]"
                  style={{ borderColor: on ? 'var(--primary)' : 'var(--border)', color: on ? 'var(--primary-text)' : 'var(--foreground)' }}
                  onClick={() => {
                    const current = healthConditionsOf(profile)
                    savePatch({ health_conditions: on ? current.filter(c => c !== o.value) : [...current, o.value] })
                  }}
                >{o.label}</button>
              )
            })}
          </div>
          {/* THE DUE DATE (his ruling 15 Nov 2026, "Ask due date"): optional; the app works out the weeks from it. */}
          {isPregnant(profile) && (
            <label className="flex flex-col gap-1 pt-1 text-[0.6875rem] text-muted-foreground" data-testid="profile-due-date">
              <span>Due date (optional): from 28 weeks the effort stays one notch lower and the weights hold.</span>
              <input
                type="date"
                className="h-11 rounded-xl bg-[color:var(--surface-raised)] px-3 text-sm text-foreground"
                value={profile.due_date ?? ''}
                min={getLocalDateString(new Date(new Date(getAppNow(profileId)).setHours(12, 0, 0, 0) + 86_400_000))}
                max={getLocalDateString(new Date(new Date(getAppNow(profileId)).setHours(12, 0, 0, 0) + 42 * 7 * 86_400_000))}
                onChange={e => savePatch({ due_date: e.target.value || null })}
                aria-label="Due date"
              />
              {(() => { const w = pregnancyWeeksOn(profile.due_date ?? null, getLocalDateString(getAppNow(profileId))); return w != null ? <span data-testid="profile-pregnancy-weeks">About {w} weeks</span> : null })()}
              {/* ASKED, NEVER REQUIRED (his ruling 4 Dec 2026, "Assume later stage"): with no date, exercise choice assumes past 28 weeks. */}
              {!profile.due_date && <span className="text-foreground/90" data-testid="profile-due-date-ask">{DUE_DATE_ASK}</span>}
            </label>
          )}
          {hasHealthCondition(profile) && (
            <p className="text-[0.6875rem] leading-snug text-muted-foreground" data-testid="profile-health-line">
              {healthConditionLine(healthConditionsOf(profile))}
            </p>
          )}
        </div>
        </>
      )
      case 'schedule': return (
        <div className="space-y-3 text-sm">
            <div className="space-y-1">
              <span className="text-muted-foreground">Training days</span>
              <TrainingDaysEditor days={daysDraft ?? profile.training_days} onSave={v => changeDaysDraft(sameDayList(v, profile.training_days ?? []) ? null : v)} />
              {daysDraft && (
                <Button type="button" className="h-11 w-full" data-testid="days-save" onClick={commitDays}>Save days</Button>
              )}
            </div>
            {/* OTHER TRAINING — a second sport on a standing weekly schedule.
                Written by the coach (propose_concurrent_activity) and shown
                here so a stored activity is never invisible until someone
                asks about it. Adding stays chat-only: the coach is the
                surface that can ask which evenings. Removing is here, through
                the same armed delete every other row uses, and goes through
                savePatch so the plan-invalidation offer fires — the week was
                built AROUND this, so taking it away is a reason to rebuild. */}
            <div className="space-y-1">
              <span className="text-muted-foreground">Other training</span>
              {(profile.concurrent_activities ?? []).length === 0 ? (
                <p className="text-[0.6875rem] leading-snug text-muted-foreground">None yet. Add one below, or tell your Personal TrAIner in chat ("I also do Muay Thai on Tuesday and Thursday evenings").</p>
              ) : (
                <div className="flex flex-wrap gap-x-2.5 gap-y-2.5">
                  {(profile.concurrent_activities ?? []).map(a => {
                    const key = `activity:${a.name}`
                    return (
                      <Badge key={key} variant="secondary" className="text-[0.625rem] gap-1 pr-1">
                        {describeActivity(a)}
                        <button
                          type="button"
                          onClick={() => requestDelete(key, async () => { savePatch({ concurrent_activities: (profile.concurrent_activities ?? []).filter(x => x.name !== a.name) }) })}
                          aria-label={armedDeleteKey === key ? `Tap again to remove ${a.name}` : `Remove ${a.name}`}
                          className={`hit-slop-44 ${armedDeleteKey === key ? 'text-destructive' : ''}`}
                        >
                          <X className="size-2.5" />
                        </button>
                      </Badge>
                    )
                  })}
                </div>
              )}
            </div>
            {/* ADD ANOTHER SPORT ON THE SCREEN (the testers' report, 4 Dec 2026, a parity gap: it was chat-only, so with the
                coach down there was no way). The coach's own shape (concurrent-activity.ts activityFromForm), saved through
                savePatch like the removal above, so the same rebuild offer follows. */}
            <AddSportForm onSave={activity => savePatch({ concurrent_activities: withActivity(profile.concurrent_activities, activity) })} />
            <Row label="Session length"><EditableSelectField value={profile.session_duration_preference} options={DURATION_OPTIONS} onSave={v => savePatch({ session_duration_preference: v })} /></Row>
        </div>
      )
      case 'equipment': return (
        <div className="text-sm">
            <Row label="Equipment"><EditableSelectField value={profile.equipment_access ?? ''} options={EQUIPMENT_OPTIONS} onSave={v => savePatch({ equipment_access: v as EquipmentAccess })} /></Row>
            {/* THE KIT AS TICKS (Ashley, 9 Oct 2026: "Remember what they say").
                Right under the choice it refines, because the choice is what
                the ticks start from. Every change is shown before it is saved. */}
            {kit && profile.equipment_access && <KitTicks profile={profile} kit={kit} />}
            {/* WHAT YOU CAN LIFT — added 13 Sep 2026, beside Equipment
                because that is the field that decides whether these apply at
                all, and because they are the same kind of fact: what this
                person's training actually has available.

                NOT A FIFTH GROUP, though the first attempt made one.
                test:profile-groups pins exactly four, and it is right to:
                the design handoff's answer to "eight headings and every
                editor open at once" was four named groups, and a fifth for
                three rows would start the drift back. The gate blocked a
                change that should have fitted the design instead of bending
                it.

                These three were collected at setup and then locked — no way
                to see them, no way to correct them. They are not preferences:
                `statedCeilingKg` treats any number it finds as a HARD CLAMP
                on every prescribed weight (load-prescription.ts:818), so a
                wrong one quietly holds every session below what she can
                actually do, and she had no way to say so.

                ONLY FOR A TRAINEE WHOSE KIT IS LIMITED. `assembleProfile`
                discards all three for a full-gym answer
                (onboarding-slots.ts:1138) — "a FULL-GYM ANSWER DISCARDS
                THEM… writing it anyway would clamp a gym trainee to a home
                number for sixteen weeks". Offering the rows to a gym trainee
                would be a control that must not take effect. */}
            {profile.equipment_access !== 'full_gym' && (
              <div data-testid="stated-ceilings">
                <Row label="Heaviest dumbbell (per hand)">
                  <EditableTextField
                    value={profile.max_dumbbell_kg ?? undefined}
                    unit="kg" min={1} max={100}
                    onSave={n => savePatch({ max_dumbbell_kg: n, load_ceilings_declined: false })}
                  />
                </Row>
                <Row label="Heaviest single weight">
                  <EditableTextField
                    value={profile.max_single_implement_kg ?? undefined}
                    unit="kg" min={1} max={100}
                    onSave={n => savePatch({ max_single_implement_kg: n, load_ceilings_declined: false })}
                  />
                </Row>
                <Row label="What your backpack holds">
                  <EditableTextField
                    value={profile.max_improvised_kg ?? undefined}
                    unit="kg" min={1} max={60}
                    onSave={n => savePatch({ max_improvised_kg: n, load_ceilings_declined: false })}
                  />
                </Row>
                {/* A DECLINE IS A VALUE, NOT AN ABSENCE — the reason
                    load_ceilings_declined is its own column. Reversible from
                    here, because "I'm not sure" stops the app asking and
                    somebody who later finds out needs a way back in. */}
                {/* Only when nothing IS capped (runs 3-4, LOW): it showed under a
                    filled-in 24 kg dumbbell. */}
                {profile.load_ceilings_declined && profile.max_dumbbell_kg == null && profile.max_single_implement_kg == null && profile.max_improvised_kg == null && (
                  <p className="pt-1 text-xs text-muted-foreground" data-testid="ceilings-declined">
                    You said you weren't sure what these weigh, so nothing is capped. Fill any of them
                    in and I'll use it.
                  </p>
                )}
              </div>
            )}
        </div>
      )
      case 'lifts': return (
        <div className="text-sm">
            {/* THE THREE KNOWN LIFTS — the last setup answers that could never
                be corrected. Added 14 Sep 2026 on Ashley's ruling: "rebuild
                only when it matters".
                ONLY SHOWN WHEN THEY WERE ASKED. Onboarding asks these of
                someone skipping the calibration week, or keeps whatever was
                volunteered. Rendering three empty boxes to somebody who was
                never asked would be a control that cannot take effect — the
                same rule the weight caps above follow for a full-gym profile. */}
            {(profile.skip_calibration_week || knownLiftsAnswered) && (
              <div data-testid="known-lifts" className="space-y-1">
                <Row label={WORKING_WEIGHT_LIFTS.knownSquatKg}>
                  <EditableTextField
                    value={profile.known_squat_kg ?? undefined}
                    unit="kg" min={20} max={400}
                    onSave={n => savePatch({ known_squat_kg: n })}
                  />
                </Row>
                <Row label={WORKING_WEIGHT_LIFTS.knownBenchKg}>
                  <EditableTextField
                    value={profile.known_bench_kg ?? undefined}
                    unit="kg" min={20} max={300}
                    onSave={n => savePatch({ known_bench_kg: n })}
                  />
                </Row>
                <Row label={WORKING_WEIGHT_LIFTS.knownDeadliftKg}>
                  <EditableTextField
                    value={profile.known_deadlift_kg ?? undefined}
                    unit="kg" min={20} max={500}
                    onSave={n => savePatch({ known_deadlift_kg: n })}
                  />
                </Row>
                {/* HER RULING'S OTHER HALF, and it has to be on the screen or
                    the app is silently doing nothing. After a calibration week
                    the plan is anchored to what was actually lifted, so these
                    numbers are a record and correcting one changes no weight.
                    Saying so is the difference between "nothing happened" and
                    "nothing happened, and here is why". */}
                {/* WHAT THE NUMBER IS (his report, 11 Nov 2026): the same words setup asks in. */}
                <p className="pt-1 text-xs text-muted-foreground" data-testid="known-lifts-meaning">{workingWeightProfileNote()}</p>
                {!profile.skip_calibration_week && (
                  <p className="pt-1 text-xs text-muted-foreground" data-testid="known-lifts-record-only">
                    Your plan follows what you've actually lifted since your first week, so correcting
                    one of these updates the record and changes no weights.
                  </p>
                )}
              </div>
            )}
        </div>
      )
      case 'style': return (
        <div className="space-y-3 text-sm">
            <Row label="Style"><EditableSelectField value={profile.training_style ?? ''} options={styleOptionsFor(profile.training_style)} onSave={v => savePatch({ training_style: v as TrainingStyle })} /></Row>
            <Row label="Recovery capacity"><EditableSelectField value={profile.recovery_capacity} options={RECOVERY_OPTIONS} onSave={v => savePatch({ recovery_capacity: v })} /></Row>
            <Row label="Conditioning"><EditableSelectField value={profile.conditioning_preference} options={CONDITIONING_PREF_OPTIONS} onSave={v => savePatch({ conditioning_preference: v })} /></Row>
        </div>
      )
      // DAILY ACTIVITY (4 Dec 2026, his "Build as recommended"): activity level and the steps goal set calories and
      // Home's steps ring, not training, so they left "Style & recovery" for a row of their own under Body & goals.
      case 'activity': return (
        <div className="space-y-3 text-sm">
            <Row label="Activity level"><EditableSelectField value={profile.activity_level} options={ACTIVITY_OPTIONS} onSave={v => savePatch({ activity_level: v })} /></Row>
            {/* Directly under Activity level, because that is what it
                overrides. The placeholder shows the band that activity level
                produces, so leaving it alone is visibly a choice rather than
                an empty field — and someone who types the same number is not
                changing anything they weren't already getting. */}
            <Row label="Daily steps">
              <EditableTextField
                value={profile.daily_step_target ?? undefined}
                unit="steps"
                min={STEP_TARGET_MIN}
                max={STEP_TARGET_MAX}
                placeholder={`${derivedStepsTargetFor(profile.activity_level).toLocaleString()}`}
                onSave={n => savePatch({ daily_step_target: n })}
              />
            </Row>
        </div>
      )
      case 'exavoid': return (
        <div className="space-y-3 text-sm">
            {/* EXERCISES TO AVOID — the same control, the other side of the
                app. These become the same user_facts rows a "never give me
                burpees" chat turn produces, so the coach and the screen are
                writing to one place rather than two. */}
            <div className="space-y-1.5">
              <span className="text-muted-foreground">Exercises to avoid</span>
              <p className="text-[0.6875rem] leading-snug text-muted-foreground">Anything you'd rather never see in a session.</p>
              <EditableTagList values={exerciseDislikeValues} onSave={saveDislikedExercises} placeholder="e.g. burpees" resetKey={exerciseAvoidReset} inputTestId="exercise-avoid-input" />
              {planBan && avoidBanTarget && (
                <Suspense fallback={null}>
                  <BanExerciseSheet
                    exerciseName={avoidBanTarget}
                    mesocycle={planBan.mesocycle}
                    loadGuard={planBan.loadGuard}
                    onConfirm={planBan.ban}
                    onClose={() => { setAvoidBanTarget(null); void reload().then(() => onMemoryChanged()) }}
                  />
                </Suspense>
              )}
              {exerciseAvoidAsk && (
                <div className="space-y-2 pt-1" data-testid="exercise-avoid-ask" role="status">
                  <p className="text-xs leading-snug">{exerciseAvoidAsk.candidates.length > 0 ? `Which "${exerciseAvoidAsk.typed}" do you mean?` : exerciseAvoidAsk.reason}</p>
                  {exerciseAvoidAsk.candidates.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {exerciseAvoidAsk.candidates.map(name => (
                        <Button key={name} size="sm" variant="outline" className="min-h-11 text-xs" data-testid="exercise-avoid-choice" onClick={() => void pickExerciseDislike(exerciseAvoidAsk.typed, name)}>
                          {name}
                        </Button>
                      ))}
                      <Button size="sm" variant="ghost" className="min-h-11 text-xs" onClick={() => setExerciseAvoidAsk(null)}>Never mind</Button>
                    </div>
                  )}
                </div>
              )}
            </div>
        </div>
      )
      case 'allergies': return (
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <AllergiesEditor allergies={allergiesOf(profile)} onChange={next => savePatch({ allergies: next })} />
        </Suspense>
      )
      case 'diet': return (
        <div className="space-y-3 text-sm">
            {/* Dietary-safety round 2 — the two lanes are now visibly
                different things, and only the canonical one is pickable.
                This was free text before, which let a user type an
                unenforceable value ("shellfish") that looked saved and did
                nothing. Copy explains the difference in strength without a
                word about tags or the food database. */}
            <div ref={dietaryRef} className="space-y-1.5">
              <span className="text-muted-foreground">Dietary restrictions</span>
              <p className="text-[0.6875rem] leading-snug text-muted-foreground">Diets and allergies the app enforces when building your meals.</p>
              <ToggleGroup
                type="multiple"
                value={profile.dietary_preferences}
                onValueChange={(next: string[]) => savePatch({ dietary_preferences: next })}
                spacing={1.5}
                className="flex flex-wrap justify-start gap-1.5"
              >
                {DIETARY_OPTIONS.map(o => (
                  <ToggleGroupItem
                    key={o.value}
                    value={o.value}
                    className="h-11 rounded-full border px-3 text-[0.6875rem] data-[state=on]:border-primary data-[state=on]:text-primary-text"
                  >
                    {o.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
              {/* THE SAME SENTENCE AS SETUP, FROM THE SAME PHRASEBOOK — Ashley
                  ruled it onto the setup screen (20 Sep 2026) and this is the
                  other place the choice is made. Saying it once at setup and
                  going silent when somebody turns Keto on here would leave the
                  app honest only to people who chose it on day one. */}
              {dietTargetCaveat(profile.dietary_preferences ?? []) && (
                <p data-testid="diet-target-caveat" className="text-[0.6875rem] leading-snug text-muted-foreground">
                  {dietTargetCaveat(profile.dietary_preferences ?? [])}
                </p>
              )}
            </div>
            {/* Honesty-copy round — applies to BOTH fields above (the
                canonical picker's tag-based checks AND the free-text
                avoid-list's literal name match, which has its own blind spot:
                no synonym expansion, so "sesame" doesn't catch "tahini").
                Deliberately placed after both, with a hairline rule, rather
                than nested inside the picker's own div — nested there it read
                as belonging only to the ToggleGroup, at the same space-y-3 gap
                as every other unrelated field in this card, which risked
                being misread as "the avoid-list doesn't have this limitation." */}
            <p className="pt-2 text-[0.6875rem] leading-snug text-muted-foreground" style={{ borderTop: '1px solid var(--hairline)' }}>
              These filters check ingredients we recognise. We can't check brands,
              preparation, or cross-contamination. If you have a food allergy,
              always check ingredients yourself.
            </p>
        </div>
      )
      case 'likes': return (
        <div className="space-y-3 text-sm">
            {/* BEFORE "Foods to avoid", not after: beside it, as her ruling asked,
                without splitting the two avoid lists, which sit together on purpose. */}
            <div className="space-y-1.5" data-testid="profile-food-likes">
              <span className="text-muted-foreground">Foods and meals I like</span>
              <p className="text-[0.6875rem] leading-snug text-muted-foreground">New meals are made with these in mind, and they're favoured when each day's meals are picked. They never override what you avoid.</p>
              <EditableTagList values={foodLikeValues} onSave={saveLikedFoods} placeholder="e.g. salmon, curry" foodSide="like" inputTestId="food-like-input" />
              {likeRefusal && <p role="alert" data-testid="profile-like-refused" className="text-[0.6875rem] leading-snug text-[color:var(--role-warn-text)]">{likeRefusal}</p>}
              {heartedMeals.length > 0 && (
                <div className="space-y-1 pt-1" data-testid="profile-hearted-meals">
                  <p className="text-[0.6875rem] leading-snug text-muted-foreground">Meals you've hearted count too:</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {heartedMeals.map(name => (
                      <li key={name} className="flex items-center gap-1 rounded-full bg-[color:var(--surface-raised)] py-1 pl-2.5 pr-1 text-xs" data-hearted-meal={name} data-clashes={clashingHearts.has(name) ? 'yes' : 'no'}>
                        <Heart className={`size-3 fill-current ${clashingHearts.has(name) ? 'text-muted-foreground' : 'text-primary'}`} aria-hidden />
                        <span className={clashingHearts.has(name) ? 'text-muted-foreground line-through' : undefined}>{name}</span>
                        <button
                          type="button"
                          onClick={() => void unheart(name)}
                          aria-label={`Remove ${name} from your hearted meals`}
                          className="hit-slop-44 flex size-5 items-center justify-center rounded-full text-muted-foreground"
                        >
                          <X className="size-3" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                  {clashingHearts.size > 0 && (
                    <p data-testid="profile-hearts-clash" className="text-[0.6875rem] leading-snug text-[color:var(--role-warn-text)]">
                      {[...clashingHearts].join(', ')} {clashingHearts.size === 1 ? 'clashes' : 'clash'} with what you avoid, so {clashingHearts.size === 1 ? "it isn't" : "they aren't"} served. {clashingHearts.size === 1 ? 'It comes' : 'They come'} back if that changes.
                    </p>
                  )}
                </div>
              )}
              {/* Outside the list, so a read that failed before anything was
                  shown still says so rather than looking like no hearts. */}
              {heartError && <p className="text-[0.6875rem] text-[color:var(--role-warn-text)]">{heartError}</p>}
            </div>
            {/* His own meals: under what he likes, because both are "what I already eat". */}
            <div ref={myMealsRef}><MyMealsSection source={myMeals ?? null} /></div>
        </div>
      )
      case 'avoid': return (
        <div className="space-y-3 text-sm">
            <div className="space-y-1.5">
              <span className="text-muted-foreground">Foods to avoid</span>
              <p className="text-[0.6875rem] leading-snug text-muted-foreground">Anything else you'd rather not see. Matched by name.</p>
              <EditableTagList values={hardFoodDislikeValues} onSave={saveDislikedFoods} placeholder="e.g. mushrooms" foodSide="avoid" inputTestId="food-avoid-input" />
              {avoidTookLike && <p role="status" data-testid="profile-avoid-took-like" className="text-[0.6875rem] leading-snug text-muted-foreground">{avoidTookLike}</p>}
            </div>
            {/* Honesty-copy round — applies to BOTH fields above (the
                canonical picker's tag-based checks AND the free-text
                avoid-list's literal name match, which has its own blind spot:
                no synonym expansion, so "sesame" doesn't catch "tahini").
                Deliberately placed after both, with a hairline rule, rather
                than nested inside the picker's own div — nested there it read
                as belonging only to the ToggleGroup, at the same space-y-3 gap
                as every other unrelated field in this card, which risked
                being misread as "the avoid-list doesn't have this limitation." */}
            <p className="pt-2 text-[0.6875rem] leading-snug text-muted-foreground" style={{ borderTop: '1px solid var(--hairline)' }}>
              These filters check ingredients we recognise. We can't check brands,
              preparation, or cross-contamination. If you have a food allergy,
              always check ingredients yourself.
            </p>
        </div>
      )
      case 'water': return (
        <div className="space-y-3 text-sm" data-testid="profile-water-unit">
          <p className="text-muted-foreground">The unit Nutrition&rsquo;s &ldquo;+ Water&rdquo; logs in, one tap at a time. A cup and a glass are 250 ml; fl oz is the UK size (28 ml).</p>
          <div className="flex gap-1 rounded-full p-1" style={{ background: 'var(--surface-base)', border: '1px solid var(--hairline)' }} role="radiogroup" aria-label="Water unit">
            {WATER_UNITS.map(u => (
              <button key={u} type="button" role="radio" aria-checked={waterUnit === u} onClick={() => setWaterUnit(u)} data-profile-water-unit={u}
                className="flex h-11 min-w-0 flex-1 items-center justify-center rounded-full text-[0.8125rem] font-semibold"
                style={waterUnit === u ? { background: 'color-mix(in oklab, var(--chart-3) 30%, transparent)', color: 'var(--chart-3)' } : { color: 'var(--text-tertiary)' }}>
                {WATER_UNIT_LABEL[u]}
              </button>
            ))}
          </div>
          <p className="text-muted-foreground">One tap adds {quickWaterChips(waterUnit).map(c => c.label.replace(/^\+/, '')).join(' or ')}.</p>
        </div>
      )
      case 'meals': return (
        <div className="space-y-3 text-sm">
            <div className="space-y-1">
              <span className="text-muted-foreground">Favorite cuisines</span>
              <EditableTagList values={profile.favorite_cuisines ?? []} onSave={v => savePatch({ favorite_cuisines: v })} placeholder={`e.g. ${FAVORITE_CUISINE_OPTIONS[0]?.label ?? 'Italian'}`} />
            </div>
            <Row label="Cooking time"><EditableSelectField value={profile.cooking_time_preference ?? 'moderate'} options={COOKING_TIME_OPTIONS} onSave={v => savePatch({ cooking_time_preference: v })} /></Row>
            <Row label="Meals per day"><EditableSelectField value={profile.meals_per_day ?? 3} options={MEALS_PER_DAY_OPTIONS} onSave={v => savePatch({ meals_per_day: v })} /></Row>
            <Row label="Include snacks">
              <Button size="sm" variant={profile.include_snacks ? 'default' : 'outline'} className="h-11 text-xs" onClick={() => savePatch({ include_snacks: !profile.include_snacks })}>
                {profile.include_snacks ? 'Yes' : 'No'}
              </Button>
            </Row>
            {/* COOK ONCE, EAT TWICE. On by default (Ashley, 19 Sep 2026), so an
                absent value reads as Yes rather than as off — the same
                convention include_snacks uses one row above. Turning it off
                frees lunch to be its own dish again from the next day. */}
            <Row label="Batch cook lunches">
              <Button size="sm" variant={(profile.batch_cooking ?? true) ? 'default' : 'outline'} className="h-11 text-xs" onClick={() => savePatch({ batch_cooking: !(profile.batch_cooking ?? true) })}>
                {(profile.batch_cooking ?? true) ? 'Yes' : 'No'}
              </Button>
            </Row>
            {/* HOW MUCH HE IS HAPPY TO REPEAT (his 13 Nov 2026 strategy, slice 4e). Read by the day search's variety
                keys only, never past the day's targets. */}
            <Row label="Meal variety"><EditableSelectField value={profile.meal_variety ?? 'variety'} options={MEAL_VARIETY_OPTIONS} onSave={v => savePatch({ meal_variety: v as 'variety' | 'some' | 'same' })} /></Row>
            {/* MEALS COOKED FOR HIM ELSEWHERE (Ashley, 11 Nov 2026). Saved before it is believed, on its own road:
                a tap that did not save is put back and says so (saveMealsElsewhere), never the quiet savePatch. */}
            <MealsElsewhereSection
              answer={profile.meals_elsewhere}
              mealsPerDay={profile.meals_per_day}
              includeSnacks={profile.include_snacks}
              skipBreakfast={skipsBreakfast(profile)}
              onSave={async next => {
                if (!profileId) throw new Error('no profile')
                const result = await saveMealsElsewhere(profileId, next)
                if (result === 'saved') onProfileChanged({ meals_elsewhere: next })
                return result
              }}
            />
            {/* WHICH DAY SHE SHOPS — design handoff 2d. The Home card is
                driven by it, and a card that appears on a day the app chose
                for her with no way to move it is the app being confidently
                wrong on the screen she opens first. Local, like the theme:
                see shop-day-store for why it is not a profile column.
                "Work it out for me" is a real option, not a null hiding as
                one — it is the derived default, and it moves with the plan. */}
            <Row label="Shopping day">
              <EditableSelectField
                value={shopDayChoice}
                options={SHOP_DAY_OPTIONS(exercisePlan)}
                onSave={v => { setShopDay(v === 'auto' ? null : v as DayName); setShopDayChoice(v as string) }}
              />
            </Row>
            <Row label="Breakfast style"><EditableSelectField value={profile.breakfast_style ?? 'cooked'} options={BREAKFAST_STYLE_OPTIONS} onSave={v => savePatch({ breakfast_style: v })} /></Row>
        </div>
      )
      // CALORIES & MACROS (4 Dec 2026): the "Show numbers" switch was inside Meals & shopping, where nobody looking
      // for it would look. Its own row in Food, its state on the row.
      case 'numbers': return (
        <div className="space-y-3 text-sm">
            {/* THE STARTER TIER (slice 4b): off hides calories and macros on Nutrition and Home. */}
            <Row label="Show numbers">
              <Button size="sm" variant={profile.show_numbers !== false ? 'default' : 'outline'} className="h-11 text-xs" data-testid="profile-show-numbers"
                onClick={() => savePatch({ show_numbers: profile.show_numbers === false })}>
                {profile.show_numbers !== false ? 'Yes' : 'No'}
              </Button>
            </Row>
            <p className="text-xs text-muted-foreground">Off hides calories, macros and their rings on Nutrition and Home. Your plan is still built to them.</p>
            <p className="text-xs text-muted-foreground" data-testid="profile-targets-where">Your targets, and how they are set, are on Nutrition, under Targets &amp; plan settings.</p>
        </div>
      )
      case 'tone': return (
        <>
        {/* REPLY SPEED IS NOT A REMEMBERED FACT. It lived inside the
            `contextFacts.length > 0` branch below, so a trainee the coach had
            never stored a note about could not reach it at all — a preference
            control that appeared only once something unrelated existed.
            Hoisted out; the notes keep their own conditional block. */}
        <div className="space-y-2">
          <div>
            <p className="text-sm font-medium">Chat reveal speed</p>
            <p className="mt-0.5 text-xs text-muted-foreground">How fast your Personal TrAIner's replies type out </p>
            <div className="mt-3 flex gap-[3px] rounded-xl bg-background p-[3px]">
              {(['off', 'slow', 'normal', 'fast'] as const).map(level => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={revealSpeed === level}
                  onClick={() => onRevealSpeedChange(level)}
                  className={`hit-slop-44 h-[38px] flex-1 rounded-[9px] text-[0.8125rem] capitalize transition-colors ${
                    revealSpeed === level
                      ? 'font-semibold text-[color:var(--primary-foreground)] glow-mint-box'
                      : 'text-muted-foreground'
                  }`}
                  style={revealSpeed === level ? { background: 'linear-gradient(180deg, color-mix(in oklab, var(--primary) 84%, white), var(--primary-2))' } : undefined}
                >
                  {level === 'off' ? 'Instant' : level}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[0.71875rem] leading-[1.5] text-muted-foreground/80">
              Reduced-motion system settings always show replies instantly, regardless of this choice.
            </p>
          </div>
        </div>
        </>
      )
      case 'remembers': return (
        <div className="space-y-4">
        {profileId && <AddMemoryBox profileId={profileId} onSaved={async () => { await reload(); await onMemoryChanged() }} />}
        {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
        {grouped.length > 0 && (
          <div ref={factsRef} className="space-y-4">
            {grouped.map(({ kind, items }) => (
              <div key={kind} className="space-y-2">
                <h3 className="ds-label">{FACT_KIND_LABEL[kind]}</h3>
                {items.map(f => (
                  <div key={f.id} className="rounded-md border p-2.5 space-y-1">
                    {editingId === f.id ? (
                      <div className="flex items-center gap-2.5">
                        <Input value={editValue} onChange={e => setEditValue(e.target.value)} className="h-11 text-sm" />
                        <Button size="icon" variant="ghost" className="hit-slop-44 size-7" onClick={() => saveFactEdit(f.id)} aria-label="Save this note"><Check className="size-3.5" /></Button>
                        <Button size="icon" variant="ghost" className="hit-slop-44 size-7" onClick={cancelEdit} aria-label="Cancel editing"><X className="size-3.5" /></Button>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-medium" data-testid="fact-text">{factText(f)}</span>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {/* No "hard" / "soft" pill: the line under the note says what it does, in words. */}
                          <Button size="icon" variant="ghost" className="hit-slop-44 size-6" onClick={() => startEdit(f.id, factText(f))} aria-label={`Edit note: ${factText(f)}`}><Pencil className="size-3" /></Button>
                          <Button
                            size="icon" variant="ghost"
                            className={armedDeleteKey === `fact:${f.id}` ? 'hit-slop-44 size-6 bg-destructive text-destructive-foreground' : 'hit-slop-44 size-6 text-destructive'}
                            onClick={() => requestDelete(`fact:${f.id}`, () => deleteFact(f.id))}
                            aria-label={armedDeleteKey === `fact:${f.id}` ? 'Tap again to permanently delete this fact' : 'Delete fact'}
                          ><Trash2 className="size-3" /></Button>
                        </div>
                      </div>
                    )}
                    <EffectLine text={factEffect(f)} />
                    <ProvenanceBadge source={f.source} createdAt={f.created_at} />
                  </div>
                ))}
              </div>
            ))}
            <Separator className="my-2" />
          </div>
        )}
        {contextFacts.length > 0 && (
          <div ref={contextRef} className="space-y-2">
            <h3 className="ds-label">Things it remembers about you</h3>
            {contextFacts.map(c => (
              <div key={c.id} className="rounded-md border p-2.5 space-y-1">
                {editingId === c.id ? (
                  <div className="flex items-center gap-2.5">
                    <Input value={editValue} onChange={e => setEditValue(e.target.value)} className="h-11 text-sm" />
                    <Button size="icon" variant="ghost" className="hit-slop-44 size-7" onClick={() => saveContextEdit(c.id)} aria-label="Save this note"><Check className="size-3.5" /></Button>
                    <Button size="icon" variant="ghost" className="hit-slop-44 size-7" onClick={cancelEdit} aria-label="Cancel editing"><X className="size-3.5" /></Button>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-medium">{c.display_text}</span>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <Button size="icon" variant="ghost" className="hit-slop-44 size-6" onClick={() => startEdit(c.id, c.display_text)} aria-label={`Edit note: ${c.display_text}`}><Pencil className="size-3" /></Button>
                      <Button
                        size="icon" variant="ghost"
                        className={armedDeleteKey === `context:${c.id}` ? 'hit-slop-44 size-6 bg-destructive text-destructive-foreground' : 'hit-slop-44 size-6 text-destructive'}
                        onClick={() => requestDelete(`context:${c.id}`, () => deleteContext(c.id))}
                        aria-label={armedDeleteKey === `context:${c.id}` ? 'Tap again to permanently delete this' : 'Delete'}
                      ><Trash2 className="size-3" /></Button>
                    </div>
                  </div>
                )}
                <EffectLine text="Shapes how your Personal TrAIner talks to you — never your plan" />
                <ProvenanceBadge source={c.source} createdAt={c.created_at} />
              </div>
            ))}
          </div>
        )}
        {!loading && goals.length === 0 && grouped.length === 0 && contextFacts.length === 0 && (
          <p className="text-sm text-muted-foreground">Nothing recorded yet — add something above, or say it in the chat and it'll show up here.</p>
        )}
        </div>
      )
      case 'appearance': return (
        <>
        <AppearanceSection appearance={appearance} />
        </>
      )
      case 'health': return (
        <>{healthPlatform && <Suspense fallback={null}><HealthStepsSection platform={healthPlatform} onChanged={setHealthOn} /></Suspense>}</>
      )
      // PHONE & WATCH (4 Dec 2026, his "Build as recommended"): the one "Steps from your phone" row hid heart rate, the
      // strap, watch workouts, sleep and the watch report. One row each now, the same sections, moved.
      case 'heart': return (
        <>{healthPlatform && <Suspense fallback={null}><HealthHeartSection platform={healthPlatform} /><HeartStrapSection /></Suspense>}</>
      )
      case 'watchdata': return (
        <>{healthPlatform && <Suspense fallback={null}><HealthWorkoutsSection platform={healthPlatform} /><HealthSleepSection platform={healthPlatform} /></Suspense>}</>
      )
      case 'watch': return (
        <>{healthPlatform && <Suspense fallback={null}><WatchAppSection platform={healthPlatform} /><HealthReportSection /></Suspense>}</>
      )
      case 'phoneapp': return (
        <Suspense fallback={null}><PhoneAppNeededSection /></Suspense>
      )
      // HIS SWITCH (10 Dec 2026, "know what zone you're in"): off by default, on this phone (heart-zones.ts).
      case 'zones': return (
        <Suspense fallback={null}><HeartZonesSection profile={profile} /></Suspense>
      )
      case 'pause': return (
        <>{pauseBlock()}</>
      )
      case 'testing': return (
        <>{profile.id && <TesterSection profileId={profile.id} since={profile.tester_since} onChanged={since => onProfileChanged({ tester_since: since })} />}</>
      )
      case 'account': return (
        <AccountSection status={account} onChanged={setAccount} onClose={() => setSheet(null)} />
      )
      case 'reminders': return (
        <>
        {profile.id && <Suspense fallback={null}><RemindersSection profileId={profile.id} onSummary={setRemindersValue} /></Suspense>}
        </>
      )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="inset-0 top-0 left-0 h-[100dvh] max-h-none w-full max-w-none translate-x-0 translate-y-0 rounded-none border-0 pt-[env(safe-area-inset-top,0px)] sm:max-w-none [&_[data-slot=dialog-body]]:content-start [&_[data-slot=dialog-body]]:gap-[22px] [&_[data-slot=dialog-body]]:px-[22px] [&_[data-slot=dialog-body]]:pt-0"
        data-profile-page
        // The page takes focus, not its first link: a tap on the gear drew a white box round "‹ Home".
        onOpenAutoFocus={e => { e.preventDefault(); (e.currentTarget as HTMLElement | null)?.focus() }}
        data-tour="profile"
        // A DIALOG RAISED ABOVE PROFILE IS NOT "OUTSIDE" IT (1 Nov 2026, whole-app test): the rebuild offer opens over
        // Profile from App, in its own portal, so tapping its "Leave it as it is" read here as a tap outside, and
        // Profile shut and dropped her on Home. A tap or focus inside another open dialog leaves Profile where it is.
        onInteractOutside={e => { const t = e.target as Element | null; if (t?.closest?.('[role="dialog"], [role="alertdialog"]')) e.preventDefault() }}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Profile</DialogTitle>
          <DialogDescription>Everything the app knows about you — correct or remove anything here.</DialogDescription>
        </DialogHeader>

        {/* THE TOP BAR (2d): back to where she came from. In a sheet it goes
            back to the page of rows, never straight out of Profile. */}
        <div className="-mb-2 flex h-[52px] items-center">
          <button
            type="button"
            className="hit-slop-44 text-[0.9375rem] text-muted-foreground"
            onClick={() => sheet ? setSheet(null) : onOpenChange(false)}
            data-profile-back
          >
            ‹ {sheet ? 'Profile' : backLabel}
          </button>
        </div>

        {saveError && (
          <InsightBanner tone="warning" className="items-start justify-between">
            <span>{saveError}</span>
            <button type="button" onClick={() => setSaveError(null)} className="shrink-0 text-xs font-semibold underline">
              Dismiss
            </button>
          </InsightBanner>
        )}

        {sheet ? (
          <div
            ref={sheetTopRef}
            className="space-y-4"
            data-profile-sheet={sheet}
            // A TESTER'S REPORT NEVER CARRIES THESE (11 Dec 2026, the lead's review of reports-as-issues): body, health,
            // allergies, memories and the account are left out of a report's picture and its taps read generically;
            // the account sheet takes no picture at all (TesterReport's captureScreen, tester-log's tap).
            data-tester-private={PRIVATE_SHEETS.has(sheet) ? '' : undefined}
            data-no-log={HEALTH_SHEETS.has(sheet) ? '' : undefined}
            data-tester-no-picture={sheet === 'account' ? '' : undefined}
          >
            <h2 className="text-[2rem] font-bold leading-tight tracking-[-.035em]">{SHEET_TITLE[sheet]}</h2>
            {/* One glass panel; Appearance draws its own panels round its preview and its choices. */}
            <div className={sheet === 'appearance' ? undefined : 'body-panel p-[18px]'}>{sheetBody(sheet)}</div>
          </div>
        ) : (
          <>
            {/* WHO THIS IS: the name and the summary read straight off the profile (goal, days a week, equipment, never stored),
                the three numbers, and a body lit by what this week's plan trains (2 Jan 2027, the body look; it took the place
                of an initial in a ring). A number the app does not have is a dash, never a guess. */}
            <div className="flex items-center gap-3" data-profile-who>
              <div className="@container min-w-0 flex-1">
                {/* As large as its longest word allows beside the figure, so a long name is never cut mid-word. */}
                <p className="break-words font-bold leading-[1.05] tracking-[-.035em]" style={{ fontSize: `clamp(1rem, calc(100cqw / ${(Math.max(...shownName.split(/\s+/).map(w => w.length)) * 0.62).toFixed(2)}), 2.25rem)` }} data-profile-name>
                  {shownName}
                </p>
                <p className="mt-1.5 text-[0.9375rem] leading-snug text-muted-foreground" data-profile-summary>{identitySummary.replace(/(\d) /g, '$1\u00a0').replace(/ · /g, '\u00a0· ')}</p>
                <dl className="mt-4 space-y-1.5" data-profile-stats data-tester-private>
                  {[
                    { key: 'now', value: nowKg != null ? String(nowKg) : '—', label: 'kg now' },
                    { key: 'goal', value: goalKg != null ? String(goalKg) : '—', label: 'kg goal' },
                    { key: 'kcal', value: calorieTarget != null ? Math.round(calorieTarget).toLocaleString() : '—', label: 'kcal / day' },
                  ].map(st => (
                    <div key={st.key} className="flex items-baseline gap-2" data-profile-stat={st.key}>
                      <dd className={`tabular-mono text-[1.5rem] font-bold leading-none tracking-[-.02em] ${st.key === 'goal' && goalKg != null ? 'text-primary-text' : ''}`}>{st.value}</dd>
                      <dt className="text-[0.875rem] text-muted-foreground">{st.label}</dt>
                    </div>
                  ))}
                </dl>
              </div>
              <BodyStage place="profile" sex={bodyFor(profile.gender)} exercises={weekLifts} />
            </div>

            <ProfileGroup label="Account">
              <SheetRow label="Email & sign-in" value={accountRowValue(account)} onOpen={() => setSheet('account')} />
            </ProfileGroup>

            <ProfileGroup label="Body & goals">
              <SheetRow label="Height & weight" value={[profile.height_cm ? `${profile.height_cm} cm` : null, nowKg != null ? `${nowKg} kg` : null].filter(Boolean).join(' · ') || 'Not set'} onOpen={() => setSheet('body')} />
              <SheetRow label="Goal" value={[GOAL_OPTIONS.find(o => o.value === profile.fitness_goal)?.label, goalKg != null ? `${goalKg} kg` : null].filter(Boolean).join(' → ') || 'Not set'} onOpen={() => setSheet('goal')} />
              <SheetRow label="Daily activity" value={[ACTIVITY_OPTIONS.find(o => o.value === profile.activity_level)?.label, `${(profile.daily_step_target ?? derivedStepsTargetFor(profile.activity_level)).toLocaleString()} steps`].filter(Boolean).join(' · ')} onOpen={() => setSheet('activity')} />
              <SheetRow health label="Injuries & health" value={listOrNone([...activeChangeLines(activeAdaptations ?? [], 'injury', getAppNow(profileId)), ...injuryCodes.map(code => INJURY_OPTIONS.find(o => o.value === code)?.label ?? code), ...unrecognisedInjuries, ...HEALTH_CONDITION_OPTIONS.filter(o => healthConditionsOf(profile).includes(o.value)).map(o => o.label)], 'None')} onOpen={() => setSheet('injuries')} />
              <SheetRow health label="Health check" value={symptomsInWords(profile)} onOpen={() => setSheet('healthCheck')} />
              <SheetRow health label="Training now" value={currentTrainingInWords(profile.current_training)} onOpen={() => setSheet('trainingNow')} />
            </ProfileGroup>

            <ProfileGroup label="Training">
              <SheetRow label="Schedule" value={availableDays.join(' ') || 'Not set'} onOpen={() => setSheet('schedule')} />
              <SheetRow label="Equipment" value={activeChangeLines(activeAdaptations ?? [], 'equipment', getAppNow(profileId), tier => EQUIPMENT_OPTIONS.find(o => o.value === tier)?.label ?? tier.replace(/_/g, ' '))[0] ?? EQUIPMENT_OPTIONS.find(o => o.value === profile.equipment_access)?.label ?? 'Not set'} onOpen={() => setSheet('equipment')} />
              {/* Only where they were asked — the same rule as before. */}
              {(profile.skip_calibration_week || knownLiftsAnswered) && (
                <SheetRow label="Known lifts" value={knownLift} onOpen={() => setSheet('lifts')} />
              )}
              {/* ITS OWN ROW, in Training (2d): it is a training answer, and
                  inside "Style & recovery" it would be one more thing a person
                  has to guess the location of. */}
              <SheetRow label="Exercises to avoid" value={listOrNone(exerciseDislikeValues, 'None')} onOpen={() => setSheet('exavoid')} />
              <SheetRow label="Style & recovery" value={styleOptionsFor(profile.training_style).find(o => o.value === profile.training_style)?.label ?? 'Not set'} onOpen={() => setSheet('style')} />
              {onPlanPause && <SheetRow label="Pause my plan" value={(planPausedSince(profileId) ?? profile.plan_paused_since) ? 'Paused' : 'Off'} onOpen={() => setSheet('pause')} />}
              {planUpdate && (
                // The rows' own hairline, at the group's width; the row's text lines up with the labels above it.
                <div className="border-t" style={{ borderColor: 'color-mix(in srgb, var(--foreground) 7%, transparent)' }}>
                  <PlanUpdateLine variant="row" planUpdate={planUpdate} mesocycle={planBan?.mesocycle} profileId={profileId} className="-mx-3" />
                </div>
              )}
              <SheetRow label="Heart-rate zones" value={zonesBarred(profile.health_conditions) ? 'Effort words' : heartZonesOn(profile.id) ? 'On' : 'Off'} onOpen={() => setSheet('zones')} />
            </ProfileGroup>

            <ProfileGroup label="Food">
              {/* ABOVE Diet (his ruling 15 Nov 2026, "Allergy card, peanuts split"): an allergy is its own record. */}
              <SheetRow health label="Allergies" value={listOrNone(allergiesOf(profile).map(allergyLine), 'None recorded')} onOpen={() => setSheet('allergies')} />
              <SheetRow label="Diet" value={listOrNone((profile.dietary_preferences ?? []).map(v => DIETARY_OPTIONS.find(o => o.value === v)?.label ?? v), 'No restrictions')} onOpen={() => setSheet('diet')} />
              <SheetRow label="Foods you like" value={listOrNone(foodLikeValues, 'None yet')} onOpen={() => setSheet('likes')} />
              <SheetRow label="Foods to avoid" value={listOrNone(hardFoodDislikeValues, 'None')} onOpen={() => setSheet('avoid')} />
              <SheetRow label="Calories & macros" value={profile.show_numbers !== false ? 'Shown' : 'Hidden'} onOpen={() => setSheet('numbers')} />
              {/* THE WATER UNIT (his live report, 5 Dec 2026): chosen once; Nutrition's one-tap chips use it. */}
              <SheetRow label="Water" value={`In ${WATER_UNIT_LABEL[waterUnit]}`} onOpen={() => setSheet('water')} />
              <SheetRow label="Meals & shopping" value={`Shop ${shopDayChoice === 'auto' ? defaultShopDay(exercisePlan) : shopDayChoice}`} onOpen={() => setSheet('meals')} />
            </ProfileGroup>

            {/* REGROUPED 4 Dec 2026 (his "Build as recommended"): every row is named as the sheet it opens, the coach's
                three together, the phone and watch's five as rows of their own, and the app's own settings last. */}
            <ProfileGroup label="Your Personal TrAIner">
              <SheetRow label="What it remembers" value={loading ? '…' : `${rememberedCount} thing${rememberedCount === 1 ? '' : 's'}`} onOpen={() => setSheet('remembers')} />
              {profile.id && <SheetRow label="Reminders" value={remindersValue ?? ''} onOpen={() => setSheet('reminders')} />}
              <SheetRow label="Chat replies" value={revealSpeed === 'off' ? 'Instant' : `Type out · ${revealSpeed[0].toUpperCase() + revealSpeed.slice(1)}`} onOpen={() => setSheet('tone')} />
            </ProfileGroup>

            <ProfileGroup label="Phone & watch">
              {healthPlatform ? (<>
                <SheetRow label="Steps" value={healthOn ? `On · ${healthPlatform === 'ios' ? 'Apple Health' : 'Health Connect'}` : 'Off'} onOpen={() => setSheet('health')} />
                <SheetRow label="Heart rate & strap" value="" onOpen={() => setSheet('heart')} />
                <SheetRow label="Watch workouts & sleep" value="" onOpen={() => setSheet('watchdata')} />
                {/* On an iPhone the app is not there yet, but the report of what the watch shares is: the row says so (the lead's
                    review, 5 Dec 2026: "Android only" hid it). */}
                <SheetRow label="Watch app" value={healthPlatform === 'android' ? 'How to get it' : 'Not on iPhone yet · watch report'} onOpen={() => setSheet('watch')} />
              </>) : (
                <SheetRow label="Phone & watch" value="Needs the phone app" onOpen={() => setSheet('phoneapp')} />
              )}
            </ProfileGroup>

            <ProfileGroup label="App">
              <SheetRow label="Appearance" value={THEME_PREVIEWS[appearance.theme]?.label ?? ''} onOpen={() => setSheet('appearance')} />
              {onReplayTour && <SheetRow label="Replay the tour" value="" onOpen={() => { onOpenChange(false); onReplayTour() }} />}
              {profile.id && <SheetRow label="Help test the app" value={profile.tester_since ? 'On' : 'Off'} onOpen={() => setSheet('testing')} />}
            </ProfileGroup>

        {/* Audit §1.4 — there was neither of these. "New Plan" cleared the
            browser and started fresh without deleting a single row, so
            everything from before it stayed in the database permanently,
            unreachable. Both are obligations once there are users who aren't
            Ashley, and both are far easier to build now than after someone
            asks for them in writing. */}
        <div className="space-y-2">
          <h3 className="text-[1.1875rem] font-semibold tracking-[-.02em]">Your data</h3>
          <div className="body-panel space-y-3 p-[18px] text-sm">
            <div className="space-y-1.5">
              <p className="text-[0.6875rem] leading-snug text-muted-foreground">
                Everything the app has stored about you, as one file.
              </p>
              <Button size="sm" variant="outline" className="h-11 text-xs" onClick={handleDownloadData} disabled={dataBusy !== null}>
                {dataBusy === 'export' ? 'Gathering…' : 'Download my data'}
              </Button>
              {exportNote && <p className="text-[0.6875rem] leading-snug text-muted-foreground">{exportNote}</p>}
            </div>

            {/* START A NEW PLAN (4 Dec 2026, his "Build as recommended"): it was drawn as red as Delete everything, in a
                footer of its own. It deletes nothing, so it is a plain button here, with what it really does said
                beside it; its confirm (App) still names what is left behind. Only Delete everything stays red. */}
            <div className="space-y-1.5 pt-3" style={{ borderTop: '1px solid var(--hairline)' }}>
              <Button variant="outline" className="hit-slop-44 h-11 w-full" data-testid="profile-new-plan" onClick={() => { onOpenChange(false); onNewPlan() }}>
                Start a new plan…
              </Button>
              <p className="text-[0.6875rem] leading-snug text-muted-foreground">{NEW_PLAN_LINE}</p>
            </div>

            <div className="space-y-1.5 pt-3" style={{ borderTop: '1px solid var(--hairline)' }}>
              <p className="text-[0.6875rem] leading-snug text-muted-foreground">
                Deleting removes your account and its sign-in (your email too), your plan, your meals, every weigh-in and logged set, and your whole chat history. It cannot be undone, and there is no copy.
              </p>
              {!deleteArmed ? (
                <Button
                  size="sm" variant="outline"
                  className="h-11 text-xs text-destructive border-destructive/40"
                  onClick={() => { setDeleteArmed(true); setDeleteConfirm('') }}
                >
                  Delete everything
                </Button>
              ) : (
                /* A typed confirmation, not a second tap. Arm-then-tap is
                   right for deleting one remembered note; it is far too easy
                   for the one action in this app that destroys everything and
                   cannot be undone. */
                <div className="space-y-2">
                  <label className="block text-[0.6875rem] leading-snug">
                    Type <span className="font-semibold">delete</span> to confirm.
                    <Input
                      value={deleteConfirm}
                      onChange={e => setDeleteConfirm(e.target.value)}
                      placeholder="delete"
                      aria-label="Type delete to confirm"
                      className="mt-1 h-11 text-sm"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      className="h-11 text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
                      disabled={deleteConfirm.trim().toLowerCase() !== 'delete' || dataBusy !== null}
                      onClick={handleDeleteEverything}
                    >
                      {dataBusy === 'delete' ? 'Deleting…' : 'Delete everything, permanently'}
                    </Button>
                    <Button size="sm" variant="ghost" className="h-11 text-xs" onClick={() => setDeleteArmed(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

/** "Other (describe)" on the injuries list (his ruling 15 Nov 2026): what hurts, then the same three questions as any
 *  pain. The answer is worked out in other-injury.ts; this only draws it. */
function OtherInjury({ pregnant, onTick, onSave }: { pregnant: boolean; onTick: (code: string) => void; onSave: (text: string) => void }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const answer = (kind: HurtKind) => {
    const out = otherInjuryOutcome(text, kind, { pregnant, areaLabel: (code) => INJURY_OPTIONS.find(o => o.value === code)?.label ?? code })
    if (out.action === 'tick') onTick(out.code)
    if (out.action === 'save') onSave(out.text)
    setMessage(out.message)
    if (out.action !== 'none' || kind !== 'niggle') setText('')
  }
  if (!open) {
    return (
      <button type="button" data-testid="injury-other-open" onClick={() => { setOpen(true); setMessage(null) }}
        className="h-11 rounded-full border border-dashed px-3 text-[0.6875rem] text-muted-foreground">
        ＋ Other (describe)
      </button>
    )
  }
  return (
    <div className="space-y-2 rounded-lg border p-2.5" data-testid="injury-other">
      <label htmlFor="injury-other-text" className="text-[0.6875rem] font-medium">What hurts, and where?</label>
      <Input id="injury-other-text" data-testid="injury-other-text" value={text} onChange={e => { setText(e.target.value); setMessage(null) }}
        placeholder="e.g. my right big toe" className="h-11 text-sm" />
      <div className="flex flex-col gap-1.5">
        {HURT_KINDS.map(k => (
          <button key={k.kind} type="button" data-testid={`injury-other-${k.kind}`} disabled={!text.trim()}
            onClick={() => answer(k.kind)}
            className="min-h-11 rounded-full border px-3 text-left text-[0.75rem] disabled:opacity-50">
            {k.label}
          </button>
        ))}
      </div>
      {message && <p className="text-[0.75rem] leading-snug" role="status" data-testid="injury-other-message">{message}</p>}
      <button type="button" className="h-11 text-[0.6875rem] text-muted-foreground underline" onClick={() => { setOpen(false); setText(''); setMessage(null) }}>Close</button>
    </div>
  )
}

const SPORT_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const SPORT_EFFORTS: { value: SportEffort; label: string }[] = [{ value: 'easy', label: 'Easy' }, { value: 'steady', label: 'Steady' }, { value: 'hard', label: 'Hard' }]
const SPORT_TIMES: { value: TimeOfDay; label: string }[] = [{ value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }, { value: 'evening', label: 'Evening' }]

/** "Add another sport": a name, its days, how hard, and (optionally) when. Nothing is saved until Save. */
function AddSportForm({ onSave }: { onSave: (activity: import('@/lib/types').ConcurrentActivity) => Promise<unknown> | unknown }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [days, setDays] = useState<string[]>([])
  const [effort, setEffort] = useState<SportEffort>('steady')
  const [time, setTime] = useState<TimeOfDay | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const chip = (on: boolean) => `min-h-11 rounded-full border px-3 text-[0.75rem] ${on ? 'border-primary bg-primary/15 text-primary-text font-semibold' : 'border-border text-muted-foreground'}`
  if (!open) {
    return (
      <Button type="button" variant="outline" className="min-h-11 w-full" data-testid="add-sport-open" onClick={() => setOpen(true)}>
        Add another sport
      </Button>
    )
  }
  const save = async () => {
    const built = activityFromForm({ name, days, effort, timeOfDay: time })
    if ('error' in built) { setError(built.error); return }
    setError(null)
    setSaving(true)
    try {
      await onSave(built.activity)
      setOpen(false); setName(''); setDays([]); setEffort('steady'); setTime(null)
    } catch {
      setError("That wasn't saved. Check your connection and try again.")
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="space-y-2.5 rounded-xl border border-border px-3.5 py-3" data-testid="add-sport-form">
      <label className="block space-y-1">
        <span className="text-[0.75rem] text-muted-foreground">What is it?</span>
        <Input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Muay Thai" className="h-11" data-testid="add-sport-name" />
      </label>
      <div className="space-y-1">
        <span className="text-[0.75rem] text-muted-foreground">Which days?</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Which days?">
          {SPORT_DAYS.map(d => (
            <button key={d} type="button" aria-pressed={days.includes(d)} aria-label={d} data-sport-day={d} className={chip(days.includes(d))}
              onClick={() => { setError(null); setDays(prev => (prev.includes(d) ? prev.filter(x => x !== d) : [...prev, d])) }}>{d.slice(0, 3)}</button>
          ))}
        </div>
      </div>
      <div className="space-y-1">
        <span className="text-[0.75rem] text-muted-foreground">How hard is it?</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="How hard is it?">
          {SPORT_EFFORTS.map(o => (
            <button key={o.value} type="button" role="radio" aria-checked={effort === o.value} data-sport-effort={o.value} className={chip(effort === o.value)} onClick={() => setEffort(o.value)}>{o.label}</button>
          ))}
        </div>
      </div>
      <div className="space-y-1">
        <span className="text-[0.75rem] text-muted-foreground">When in the day? (optional)</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="When in the day?">
          {SPORT_TIMES.map(o => (
            <button key={o.value} type="button" role="radio" aria-checked={time === o.value} data-sport-time={o.value} className={chip(time === o.value)} onClick={() => setTime(prev => (prev === o.value ? null : o.value))}>{o.label}</button>
          ))}
        </div>
      </div>
      {error && <p role="alert" className="text-[0.6875rem] text-[color:var(--role-warn-text)]" data-testid="add-sport-error">{error}</p>}
      <div className="flex gap-2">
        <Button type="button" variant="outline" className="min-h-11 flex-1" onClick={() => { setOpen(false); setError(null) }}>Cancel</Button>
        <Button type="button" className="min-h-11 flex-1" disabled={saving} data-testid="add-sport-save" onClick={() => void save()}>Save</Button>
      </div>
    </div>
  )
}
