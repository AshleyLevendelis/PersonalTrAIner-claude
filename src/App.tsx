import { shortDateOf } from '@/lib/day-labels'
import { WORKOUT_TYPE_WORDS } from '@/lib/coach-voice'
import { LEVEL_NOT_READ } from '@/lib/training-level'
import { INJURIES_NOT_READ } from '@/lib/injuries-known'
import { HEALTH_NOT_READ } from '@/lib/health-conditions'
import { onEasyWalks, planTakenPatch, waitsForGp, withHealthAnswers, clearancePatch, clearanceUndoPatch, gpHoldState, heldLong, GP_WORDS, SYMPTOMS_NOT_READ } from '@/lib/gp-hold'
import { noteGpHold } from '@/lib/gp-hold-now'
import { noteRunner } from '@/lib/timed-run'
import { planUnderGpHold, trainingStillStored, setsLoggedToday, walksOnly } from '@/lib/gp-walks'
import { restFromDueDate, restsFrom } from '@/lib/due-date-rest'
import { useLoggedSince } from '@/hooks/useLoggedSince'
import { goneWith, sameHealthAnswers, healthForCopy, healthOnOpening, healthSaveSay, healthScreenFrom, readHealthScreen, saveHealthScreen, sendPendingHealthScreen, keepHealthScreen, setGpClearHandler, HEALTH_SCREEN_COLUMNS, type HealthScreenPatch } from '@/lib/gp-hold-store'
import { REBUILD_READ_FAILED, REBUILD_SUPERSEDED, changedPlanDays, makeEaseOffReads, makeLatestWins, restoreClaimsScreen, forShownProfile, isShown } from '@/lib/rebuild-guards'
import { noLongerThan, startupStep } from '@/lib/startup-step'
import { likeClash } from '@/lib/named-food-clash'
import { TOUR_OPENS, useTourStage, replayAppTour } from '@/lib/tour-stage'
import { forgetAllScreenEdits } from '@/lib/screen-edit-undo'
import { emptyMealsOf } from '@/lib/empty-meal'
import { ShowNumbersContext } from '@/lib/show-numbers'
import { couldNot, targetsMoved, mealsDrifted, type TargetMoveCause } from '@/lib/coach-voice'
import { useCallback, useState, useEffect, useLayoutEffect, useRef, lazy, Suspense, useMemo } from 'react'
import { isPhoneApp } from '@/lib/steps-store'
import { keepExerciseLive } from '@/lib/watch-sync'
import { watchLastSeen, WATCH_SEEN } from '@/lib/watch-seen'
import { lazyWithReload, isChunkLoadError, reloadOnce } from '@/lib/chunk-reload'
import { Tabs, TabsContent } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Loader2 } from 'lucide-react'
import { ProfileMenu } from '@/components/ProfileMenu'
import { BottomTabBar } from '@/components/BottomTabBar'
import { useTabScroll, scrollTabToTop } from '@/hooks/useTabScroll'
import { loadOnboardingDraft, clearOnboardingDraft } from '@/lib/onboarding-draft-store'
import { ExerciseTab } from '@/components/exercise/ExerciseTab'
import { SLOT_LABEL as MEAL_SLOT_LABEL } from '@/lib/meal-slot-names'
import { Dashboard } from '@/components/Dashboard'
import { ToolsTab } from '@/components/ToolsTab'
import { OfflineStatusIndicator } from '@/components/OfflineStatusIndicator'
import { BottomDock } from '@/components/BottomDock'
import { ActiveSessionProvider } from '@/hooks/useActiveSession'
import { TimersProvider } from '@/hooks/useTimers'
import { isPregnant, mealRestrictionsOf, dueDatePauseSince, nutritionGoalOf } from '@/lib/health-conditions'
import { allergiesOf, labelLines as allergyLabelLines } from '@/lib/allergies'
import { BottomDockHeightProvider, useBottomDockHeight } from '@/hooks/useBottomDockHeight'
// THE TOUR, AFTER FIRST PAINT (4 Dec 2026): it runs once, or on a replay, and its 27 stops' words weighed on first paint.
const AppTour = lazyWithReload(() => import('@/components/AppTour').then(m => ({ default: m.AppTour })))
import { isDevAccount, getSessionDateContext, getAppNow, getLocalDateString } from '@/lib/dev-clock'
import { useKeptPlanSender } from '@/hooks/useKeptPlanSender'
import { useCircuitScoreSync } from '@/hooks/useCircuitScoreSync'
import { useAppRoute, tabHash, groceryHash, isTab, isKnownTabHash, type Tab } from '@/lib/app-route'
import { onOpenRequest, takeOpenRequest } from '@/lib/open-request'

import { calculateCalories, getActiveMesocycleWeek } from '@/lib/calculations'
import { computeBMR, staticTDEEFor, resolveBodyMetrics } from '@/lib/macro-calculator'
import { computeTargets, targetsToday, targetsByDate, getLatestWeightKg, getEffectiveTargetWeightKg, snapshotTargetsIfChanged, anchorTargetsAtSignUp, retargetAfterWeighIn, correctStartingWeight } from '@/lib/nutrition-targets'
import { useFatLossTrend } from '@/hooks/useFatLossTrend'
import { readCalorieAdjustment, onMaintenanceBreak, adjustmentOnGoalChange, adjustmentOnRestart } from '@/lib/calorie-adjustment'
import { describeGoalProximity, isGoalProximityDismissed, dismissGoalProximity } from '@/lib/goal-proximity'
import { upsertDailyMetric } from '@/lib/daily-tracking'
import { currentAge, todayLocal } from '@/lib/body-units'
import { isMissingColumnError } from '@/lib/missing-column'
import { generateExercisePlan, generateMesocycle, MESOCYCLE_WEEK_LABELS } from '@/lib/exercise-plan'
import { getPools, readPools, swapPoolMeal, getMealPicksForDate, setMealPick, type MealSlotName } from '@/lib/meal-store'
import { generateMealPools, chosenToMealPlanDays, persistResizedPools, computeSlotBudgets, skipsBreakfast, type PoolOption } from '@/lib/meal-generation'
import { topUpPlan, topUpOffer, topUpMealPlan, previewTopUpStart, isTopUpDismissed, dismissTopUp, type TopUpOutcome } from '@/lib/meal-top-up'
import { readGroceryBuildMemo } from '@/lib/grocery-display'
import { buildRotation, firstDayAfter, rotationIndexFor, pinsFromPicks, poolsServedOn, type MealShape } from '@/lib/meal-rotation'
import { menuFor } from '@/lib/meal-menu'
import { useMealDays } from '@/hooks/useMealDays'
import { useMealPlanActions } from '@/hooks/useMealPlanActions'
import { watchFavouriteNames } from '@/lib/favourite-meals'
import { checkMealRefit, isRefitDeclined, declineRefit, type MealRefit } from '@/lib/meal-refit'
import { gradeDay } from '@/lib/meal-day-grade'
import { supabase } from '@/lib/supabase'
import { describeRebuild } from '@/lib/rebuild-card'
import { saveMesocycle, restoreMesocycle } from '@/lib/mesocycle-persistence'
import { forgetPlan, holdPerson, holdPlan, onLatestPlan, onNewestPlan, onPlanInHand, planInHand, savePlan, writeForApp } from '@/lib/plan-live'
import { repricePrimerSlots } from '@/lib/primer-repair'
import { placeSavedCompounds } from '@/lib/compound-repair'
import { snapPlanStart } from '@/lib/plan-week'
import { buildRestartedPlan } from '@/lib/plan-restart'
import { makeLazySmartBlocks, newSmartBlockMemory } from '@/lib/smart-blocks-lazy'
import type { SmartBlockController } from '@/lib/smart-blocks-controller'
import { makeLazyReadiness, newReadinessMemory } from '@/lib/readiness-lazy'
import type { ReadinessController } from '@/lib/readiness-controller'
import { makeLazyPlanUpdateController, stampEngineVersion, type PlanUpdateController, type PlanUpdateMemory } from '@/lib/plan-version'
import { repriceForCorrectedProfile, repriceableWeekNumbers, describeReprice } from '@/lib/reprice-plan'
import { type SwapScope } from '@/lib/mesocycle-edit'
import { swapOnScreen } from '@/lib/screen-swap'
import { banOnScreen, type BanOutcome } from '@/lib/screen-ban'
import { checkAndRevertExpiredAdaptations, endAdaptationEarly, getActiveAdaptations, getActiveAdaptationsChecked, type PlanAdaptationRow } from '@/lib/plan-adaptations-store'
import { loadPlanEditContext, readTrainingHistory } from '@/lib/plan-edit-context'
import { effectiveConstraints, constraintProfile } from '@/lib/effective-constraints'
import { wontText } from '@/lib/fact-display'
import { reconcileToStatedCeilings } from '@/lib/ceiling-reconcile'
import { checkForBlockReview } from '@/lib/block-review'
import { checkForConsistencyHold } from '@/lib/block-consistency'
import { checkForLoadSuggestions, confirmLoadSuggestion, declineLoadSuggestion } from '@/lib/load-suggestions'
import { checkForWeightBasisOffer, confirmWeightBasisOffer, declineWeightBasisOffer, planHasAssumedBodyLoads } from '@/lib/weight-basis-offer'
import { applyCalibrationAnchors, calibrationAnchorMessage, sweepCalibrationWeek, type RampFinishFacts } from '@/lib/calibration-anchor'
import type { AppliedReforecast } from '@/lib/reforecast'
import { getRevealSpeed, saveRevealSpeed, DEFAULT_REVEAL_SPEED, type RevealSpeed } from '@/lib/reveal-speed-store'
import { readBootSnapshot, saveBootSnapshot, clearBootSnapshot, type BootSnapshot } from '@/lib/boot-cache'
import { clearKeptWeeks } from '@/lib/week-read-cache'
import { ensureSignedIn, claimProfile, hasClaimedOnThisPhone, markClaimedOnThisPhone, shouldAskForEmail, findOwnedProfileId, describeSignInFailure, AUTH_LINK_AT_LOAD, reloadApp } from '@/lib/auth'
import { SetNewPasswordScreen } from '@/components/SetNewPasswordScreen'
import { rebuildFromCurrentWeek, rebuildKeepFor, detectPlanInvalidation, gpClearedOffer, type PlanInvalidation } from '@/lib/plan-invalidation'
import { DUE_DATE_REBUILD_WORDS } from '@/lib/due-date-words'
import { planShape } from '@/lib/plan-shape'
import { updateProfileField, savePlanPause, markProfileActive, saveMealsElsewhere, saveCalorieAdjustment } from '@/lib/profile-store'
import { makeMealsElsewhereController } from '@/lib/coach-routes/meals-elsewhere'
import { setPlanPausedSince, setDueDateRest, PAUSE_WORDS, setPlanPauseHandler, isPausedOn, runPlanPause } from '@/lib/plan-pause'
import { SignInScreen } from '@/components/SignInScreen'
import { WelcomeScreen } from '@/components/WelcomeScreen'
import { BodyPair } from '@/components/BodyPair'

// ---------------------------------------------------------------------------
// SPLIT OUT OF THE MAIN BUNDLE — audit §12, the 1.55 MB single chunk.
//
// Both of these were downloaded by every user on every load, and neither is
// reachable on a normal one:
//
//   ConversationalOnboarding runs once, ever. Every returning user — which is
//   every user after their first minute — paid for it on every visit.
//
//   DevTestPage is reachable only at #/dev-test and only for a dev account,
//   and it drags in the constraint auditor and the quality scorer behind it.
//   Shipping that to a person trying to look at their workout on mobile data
//   is indefensible once it is this easy not to.
//
// React.lazy defers the DOWNLOAD to first render, so the cost moves to the
// person who actually opens the screen. The Suspense fallback below is the
// same spinner the restore path already shows, so the transition looks like
// nothing new rather than like a second kind of loading.
// ---------------------------------------------------------------------------
const ConversationalOnboarding = lazyWithReload(() =>
  import('@/components/onboarding/ConversationalOnboarding').then(m => ({ default: m.ConversationalOnboarding })))
const DevTestPage = lazyWithReload(() =>
  import('@/components/DevTestPage').then(m => ({ default: m.DevTestPage })))

// THE COACH, OFF THE CRITICAL PATH — Ashley's ruling, 14 Sep 2026, from three
// options. The app's first download was 292 kB gzipped against a 292 kB budget:
// grown into its ceiling, so the next feature tipped it over. Measured by
// splitting each large module into its own chunk and reading the real build,
// the coach chat was 85 kB of that 292 — nearly a third, and the only large
// piece that comes out cleanly.
//
// IT IS STILL FORCE-MOUNTED, which is the whole point of it being here: the
// coach speaks first, and the dot on the chat button comes from state this
// component owns. So this changes WHEN the code arrives, not whether the coach
// is live. React renders the chat tab immediately, the import starts
// immediately, and it mounts a beat later — off the bundle the browser has to
// parse before it can paint anything.
//
// HER RULING NAMED THE COST and it is stated rather than buried: the opener and
// the dot land a fraction of a second later than they used to, and a tap on the
// chat inside that first instant sees the app's own loading spinner briefly.
const WatchLate = lazyWithReload(() => import('@/components/WatchLate'), { ambient: true })
const WatchSetsAtRisk = lazyWithReload(() => import('@/components/WatchSetsAtRisk'), { ambient: true })
const ChatAssistant = lazyWithReload(() =>
  import('@/components/ChatAssistant').then(m => ({ default: m.ChatAssistant })))

// THE GROCERY SCREEN, OFF THE MAIN BUNDLE AND STILL THERE OFFLINE (design 3a,
// 27 Sep 2026). The revamp added ~14 kB to an app chunk with 6.5 kB of its
// budget left, and the screen is reached only by its own route, so it loads as
// its own chunk. But a shopping list is opened in a shop, where signal is
// worst, and the service worker caches a file only once it has been fetched —
// so the chunk is WARMED shortly after start (below), exactly as the coach is
// fetched at start by being mounted, and is in the cache before anyone needs
// it. The first open then costs nothing, online or off.
const loadGroceryScreen = () => import('@/components/GroceryScreen')
const GroceryScreen = lazyWithReload(() => loadGroceryScreen().then(m => ({ default: m.GroceryScreen })))

// THE NUTRITION TAB, OFF THE MAIN BUNDLE (2 Jan 2027). Home is what opens first, and the plan engine carries the session sheet now. Warmed
// with the grocery list straight after start, so the first tap on the tab finds it there, online or off.
const loadNutrition = () => import('@/components/NutritionDisplay')
const NutritionDisplay = lazyWithReload(() => loadNutrition().then(m => ({ default: m.NutritionDisplay })))

// THE PROFILE SCREEN, OFF THE MAIN BUNDLE (27 Sep 2026). "Foods and meals I
// like" took the app chunk 2 kB over a budget with none left, and the house
// rule is to defer before raising. Profile is a sheet behind the gear, never
// part of a first look, and it stays MOUNTED (closed) exactly as before, so its
// chunk is fetched straight after start, the way the coach's is, and is cached
// for offline before anyone opens it. Its own Suspense with no fallback, so a
// sheet that is closed anyway never flashes the full-screen loader.
// A CHUNK THAT FAILS TO ARRIVE (no signal, or a file renamed by a deploy since
// this page loaded) must not take the whole app down: mounted at start, a
// rejected import would reach the root error screen before anyone touched the
// gear. It renders nothing instead and says why in the console; a reload
// fetches it again. Only the LOAD is caught — a render error inside Profile
// still reaches the root boundary, as it always did.
const ProfileScreen = lazy(() =>
  import('@/components/ProfileScreen')
    .then(m => ({ default: m.ProfileScreen }))
    .catch(err => {
      // A file renamed by a deploy: reload once (run 7, H30), and keep the null sheet meanwhile.
      if (isChunkLoadError(err) && reloadOnce()) return new Promise<never>(() => {})
      console.error("Profile's code didn't load — the rest of the app carries on:", err)
      return { default: (() => null) as unknown as typeof import('@/components/ProfileScreen').ProfileScreen }
    }))

/** The one loading state this app has, reused so a lazy chunk never introduces a second. */
function ScreenLoading() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" />
        <span>Loading your plan...</span>
      </div>
    </div>
  )
}
import { EmailPrompt } from '@/components/EmailPrompt'
import { InsightBanner } from '@/components/ui/insight-banner'
import type { TrainerNudgeProps } from '@/components/TrainerNudge'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog'
import { getActiveFacts, getActiveGoals, getActiveContextFacts, createFact, createContextFact, createGoal, type UserFactRow, type UserGoalRow, type UserContextFactRow } from '@/lib/memory-store'
import { setStandingExclusions } from '@/lib/standing-exclusions'
import { compileExerciseExclusions, compileFoodDislikes, compileTimingRules, compileSoftExercisePreferences, compileSoftFoodPreferences, compileTrainingDayOverrides, compileKnownLiftOverrides, compileKitStatements, kitFactsIn, resolveFoodTarget, resolveExerciseTarget } from '@/lib/fact-compiler'
import { setDumbbellRack } from '@/lib/dumbbell-rack'
import { profileWithKit, kitStatementFact, describeKitStatement } from '@/lib/kit-list'
import { makeKitController, clearKitStatements, type KitController } from '@/lib/kit-change'
import type { MyMealsSource } from '@/lib/my-meals'
import { containsPhrase } from '@/lib/meal-ingredients'
import { readMealsElsewhere, isCookedElsewhere } from '@/lib/meals-elsewhere'
import { favouritesStillAllowed } from '@/lib/meal-restriction-check'
import { useServablePools } from '@/hooks/useServablePools'
import { getAllItems as getAllGroceryItems, flushPending as flushGroceryPending, refreshGroceryDays, subscribeGroceryStore, type GroceryItemRow } from '@/lib/grocery-store'
import { getLocalSetsForDate, flushPending as flushSetLogPending, subscribeSetLogView } from '@/lib/set-log-store'
import { flushPending as flushWaterPending } from '@/lib/water-store'
import { flushPending as flushCardioPending } from '@/lib/cardio-log-store'
import type { UserProfile, MacroTargets, WorkoutDay, PlanAction, MesocycleWeek } from '@/lib/types'
import type { ExerciseEntry } from '@/lib/exercise-db'
import { ensureNearCopies } from '@/lib/near-copies-loader'
import { LiveHeart } from '@/components/LiveHeart'
import { setTester, useTesterOn } from '@/lib/tester-log'
// Fetched only while somebody is testing (tester toolkit, 25 Nov 2026).
const TesterReportHost = lazyWithReload(() => import('@/components/TesterReport'))

const STORAGE_KEY = 'fitplan_profile_id'
/** The start could not reach the server and had nothing kept on the phone to show. Nothing is lost: the row is untouched. */
const START_UNREACHABLE = "I couldn't reach your plan just now. Nothing is lost. Check your connection and try again."
const LAST_TAB_KEY = 'fitplan_last_tab'


/** The banner when setup's save is refused: never the database's own words (those go to the log). */
/** The setup screen when building the plan throws: never the error's own message (that goes to the log). */
const SETUP_FAILED_LINE = "Something went wrong while building your plan. Check your connection and try again."
const PROFILE_NOT_SAVED_BANNER = "Couldn't save your profile. Check your connection and try again. You can keep using your plan now, but it won't be here if you reload."

function App() {
  const { hash, route } = useAppRoute()
  useTabScroll(route)
  // `program`/`train` are sub-routes of the exercise tab (LAYOUT-DESIGN.md
  // §5.3) — only an unrecognised/empty hash falls back to nutrition.
  const activeTab: Tab =
    route.kind === 'tab' ? route.tab : route.kind === 'program' || route.kind === 'train' ? 'exercise' : 'nutrition'
  // The shopping list, full screen (design handoff 2b ›). A sub-route of the
  // Nutrition tab, because that is what it is built from — it stopped being a
  // section of Tools on 12 Sep 2026.
  // The tour's shopping-list stop opens the list itself (tidy-up, 4 Dec 2026).
  const tourStage = useTourStage()
  const groceryFullScreen = route.kind === 'grocery' || tourStage === TOUR_OPENS.grocery
  // Memory & goals (VISION-ARCHITECTURE.md §1) — active facts/goals for the
  // current profile, loaded once alongside it. fact-compiler.ts's pure
  // functions turn these into the exact arguments generateExercisePlan/
  // generateMealPools already accept; nothing here writes plan state.
  // (Declared up here because the profile below is derived from them.)
  // THE APP AS IT WAS LAST OPEN (31 Oct 2026, boot-cache.ts): read once, before any state below is created, so a
  // phone that has opened the app before draws it on the very first frame instead of "Loading your plan...".
  // restoreSession still runs and swaps the server's answers in behind it.
  const [boot] = useState<BootSnapshot | null>(() => {
    try { return readBootSnapshot(localStorage.getItem(STORAGE_KEY)) } catch { return null }
  })
  const [memoryFacts, setMemoryFacts] = useState<UserFactRow[]>(() => boot?.facts ?? [])
  /**
   * THE PROFILE AS SAVED, and beside it THE PROFILE EVERYTHING IS HANDED.
   *
   * `storedProfile` is the row. `profile` is that row plus the kit the person
   * has said they have ("I've got dumbbells and a bench", "I don't own bands"
   * — Ashley's ruling of 9 Oct 2026, docs/plans/kit-list.md), compiled from
   * their remembered facts. ONE derivation, here, so every tab, swap, added
   * exercise, adaptation, rebuild and the coach's cards see the same kit: they
   * all receive `profile`, and none of them can forget to ask.
   *
   * Nothing is stored by this. `kit_statements` is not a column, every profile
   * write is a named patch, and a copy that reaches `storedProfile` through a
   * spread is overwritten (or cleared) from the facts on the next pass. With
   * no kit rows `profileWithKit` returns the very object it was given.
   */
  // The kept copy as it is drawn, with an answer still on this phone laid over it. The start compares with THIS object, not
  // boot.profile, to know the copy is still what is on screen (stillAsKept).
  const [bootProfile] = useState(() => (boot?.profile ? healthOnOpening(boot.profile) : null))
  const [storedProfile, setProfile] = useState<UserProfile | null>(bootProfile)
  const profile = useMemo(
    () => (storedProfile ? profileWithKit(storedProfile, compileKitStatements(memoryFacts)) : null),
    [storedProfile, memoryFacts],
  )
  // His dumbbells, before anything below rounds a weight to one (dumbbell-rack.ts).
  setDumbbellRack(profile)
  // A NEW PLAN OR ANOTHER PROFILE: no Undo left over from the last one (the ⋮ menu's newest change is kept module-wide).
  const undoOwner = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    if (undoOwner.current !== undefined && undoOwner.current !== (storedProfile?.id ?? null)) forgetAllScreenEdits()
    undoOwner.current = storedProfile?.id ?? null
  }, [storedProfile?.id])
  // WARM THE GROCERY CHUNK once there is a profile to shop for, while the
  // browser is idle, so the service worker has it before the shop (see
  // loadGroceryScreen). A failure here is harmless: opening the list fetches
  // it again.
  useEffect(() => {
    if (!profile?.id) return
    const warm = () => { void loadNutrition().catch(() => {}); void loadGroceryScreen().catch(() => {}) }
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
    if (w.requestIdleCallback) { w.requestIdleCallback(warm, { timeout: 4000 }); return }
    const t = setTimeout(warm, 2500)
    return () => clearTimeout(t)
  }, [profile?.id])
  // PLAN CHANGES MADE WITH NO SIGNAL are sent when it returns (mesocycle-persistence's kept weeks, 10 Nov 2026).
  useKeptPlanSender(profile?.id)
  useCircuitScoreSync(profile?.id)
  // THE WATCH APP (27 Nov 2026, docs/plans/watch-app.md): what the watch sent while the app was closed is taken on open,
  // and as it arrives. Phone app only; the module is downloaded only there.
  const watchCtxRef = useRef<{ profileId: string; body: { weightKg: number | null; age: number | null; gender: 'male' | 'female' | null } } | null>(null)
  watchCtxRef.current = profile?.id
    ? { profileId: profile.id, body: { weightKg: profile.weight_kg ?? null, age: profile.age ?? null, gender: profile.gender === 'male' || profile.gender === 'female' ? profile.gender : null } }
    : null
  useEffect(() => {
    if (!profile?.id || !isPhoneApp()) return
    let stop: (() => void) | null = null
    let gone = false
    void import('@/lib/watch-bridge').then(m => { if (!gone) stop = m.startWatchBridge(() => watchCtxRef.current) }).catch(() => {})
    return () => { gone = true; stop?.() }
  }, [profile?.id])
  const [macros, setMacros] = useState<MacroTargets | null>(() => boot?.macros ?? null)
  /** Latest daily_metrics weigh-in — DISPLAY only ("your current weight is X"). Null until the user first weighs in. Target computation uses targetWeightAnchorKg instead (see its own doc comment) — the two intentionally diverge: this always shows the real latest reading, the anchor only moves once that reading's 7-day average has shifted enough to matter. */
  const [latestWeightKg, setLatestWeightKg] = useState<number | null>(() => boot?.latestWeightKg ?? null)
  /** The weight that actually drives computeTargets — a threshold-gated 7-day average (getEffectiveTargetWeightKg), not the raw latest reading. Kept separate from latestWeightKg so a noisy day-to-day swing never retunes calories on its own; only a real trend move does. Null until the first target computation resolves it. */
  const [targetWeightAnchorKg, setTargetWeightAnchorKg] = useState<number | null>(() => boot?.targetWeightAnchorKg ?? null)
  // TRUE WHILE THE ANCHOR IS NOT KNOWN because the weigh-ins could not be read (8 Nov 2026): a target worked out then
  // is drawn, never recorded, so a settings change on a bad connection cannot save one from the sign-up weight.
  const anchorUnknownRef = useRef(false)
  const [storedExercisePlan, setExercisePlan] = useState<WorkoutDay[]>(() => boot?.exercisePlan ?? [])
  // The ring on the chat button. ChatAssistant (force-mounted, so live
  // before the tab is ever opened) reports whether the coach has something
  // that wants an answer — an unreviewed session, a missed day, or a reply
  // the trainee has not seen. It reports the verdict ALREADY accounting for
  // what has been seen, so nothing here decides that a second time.
  //
  // The `attentionSeen` flag that used to live here is gone, and its removal
  // is the point: one flag could only remember that ONE thing had been seen,
  // so once it was set for a feel question the trainee had looked at, a
  // genuinely new coach reply arriving afterwards could never light the
  // button. chat-unread.ts tracks a seen SET instead, beside the state that
  // produces the reasons.
  const [chatAttention, setChatAttention] = useState(false)
  // EVERY HOOK IN THIS COMPONENT MUST STAY ABOVE THE `if (!profile)` EARLY
  // RETURN BELOW. Recorded here because this is where it went wrong: the
  // effect that used to keep `attentionSeen` (now in ChatAssistant, see
  // above) was written under handleTabChange, a few lines before the JSX and
  // ~70 lines AFTER that return — so on the first render (profile still
  // null) it never ran, and on the render after the profile resolved it did.
  // One more hook than the previous render is exactly what React forbids: it
  // threw "Rendered more hooks than during the previous render", unmounted
  // the tree, and every user got a black screen. Shipped to production in
  // #15 and caught by Ashley on her phone, not by any gate — typecheck and
  // the bundler do not check hook order and nothing in the suite renders
  // App. test:coach-opener §7 asserts no hook call appears after that
  // return, over the whole file rather than over any one hook.
  /** Waiting for a GP, and the stored plan still holds training: the save as walks is owed, and is tried again. */
  const heldPlanOwed = useRef(false)
  /** The day on screen, moved on at local midnight (targetDay, below). */
  const [dayOnScreen, setDayOnScreen] = useState<string | null>(null)
  const [logsVersion, setLogsVersion] = useState(0)
  const [heldPlanOwedSeen, setHeldPlanOwedSeen] = useState(0)
  const [storedMesocycle, setMesocycle] = useState<MesocycleWeek[]>(() => boot?.mesocycle ?? [])
  // Client-authored dismissible notices — never model prose, same
  // convention as every other receipt in this app. Four sources feed this
  // one list: an auto-reverted injury/equipment adaptation
  // (checkAndRevertExpiredAdaptations), a living-target recalculation
  // (snapshotTargetsIfChanged's changedFromPrior), a goal-proximity ask
  // (goal-proximity.ts), and — Vision Step 6 — a pending load suggestion
  // (checkForLoadSuggestions), and a weight-basis rebuild offer
  // (checkForWeightBasisOffer). goalId is set only for the goal-proximity
  // case — its dismiss must also persist via dismissGoalProximity so it
  // doesn't reappear next load. loadSuggestionId and weightBasisOfferId mark
  // the two messages that are an ACTION rather than a fact, and change what
  // the banner renders: Confirm/Decline instead of a plain Dismiss. Neither
  // may be dismissed — a dismiss that didn't record an answer would silently
  // re-ask forever, or (worse, for the weight-basis offer) look answered
  // while nothing had been decided.
  const [adaptationMessages, setAdaptationMessages] = useState<{ text: string; goalId?: string; loadSuggestionId?: string; weightBasisOfferId?: string }[]>([])
  /**
   * "That didn't save" — the one place a tap-driven mutation on this screen
   * reports a write that failed.
   *
   * Audit §3.1/§3.2: swapping an exercise and banning one both updated the
   * screen first and then sent the write, and a failed write went to
   * console.error and nowhere else. The change sat there looking applied for
   * the rest of the session and was gone on the next reload. The SAME swap
   * made through the chat already did this correctly — it returns a receipt
   * and the card says "Couldn't apply the swap" — so the app had one honest
   * door and one dishonest one onto the same action.
   *
   * Deliberately its own state rather than another adaptationMessages entry:
   * those are the coach's voice ("tone=ai"), and a failure is not a coaching
   * insight. Kept as a single slot, not a queue — two failed writes in a row
   * mean the connection is down, and saying so twice adds nothing.
   */
  const [writeError, setWriteError] = useState<string | null>(null)
  // A failure belongs to the screen it happened on (M29): leaving the tab
  // puts it away rather than carrying "That swap didn't save" onto Nutrition.
  useEffect(() => { setWriteError(null) }, [activeTab])
  // The near-copy table (log-only names, her ruling "Searchable, log-only") is fetched once the app is open, so a
  // set said to the coach or a history row under one resolves; never part of the first download.
  // AND SINCE 28 Nov 2026 a plan can HOLD one (his "Yes, with a note"): until the table arrives its name resolves to
  // nothing, so the screen draws again once it has, and a near-copy in the plan shows as itself.
  const [, setNearCopiesLoaded] = useState(false)
  useEffect(() => { void ensureNearCopies().then(() => setNearCopiesLoaded(true)) }, [])
  /** Which load_suggestions row a Confirm/Decline tap is currently in flight for — disables both buttons on that one banner only. */
  const [loadSuggestionBusy, setLoadSuggestionBusy] = useState<string | null>(null)
  /** When the CURRENT mesocycle was generated — anchors live-week detection (falls back to profile.created_at for legacy profiles without persisted weeks). */
  const [mesocycleCreatedAt, setMesocycleCreatedAt] = useState<string | null>(() => boot?.mesocycleCreatedAt ?? null)
  // WAITING FOR A GP (gp-hold.ts, gp-walks.ts): the plan every screen, the watch, the coach and every edit is handed. The
  // same object for everyone else. Whatever is stored (a rebuild that did not save, an old week put back by an Undo), what is
  // read from here while a symptom stands is walks.
  const underGpHold = useCallback((weeks: MesocycleWeek[]): MesocycleWeek[] => {
    if (!profile) return weeks
    const today = getLocalDateString(getAppNow(profile.id))
    return planUnderGpHold(weeks, profile, { planCreatedAt: mesocycleCreatedAt ?? profile.created_at, today, loggedToday: profile.id ? setsLoggedToday(getLocalSetsForDate(profile.id, today).rows) : undefined })
  // (targetDay: the app left open past midnight is on a new day, and yesterday is then a day gone by.)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, mesocycleCreatedAt, dayOnScreen])
  const mesocycle = useMemo(() => underGpHold(storedMesocycle), [underGpHold, storedMesocycle])
  /**
   * THE PLAN AS IT IS SHOWN, which is not always the plan: from her due date its days are drawn as rest (due-date-rest.ts). `mesocycle` is what
   * every edit, save, rebuild, comparison and Undo is given, on every surface; this is only ever looked at. The same object for everyone else.
   */
  const dueToday = profile?.id ? getLocalDateString(getAppNow(profile.id)) : null
  const loggedSinceDue = useLoggedSince(profile?.id, restsFrom(profile), dueToday, logsVersion)
  const shownPlan = useMemo(() => (dueToday ? restFromDueDate(mesocycle, profile, mesocycleCreatedAt ?? profile?.created_at, loggedSinceDue) : mesocycle),
    [mesocycle, profile, mesocycleCreatedAt, dueToday, loggedSinceDue])
  const exercisePlan = useMemo(() => (profile && onEasyWalks(profile) ? walksOnly([{ week_number: 1, label: '', days: storedExercisePlan } as MesocycleWeek])[0].days : storedExercisePlan), [profile, storedExercisePlan])
  // Meal pools (M1): every generated option per slot, keyed by slot — the
  // single source of truth for meals. Replaces the old day-of-week
  // WeeklyMealPlan entirely (pool options aren't day-specific; any option is
  // valid for its slot any day, per the M0 architecture decision).
  // THE POOLS AS STORED. Everything that assembles a day reads `mealPools`
  // below, which is this with restriction breakers marked.
  const [storedMealPools, setMealPools] = useState<Partial<Record<MealSlotName, PoolOption[]>>>(() => boot?.pools ?? {})
  const [isGeneratingMeals, setIsGeneratingMeals] = useState(false)
  /** True while the resize is being written. The card's button says so rather than looking dead. */
  const [mealRefitBusy, setMealRefitBusy] = useState(false)
  /** Set only when a resize did not fully land — never when it did. See handleMealRefitConfirm. */
  const [mealRefitError, setMealRefitError] = useState<string | null>(null)
  /**
   * Bumped when the offer is declined, purely to re-read the decline.
   * isRefitDeclined reads localStorage, which React cannot subscribe to, so
   * without this the offer would sit on screen until the next reload — a
   * decline that visibly does nothing, which is worse than not offering.
   */
  const [mealRefitDeclineTick, setMealRefitDeclineTick] = useState(0)
  /**
   * The FIRST pool build, running in the background after onboarding handed
   * over — a separate fact from isGeneratingMeals, deliberately.
   *
   * They are not the same thing and sharing one flag breaks both. Each
   * regenerate handler clears isGeneratingMeals in its own `finally`, so a
   * slot regenerate started during the first build clears the flag when IT
   * finishes — and the meals area would drop out of "building" back to "no
   * meal plan generated yet", offering a Generate button, while a build is
   * still running. "The initial build is in flight" and "the user asked for a
   * regenerate" are different facts about different work; this is not a
   * forked copy of one fact.
   */
  const [initialMealBuild, setInitialMealBuild] = useState(false)
  /**
   * The profile the app is currently showing. Read by the background meal
   * build to decide whether its result is still wanted.
   *
   * A ref rather than the `profile` state because the build's `.then` closes
   * over the render that started it, where `profile` is null and always will
   * be — a `profile?.id === id` guard there would never fire. The window is
   * real: a build's worst case is three rounds against a 45s abort
   * (meal-generation.ts), and handleReset clears the profile without touching
   * anything in flight, so a reset and re-onboard inside it would otherwise
   * paint the first profile's meals onto the second.
   */
  const activeProfileIdRef = useRef<string | null>(null)
  /** Kept in sync here rather than at each setProfile call site — restore, onboarding, reset and every patch all go through this one mirror, so none of them can forget. */
  useEffect(() => { activeProfileIdRef.current = profile?.id ?? null }, [profile?.id])
  /** Set when a (re)generate call reaches the server but comes back with nothing for one or more slots — surfaced so a failed regenerate reads as a failure, not as "your plan is gone." */
  const [mealRegenerateError, setMealRegenerateError] = useState<string | null>(null)
  /**
   * Surfacing round — distinct from mealRegenerateError above: this is a
   * DATA problem (a value in dietary_preferences the app can't enforce), not
   * a generation failure, so it needs different UI — persistent rather than
   * dismiss-and-forget, and an action that actually fixes it (open Profile)
   * rather than a retry that will fail identically forever. Cleared whenever
   * a generate call comes back clean, so fixing the value in Profile and
   * regenerating makes the banner go away on its own.
   */
  const [unrecognisedDietaryRestrictions, setUnrecognisedDietaryRestrictions] = useState<string[] | null>(null)
  // (memoryFacts is declared with the profile, which is derived from it.)
  const [memoryGoals, setMemoryGoals] = useState<UserGoalRow[]>([])
  const [memoryContextFacts, setMemoryContextFacts] = useState<UserContextFactRow[]>([])
  /** Slot -> pool-option name the user explicitly picked this session, overriding assembleDay's automatic choice for that slot until the next regenerate. */
  const [manualMealPicks, setManualMealPicks] = useState<Partial<Record<MealSlotName, string>>>({})

  // A LEAN, not a filter — "I love salmon" decides between days that are
  // already correct (a sort key after variety, see meal-generation's
  // rankCombo), never buys an off-target day, and never picks a meal that
  // breaks what she avoids (mealPools below). Hard dislikes are a different
  // channel entirely: filtered out at generation time.
  //
  // Declared above assembleDay rather than beside the other compilers further
  // down, because the assembled day is derived on this line and a const
  // declared later would be a use-before-define.
  // MEMOISED, and not as a micro-optimisation: it is an input to the meal
  // rotation's memo below, and a fresh array every render would rebuild the
  // whole week's assembly on every keystroke anywhere in the app.
  // WHAT SHE LIKES, ALL OF IT — Ashley, 27 Sep 2026: "Hearting a meal counts
  // as a like too." Typed likes (Profile or the coach) and hearted meal names,
  // one list, so every day on the strip, the shopping list and the coach see
  // the same likes. The generator hears the two halves separately.
  const [favouriteMealNames, setFavouriteMealNames] = useState<string[]>([])
  useEffect(() => {
    if (!profile?.id) { setFavouriteMealNames([]); return }
    return watchFavouriteNames(profile.id, names => setFavouriteMealNames([...names].sort()))
  }, [profile?.id])
  const typedFoodLikes = useMemo(() => compileSoftFoodPreferences(memoryFacts), [memoryFacts])
  const compiledSoftFoodPreferences = useMemo(
    () => [...new Set([...typedFoodLikes, ...favouriteMealNames])],
    [typedFoodLikes, favouriteMealNames],
  )
  // NOTHING SHE NOW AVOIDS IS SERVED, AND A LIKE NEVER PICKS IT. A kept meal
  // (hearted, or asked for by name) survives a regenerate unchecked, so a pool
  // can hold one that breaks a restriction added since. Marked here by the
  // meal card's own check; assembleDay never serves a marked meal (Ashley's
  // ruling, 27 Sep 2026: "stop serving it"). ONE derivation, and every
  // assembly below (today, the strip, the shopping list, the refit) reads it,
  // so they cannot disagree about what a day holds.
  const mealPools = useServablePools(storedMealPools, profile ? mealRestrictionsOf(profile) : undefined, memoryFacts)
  // And the generator is not asked for a hearted dish she can no longer eat.
  const steerableFavouriteMeals = useMemo(
    () => favouritesStillAllowed(mealPools, favouriteMealNames),
    [mealPools, favouriteMealNames],
  )

  // THE TWO COMPILERS THAT WERE WRITTEN, DOCUMENTED, AND NEVER CALLED.
  //
  // Found by the 30 Aug 2026 audit, both proven by running them: they produce
  // the right answer in isolation and had ZERO production callers, so
  //   - "I can't train Mondays" was recorded, shown back in the profile, and
  //     the generated plan still scheduled Monday; and
  //   - a lift stated as a goal never reached load prescription, which left
  //     onboarding as the ONLY writer of known_squat/bench/deadlift_kg and
  //     therefore no way at all to correct a stated lift afterwards.
  // Both doc comments named their consumer by file and line. Neither consumer
  // existed. That is the third instance of this exact shape in this codebase.
  //
  // Corrected HERE, on the profile itself, rather than at each generation
  // call site: the two producers (App's own first-plan build and
  // plan-adaptations' rebuilds, reached via pending-action-executor and
  // weight-basis-offer) all take this profile, so fixing the object fixes
  // every path at once and cannot be missed by a new one.
  //
  // The equality guard is what stops this fighting itself — it writes into
  // the same state it derives from, so without it every render would set
  // state again.
  useEffect(() => {
    if (!profile) return
    const corrected: UserProfile = {
      ...profile,
      ...compileKnownLiftOverrides(memoryGoals),
      training_days: compileTrainingDayOverrides(memoryFacts, profile.training_days ?? []),
    }
    if (JSON.stringify(corrected) !== JSON.stringify(profile)) setProfile(corrected)
  }, [profile, memoryFacts, memoryGoals])
  // assembleDay is pure — deriving today's picks from pools+targets on every
  // render (rather than storing them) means a pool refresh or a target
  // change (a new weigh-in) can never leave a stale assembled day on screen.
  // Manual picks are PINNED INTO assembly rather than overlaid after it —
  // the after-overlay meant the free slots were chosen as if the swap had
  // never happened, so a swapped or custom meal drifted the day's totals
  // and nothing compensated. Now the search fits the rest of the day around
  // whatever the user pinned ("plan the rest of my meals" — Ashley, 1 Sep
  // 2026). A pick naming an option that no longer exists in the pool simply
  // doesn't pin, same as the old overlay's find-or-skip.
  const pinnedMeals: Partial<Record<MealSlotName, PoolOption>> = useMemo(
    () => pinsFromPicks(manualMealPicks, mealPools),
    [manualMealPicks, mealPools],
  )

  // THE DAY IS NOW A DAY OF THE WEEK, NOT THE ONE BEST DAY.
  //
  // assembleDay has always taken a "what did you eat recently" argument and
  // this call has always passed it nothing, so the same single best-fitting
  // combination won every day for ever. Measured before this change: 1.11
  // distinct days in a seven-day week, and 89.4% of profiles eating the
  // identical day all week (`npm run measure:meal-variety`).
  //
  // Fixing the argument alone would not have fixed the behaviour — the
  // preference behind it was a 0.01 penalty against a gap three times that
  // size, see rankCombo in meal-generation.ts. Both halves changed together.
  //
  // The rotation is derived from the DATE rather than from what was logged,
  // so somebody who never logs a meal still gets a different dinner tomorrow,
  // and the shopping list builds itself from the same seven days by calling
  // the same pure builder with the same inputs.
  const mealRotationDate = getSessionDateContext(profile?.id).date
  // ONE OBJECT, PASSED IDENTICALLY TO BOTH SURFACES. The shopping list builds
  // its week from the same builder with the same shape; splitting these into
  // separate arguments is how the two would quietly start disagreeing again.
  const mealShape: MealShape = useMemo(() => ({
    mealsPerDay: profile?.meals_per_day,
    skipBreakfast: skipsBreakfast(profile),
    includeSnacks: profile?.include_snacks,
    batchCooking: profile?.batch_cooking,
    variety: profile?.meal_variety ?? undefined,
    // Meals cooked for him elsewhere ride on the shape, so every surface that builds a week is handed them.
    elsewhere: profile?.meals_elsewhere,
    // The plan's first day, his own local date: its lunch is never "last night's dinner" (meal-rotation.ts MealShape).
    firstDay: profile?.created_at ? todayLocal(new Date(profile.created_at)) : undefined,
    // Pregnant: the week the app chooses holds at most two portions of oily fish (his ruling 1 Dec 2026).
    pregnant: profile ? isPregnant(profile) : undefined,
  }), [profile?.meals_per_day, profile?.include_snacks, profile?.breakfast_style, profile?.batch_cooking, profile?.meals_elsewhere, profile?.meal_variety, profile?.created_at, profile?.health_conditions, profile?.dietary_preferences])
  const mealRotation = useMemo(
    // Built from THIS WEEK'S MENU (9 Nov 2026, meal-menu.ts): a deep pool is never searched whole. The same object
    // serveDates draws for today, so the strip finds this rotation again rather than building its own.
    // Its last day is told what the NEXT menu's first day serves (firstDayAfter), as serveDates' own rotations are.
    () => {
      if (!macros) return null
      const menu = menuFor(poolsServedOn(mealPools, mealRotationDate), mealRotationDate, compiledSoftFoodPreferences)
      return buildRotation(menu, macros, compiledSoftFoodPreferences, mealShape, firstDayAfter(mealPools, mealRotationDate, menu, macros, compiledSoftFoodPreferences, mealShape))
    },
    [mealPools, macros, compiledSoftFoodPreferences, mealShape, mealRotationDate],
  )
  // EACH DATE'S OWN TARGET where a maintenance break covers some of the week (nutrition-targets.ts targetsByDate): the
  // strip, the Week view, the shopping list and the meal-day trials size each date to its own.
  const macrosByDate = useMemo(
    () => (profile?.id ? targetsByDate(profile, targetWeightAnchorKg ?? profile.weight_kg, mealRotationDate) : undefined),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile?.id, JSON.stringify(profile?.calorie_adjustment ?? null), profile?.fitness_goal, profile?.weight_kg, targetWeightAnchorKg, mealRotationDate, macros],
  )
  // THE STRIP'S DAYS (Ashley, 27 Sep 2026) — one hook, shared with the browser
  // harness so a driver runs this code and not a copy of it. TODAY IS ONE OF
  // THEM since 28 Sep 2026: served in the same run as the strip, so tomorrow's
  // lunch knows tonight's dinner, and on the pool as it stood today, so meals
  // added by "Get more meal options" never reach a day that was held.
  const mealDays = useMealDays({
    profileId: profile?.id, today: mealRotationDate, rotation: mealRotation, pools: mealPools,
    targets: macros, targetsFor: macrosByDate, softLikedFoods: compiledSoftFoodPreferences, todaysPins: pinnedMeals, mealShape,
    // A meal swapped with another day's can land on TODAY's row; today's picks
    // live here, so the hook is handed the way to show one.
    showTodaysPick: (slot, name) => setManualMealPicks(prev => {
      const next = { ...prev }
      if (name) next[slot] = name
      else delete next[slot]
      return next
    }),
    // A swap of two DIFFERENT meals adds a resized copy of each to the options,
    // and a pick can only be shown once the screen knows the option it names.
    reloadPools: async () => { if (profile?.id) setMealPools(await getPools(profile.id)) },
    dietaryPreferences: profile ? mealRestrictionsOf(profile) : undefined,
    // A getter: the dislikes are worked out further down this component, and are only read when a swap is planned.
    dislikedFoods: () => effectiveDislikedFoods,
  })
  const assembledMeals = mealDays.today?.day ?? null
  const chosenMeals: Partial<Record<MealSlotName, PoolOption>> = { ...assembledMeals?.chosen }
  // THE DATE MOVED ON WITH THE APP OPEN. Today's picks were only ever loaded
  // on restore, so an app left open overnight kept serving yesterday's swaps
  // as today's. The strip holds tomorrow's already; hand them across.
  const lastMealDateRef = useRef(mealRotationDate)
  useEffect(() => {
    if (lastMealDateRef.current === mealRotationDate) return
    lastMealDateRef.current = mealRotationDate
    setManualMealPicks(mealDays.futurePicks[mealRotationDate] ?? {})
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mealRotationDate])
  const mealTotals: MacroTargets = Object.values(chosenMeals).reduce(
    (acc, o) => ({
      calories: acc.calories + (o?.macros.calories ?? 0),
      protein: acc.protein + (o?.macros.protein ?? 0),
      carbs: acc.carbs + (o?.macros.carbs ?? 0),
      fat: acc.fat + (o?.macros.fat ?? 0),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  )
  // Chat context + its offline canned-response fallback still consume the
  // legacy MealPlanDay[] shape — adapted fresh from today's picks so the
  // chat and the Meals tab can never disagree.
  // ---------------------------------------------------------------------
  // HAVE THE MEALS DRIFTED AWAY FROM THE TARGET?
  // ---------------------------------------------------------------------
  // Ashley's two rulings, 17 Sep 2026: tell her and offer to refit, and stay
  // quiet until the drift is real. The engine holds both; this only decides
  // WHEN TO ASK IT, and the answer is "only on a day that already failed".
  //
  // GATED ON THE ASSEMBLY ABOVE, which is the whole reason this is affordable
  // on every render. checkMealRefit's first act is to assemble the day and
  // return early when it fits — so calling it unconditionally would repeat
  // the search that just ran, on every keystroke anywhere in the app, to
  // learn something assembledMeals already knows. On a day that fits, this
  // costs one boolean. On a day that does not, it costs the resize trial,
  // which is exactly the day worth paying for.
  const mealRefit: MealRefit | null =
    // THE GRADE, since 11 Dec 2026 (meal-day-grade.ts): offered only when the planned day is past green, never for a
    // carb/fat split or a day a few per cent out that the planner would have aimed closer.
    macros && assembledMeals && !gradeDay(assembledMeals.totals, macros).ok
      ? checkMealRefit(mealDays.today?.pools ?? mealPools, macros, {
        mealsPerDay: profile?.meals_per_day,
        skipBreakfast: skipsBreakfast(profile),
        includeSnacks: profile?.include_snacks,
        // A LEFTOVER LUNCH IS PART OF TODAY, and a fact like her own picks:
        // its size comes from last night's pan. Left out, the trial worked
        // out a different lunch than the screen shows on about four days a
        // week and quoted totals for a day that was not in front of her.
        pinned: {
          ...(assembledMeals.chosen.lunch?.leftoverFrom === 'dinner' ? { lunch: assembledMeals.chosen.lunch } : {}),
          // A meal cooked for him elsewhere is a fact about today as well: the kitchen's portion, never re-sized.
          ...Object.fromEntries(Object.entries(assembledMeals.chosen).filter(([, o]) => isCookedElsewhere(o))),
          ...pinnedMeals,
        },
        softLikedFoods: compiledSoftFoodPreferences,
        // THE SAME DAY THE SCREEN IS SHOWING. Without this the trial
        // assembles the rotation's day 0 while the tab shows day 4, so the
        // offer would quote before/after numbers for meals that are not on
        // the screen — and could offer to resize a day that already fits.
        // The pool and rotation are the ones that SERVED today, which differ
        // from the whole pool while newer meals are still held back.
        recentNames: mealDays.today?.rotation.historyFor(rotationIndexFor(mealRotationDate)),
      })
      : null
  // Keyed on the TARGETS, so a decline covers the numbers she saw and nothing
  // else: when the target moves again the key changes and the app is free to
  // ask about the new gap. See meal-refit.ts for why that beats a flag.
  const mealRefitDeclined = useMemo(
    () => (profile?.id ? isRefitDeclined(profile.id, macros) : false),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile?.id, macros, mealRefitDeclineTick],
  )
  /** What the Nutrition tab actually shows: a needed refit she has not already turned down. */
  const mealRefitOffer = mealRefit?.needed && !mealRefitDeclined ? mealRefit : null

  // ---------------------------------------------------------------------
  // MORE MEALS TO CHOOSE FROM — Ashley, 28 Sep 2026: "Button, keep today".
  // ---------------------------------------------------------------------
  // Plans made at five options a meal stay at five until she asks; this is
  // the asking. Only the meals she can be SERVED count (topUpNeeds), and the
  // offer waits while the first plan is still being built.
  const activeMealSlots = useMemo(
    () => (macros ? Object.keys(computeSlotBudgets(macros, profile?.meals_per_day, profile?.include_snacks, skipsBreakfast(profile))) as MealSlotName[] : []),
    [macros, profile?.meals_per_day, profile?.include_snacks, profile?.breakfast_style],
  )
  // What is short AND what is stuck repeating (30 Sep 2026: seven dishes of
  // which two fit is not seven options). Worked out ONCE and handed to the
  // Nutrition offer and to the coach, so neither can offer what the other's
  // button would not.
  const mealTopUpPlan = useMemo(
    () => (macros ? topUpPlan(mealPools, activeMealSlots, macros, undefined, mealRotationDate, true) : null),
    [mealPools, activeMealSlots, macros, mealRotationDate],
  )
  const mealTopUpNeeds = mealTopUpPlan?.needs ?? {}
  const [mealTopUpBusy, setMealTopUpBusy] = useState(false)
  const [mealTopUpNote, setMealTopUpNote] = useState<{ text: string; failed: boolean } | null>(null)
  const [mealTopUpDismissTick, setMealTopUpDismissTick] = useState(0)
  const mealTopUpDismissed = useMemo(
    () => ({
      count: profile?.id ? isTopUpDismissed(profile.id, 'count') : false,
      fit: profile?.id ? isTopUpDismissed(profile.id, 'fit', macros ?? undefined) : false,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile?.id, macros, mealTopUpDismissTick],
  )
  const mealTopUpOfferNow = !initialMealBuild && mealTopUpPlan ? topUpOffer(mealTopUpPlan, mealTopUpDismissed) : null
  const mealTopUpOffer = mealTopUpOfferNow?.text ?? null

  const mealPlan = chosenToMealPlanDays(chosenMeals)
  const [isRestoring, setIsRestoring] = useState(() => !boot)
  /** True once the plan on screen has been read from the server this session, not only drawn from the phone's copy. */
  const [planFromServer, setPlanFromServer] = useState(false)
  /**
   * THE END OF THE START-UP CHAIN (28 Dec 2026). The checks an open runs on the plan each save it, so they go one after another, each on the
   * plan as the one before left it: the chain at the end of the restore, then the safety fix, then the first session back after weeks away. (Fired beside
   * the chain, that last one wiped the week notes the chain had just written, or was wiped itself, depending on the connection.) This is
   * whose plan, and how far the chain has come; `startupWrites` are the open's other plan writers, waited for before the last two.
   */
  const [startupStage, setStartupStage] = useState<{ id: string; at: 'safety' | 'come-back' } | null>(null)
  const startupWrites = useRef<Promise<unknown>[]>([])
  const [isGenerating, setIsGenerating] = useState(false)
  const [setupError, setSetupError] = useState<string | null>(null)
  /**
   * True only from the moment onboarding SUCCEEDS, for the rest of that
   * session. AppTour will not start without it.
   *
   * A component-local flag rather than something derived from the profile,
   * because "has a plan" is not the question — every returning user has one.
   * The question is "did this person just finish onboarding in front of me",
   * and only this call site knows that. Someone who has been using the app for
   * a month opens it with no stored tour state either, and must not be handed
   * a tour of a plan they already know.
   */
  const [tourArmed, setTourArmed] = useState(false)
  /** True while AppTour's spotlight is up — see the EmailPrompt render below. */
  const [tourRunning, setTourRunning] = useState(false)
  /**
   * The plan generated but the profile row did not save.
   *
   * Kept SEPARATE from setupError deliberately. setupError's screen lives
   * inside `if (!profile)`, which is right for a failure that leaves us with
   * no profile — but a failed INSERT still runs setProfile below, so that
   * screen could never render for it and the warning was invisible. The user
   * was dropped into a working app holding a plan that silently vanishes on
   * reload, which is the exact outcome the insert-error branch says it
   * exists to prevent. This one renders over the app instead.
   */
  const [unsavedProfileWarning, setUnsavedProfileWarning] = useState<string | null>(null)
  // Sign-in state. `authError` is deliberately surfaced rather than logged:
  // with row-level security on, a client that failed to sign in reads nothing
  // and every screen goes blank with no explanation at all.
  const [authError, setAuthError] = useState<string | null>(null)
  /** The start could not read the profile and there was no kept copy to show instead (31 Oct 2026). */
  const [startError, setStartError] = useState<string | null>(null)
  const [askForEmail, setAskForEmail] = useState(false)
  /**
   * A Profile edit that leaves the plan wrong (audit §2.1). Held as state
   * rather than acted on, because the rule is ASK, NEVER SILENTLY — a rebuild
   * rewrites the weeks ahead, and doing that as a side effect of a settings
   * toggle would change somebody's training under them.
   */
  const [planInvalidation, setPlanInvalidation] = useState<PlanInvalidation | null>(null)
  /** The rebuild landed: the dialog shows the result until she closes it (2 Nov 2026). Keyed to the offer it answered. */
  const [rebuildDoneFor, setRebuildDoneFor] = useState<PlanInvalidation | null>(null)
  // WHAT THE DIALOG SHOWS STAYS PUT WHILE IT CLOSES (2 Nov 2026, verify:profile-rebuild-decline): closing on the result
  // used to swap the contents back to the offer at once, so the Close she tapped was gone before Profile asked where
  // the tap landed, Profile read it as a tap outside itself, and she was dropped on Home. Read off the open offer;
  // while closing (no offer) it keeps whatever it last showed.
  const rebuildDoneShown = useRef(false)
  if (planInvalidation) rebuildDoneShown.current = rebuildDoneFor === planInvalidation
  const [rebuilding, setRebuilding] = useState(false)
  /**
   * Offered instead of onboarding when this browser has no profile — the one
   * moment somebody could be looking at a fresh app thinking "but I already
   * have an account" (audit §1.2). Never a wall: declining starts a new plan
   * exactly as before.
   */
  const [signInOpen, setSignInOpen] = useState(false)
  /** Where sign-in was opened from: the welcome page's Back returns there, setup's link back to setup. */
  const [signInFromWelcome, setSignInFromWelcome] = useState(false)
  /**
   * THE WELCOME PAGE (his request 24 Nov 2026): shown before setup when this phone holds no plan and no setup in
   * progress (the first open, and after signing out, which reloads the app). A setup already under way goes straight
   * back to it, and New Plan (he chose to start again) skips it.
   */
  const [welcomeOpen, setWelcomeOpen] = useState(() => loadOnboardingDraft() === null)
  const [generatingStatus, setGeneratingStatus] = useState('')
  const [exerciseExclusions, setExerciseExclusions] = useState<string[]>(() => boot?.exclusions ?? [])
  const [profileInfoOpen, setProfileInfoOpen] = useState(false)
  // Where the app tour is: its gear and Profile stops open those (tour-stage.ts).
  const [profileInfoSection, setProfileInfoSection] = useState<'goals' | 'facts' | 'context' | 'dietary' | 'myMeals' | 'health' | 'testing' | undefined>(undefined)
  // THE TESTER LOG FOLLOWS THE PROFILE (tester toolkit, 25 Nov 2026): on while they have agreed, off when they have not.
  // A profile read without the field (before its migration, or an old copy kept for a fast open) changes nothing, so
  // a tester's waiting record is never dropped by a read that simply did not say.
  const testerOn = useTesterOn()
  const testerSince = storedProfile?.tester_since
  const testerProfileId = storedProfile?.id
  useEffect(() => {
    if (!testerProfileId || testerSince === undefined) return
    setTester(testerSince ? testerProfileId : null)
  }, [testerProfileId, testerSince])
  // THE TESTER INVITE LINK: ?tester=1 opens Profile at "Help test the app", once, and the address loses it.
  useEffect(() => {
    if (!testerProfileId) return
    try {
      const url = new URL(location.href)
      if (url.searchParams.get('tester') !== '1') return
      url.searchParams.delete('tester')
      history.replaceState(history.state, '', url.toString())
      setProfileInfoSection('testing'); setProfileInfoOpen(true)
    } catch { /* an address the browser cannot read is left alone */ }
  }, [testerProfileId])
  // "Open my profile" from the chat (his request 16 Nov 2026, "do everything from chat"): Profile is App's own sheet.
  useEffect(() => {
    const take = () => { if (takeOpenRequest(['profile'])) { setProfileInfoSection(undefined); setProfileInfoOpen(true) } }
    take()
    return onOpenRequest(take)
  }, [])
  const [newPlanConfirmOpen, setNewPlanConfirmOpen] = useState(false)
  const [newPlanResetting, setNewPlanResetting] = useState(false)
  /** Injury/equipment plan_adaptations still active when the New Plan dialog opens — New Plan creates a brand-new profile row (see handleReset), which orphans anything tied to the old profile_id, including these. Fetched fresh on open (Part 3, injury-persistence fix) so the loss is named and consented-to rather than silent. */
  const [activeAdaptationsForReset, setActiveAdaptationsForReset] = useState<PlanAdaptationRow[]>([])
  /**
   * EVERY TEMPORARY CHANGE RUNNING NOW ("easing off your knees until 22 Oct").
   *
   * Loaded with the plan and re-read whenever one starts or ends. Until 9 Oct
   * 2026 the only reader of this table was the "Start a new plan" warning
   * above, so nothing that picked an exercise knew an adaptation existed: the
   * travel card put Box Squat back five minutes after the knee adaptation
   * (H17), Profile showed no sign of it (M25), and the coach was told there
   * were no injuries on file. See effective-constraints.ts.
   */
  const [activeAdaptations, setActiveAdaptations] = useState<PlanAdaptationRow[]>([])
  // WHETHER THAT LIST WAS READ (the lead's re-review of f88f3f0, item 2): it starts empty and stays empty on a failed read,
  // so "no ease-off" and "not known" looked the same to the calibration ramp. Only the ramp's readers ask this; every
  // other reader of poolProfile behaves as before.
  const [adaptationsKnown, setAdaptationsKnown] = useState(false)
  // WHOSE PROFILE IS ON SCREEN NOW (the lead's review of 158d55b, item 4): an ease-off read that lands after a reset, or
  // after another person's profile took over, is that person's answer, never this one's. Set on every render.
  const shownProfileId = useRef<string | null>(null)
  shownProfileId.current = storedProfile?.id ?? null
  // A PATCH FOR ONE PERSON, said after a save, lands only while that person is on screen (B8, 14 Dec 2026): App's own
  // awaited profile writes go through this, the tabs' and the coach's through the bound handlers below.
  const patchProfileFor = (id: string | null | undefined, patch: Partial<UserProfile>) => {
    if (stillShown(id)) handleProfilePatched(patch)
  }
  // B8b (15 Dec 2026): every late write App makes after an await asks this, with the id its action STARTED for.
  const stillShown = (id: string | null | undefined) => isShown(id, shownProfileId.current)
  // WHICH EASE-OFF ANSWER IS NEWEST (13 Dec 2026, the review of 068ba02..5036896, item 4), the rebuilds' own latest-wins
  // order: every read begins a request as it STARTS, and so does a local write of a WHOLE list (a new person, a reset); a
  // read lands only while nothing newer has begun, so a slow boot restore never overwrites a newer read. A new ease-off is
  // added to the list the moment it is saved (`added`), and the refresh that follows confirms it. The
  // profile guard above answers "whose"; this answers "which of his". ONLY A COMPLETE ANSWER makes a read stale (13 Dec
  // 2026, the review of 5036896..198158a, item 1): ending one ease-off is partial, so it never drops a read in flight;
  // every read that lands leaves out what was ended here (rebuild-guards.ts makeEaseOffReads).
  const adaptationsOrder = useRef(makeEaseOffReads(() => shownProfileId.current)).current
  const [endingAdaptationId, setEndingAdaptationId] = useState<string | null>(null)
  const refreshAdaptations = () => {
    if (!profile?.id) return
    const forId = profile.id
    // A LATE REFRESH FOR SOMEONE NO LONGER ON SCREEN IS NOTHING (B6 review, 3a): callers await a save and then call this
    // render's closure, so after a new plan or another sign-in it would begin a read that makes the new person's stale.
    if (shownProfileId.current !== forId) return
    const stillNewest = adaptationsOrder.begin()
    getActiveAdaptationsChecked(forId).then(r => {
      if (shownProfileId.current !== forId || !stillNewest()) return
      if (r.failed) { setAdaptationsKnown(false); return }
      setActiveAdaptations(adaptationsOrder.landed(r.rows, stillNewest))
      setAdaptationsKnown(true)
    }).catch(err => { console.error(err); if (shownProfileId.current === forId && stillNewest()) setAdaptationsKnown(false) })
  }
  /** A new ease-off was saved: on the list at once (B6, 13 Dec 2026), then the refresh confirms it. Only for its own profile. */
  const handleAdaptationsChanged = (added?: PlanAdaptationRow) => {
    // Whose it is is asked of the profile ON SCREEN now, never this render's (B6 review, 3a); added() refuses another's.
    if (added && adaptationsOrder.added(added)) setActiveAdaptations(prev => adaptationsOrder.landed(prev))
    refreshAdaptations()
  }
  /**
   * THE PROFILE A POOL OF EXERCISES IS BUILT FROM: the saved one, plus what is
   * temporarily being eased off. Handed to everything that picks or offers an
   * exercise (swap list, add, ban's replacement, session rebuild, the coach's
   * cards). NEVER to anything that saves the profile — those keep `profile`.
   */
  const poolProfile = useMemo(
    () => (profile ? constraintProfile(profile, effectiveConstraints(profile, activeAdaptations, getAppNow(profile.id))) : null),
    [profile, activeAdaptations],
  )
  // Chat typewriter reveal-speed preference — per-profile (reveal-speed-store.ts),
  // read once the profile resolves and written back on every change from Settings.
  const [revealSpeed, setRevealSpeedState] = useState<RevealSpeed>(DEFAULT_REVEAL_SPEED)
  useEffect(() => { setRevealSpeedState(getRevealSpeed(profile?.id)) }, [profile?.id])
  const handleRevealSpeedChange = (speed: RevealSpeed) => {
    if (!profile?.id) return
    setRevealSpeedState(speed)
    saveRevealSpeed(profile.id, speed)
  }
  // `onlyIfShown`: the boot restore's reads land only for the profile still on screen (B6 review, 3b). Setup's own reads
  // run before its profile is shown, so they never pass it.
  const reloadMemory = async (profileId: string, onlyIfShown = false) => {
    const [facts, goals, contextFacts] = await Promise.all([getActiveFacts(profileId), getActiveGoals(profileId), getActiveContextFacts(profileId)])
    if (onlyIfShown && shownProfileId.current !== profileId) return
    setMemoryFacts(facts)
    setMemoryGoals(goals)
    setMemoryContextFacts(contextFacts)
  }
  // Grocery list (VISION-ARCHITECTURE.md §5.4) — a snapshot for the chat's
  // "what's on my list" context and chat-add merge decisions. Not the Meals
  // tab's source of truth (GroceryList.tsx owns its own live state) — this
  // is reloaded after any chat write, same "caller reloads after" shape as
  // memory.
  const [groceryItems, setGroceryItems] = useState<GroceryItemRow[]>([])
  const reloadGrocery = async (profileId: string, onlyIfShown = false) => {
    const items = await getAllGroceryItems(profileId)
    if (onlyIfShown && shownProfileId.current !== profileId) return
    setGroceryItems(items)
  }
  const compiledExerciseExclusions = compileExerciseExclusions(memoryFacts)
  // A LEAN, not a ban — "not a fan of burpees but I'll do them". Reorders the
  // swap list only (VISION-ARCHITECTURE.md §1.2 scopes soft exercise
  // preferences to getReplacementCandidates and leaves rotation alone), so
  // nothing is removed from the plan and nothing is removed from the offer.
  const compiledSoftExercisePreferences = compileSoftExercisePreferences(memoryFacts)
  const compiledFoodDislikes = compileFoodDislikes(memoryFacts)
  const compiledTimingRules = compileTimingRules(memoryFacts)
  // user_facts is now the ONLY source for hard exercise/food dislikes —
  // `fitness_profiles.exercise_exclusions`/`.disliked_foods` are frozen,
  // deprecated columns (kept for history, migrated into user_facts once by
  // 20260807100000_backfill_profile_preferences_to_facts.sql, no longer
  // written or read). See "Fix — food/exercise preferences have two
  // competing stores": these two were the only genuinely duplicated pair;
  // favorite_cuisines/dietary_preferences/injuries were never duplicated
  // and still read straight off the profile.
  const effectiveExclusions = compiledExerciseExclusions
  // HIS NEVER-AGAIN BANS FOR EVERY EDIT ROAD'S SETTLE (P3d item B): recorded where they are read, so a road that never had
  // them in hand still keeps a banned move out of his stations. Idempotent: the same list every render.
  setStandingExclusions(compiledExerciseExclusions)
  const effectiveDislikedFoods = compiledFoodDislikes
  /**
   * THE KIT LIST'S ONE CONTROLLER (kit-change.ts). Profile's ticks and the
   * coach's card both receive this object, so the same change is priced
   * against the same plan, exclusions and rows on file whichever door it came
   * through.
   */
  const kitFactsOnFile = kitFactsIn(memoryFacts).map(k => ({ id: k.fact.id, statement: k.statement }))
  /** What a finished change leaves on screen: the plan in hand, which that change is part of (`weeks` only where none is held). */
  const drawPlan = (id: string, weeks: MesocycleWeek[]) => setMesocycle(planInHand(id, weeks))
  const kitController: KitController | null = profile?.id ? makeKitController({
    profile, mesocycle, planCreatedAt: mesocycleCreatedAt ?? profile.created_at,
    exclusions: effectiveExclusions, onFile: kitFactsOnFile,
    onSaved: async result => {
      drawPlan(profile.id!, result.mesocycle)
      await reloadMemory(profile.id!)
    },
  }) : null
  /**
   * "UPDATE MY PLAN TO THE LATEST VERSION" (plan-update.ts; his "yes add the update my plan button", 11 Dec 2026). ONE
   * controller, the meal-refit pattern: the Exercise tab's line, Profile's row and the coach's card all plan, confirm
   * and undo through this object, so the same request gets the same plan and the same card wherever it was made. The
   * last Apply is remembered here, outside the controller, because a new controller is built on every render.
   */
  /**
   * SMARTER BLOCKS (smart-blocks-controller.ts; his 15 Dec 2026 "Offer, one tap"): ONE controller for the Exercise card
   * and the coach's propose_block_decision. Nothing changes until he taps.
   */
  const smartBlockMemory = useRef<ReturnType<typeof newSmartBlockMemory> | null>(null)
  if (profile?.id && !smartBlockMemory.current) smartBlockMemory.current = newSmartBlockMemory(profile.id)
  const planUpdateMemory = useRef<PlanUpdateMemory>({ landing: null })
  const planUpdate: PlanUpdateController | null = profile?.id && mesocycle.length > 0 ? (() => {
    const createdAt = mesocycleCreatedAt ?? profile.created_at
    const now = getAppNow(profile.id)
    // WORKED OUT ON THE PLAN IN HAND, and again when he changed it meanwhile (plan-live.ts): a tapped Apply, the silent safety fix and an Undo alike.
    // Nothing is stamped, said or shown unless its days landed.
    return onNewestPlan<PlanUpdateController>(profile.id!, mesocycle, { profile, exclusions: effectiveExclusions }, (plan, { profile, exclusions }) => makeLazyPlanUpdateController({
      profile, mesocycle: plan, planCreatedAt: createdAt, exclusions,
      liveWeek: getActiveMesocycleWeek(createdAt, now, plan.length || 4),
      today: getLocalDateString(now),
      // A PAUSED PLAN (his pause, or her due date) is offered nothing until it runs again.
      paused: isPausedOn(getLocalDateString(now), profile.plan_paused_since ?? dueDatePauseSince(profile, getLocalDateString(now))),
      loadContext: () => loadPlanEditContext(profile, plan, createdAt),
      // An EDIT of the live plan: its start date is kept, or live-week detection rewinds to week 1.
      save: (weeks, forApp) => saveMesocycle(profile.id!, weeks, createdAt, plan, forApp ? 'app' : 'his'),
      show: () => { setLogsVersion(v => v + 1); bumpCoachData() },
      memory: planUpdateMemory.current,
    }), ['applySafetyFix', 'plan', 'confirm', 'undo'])
  })() : null
  /**
   * A SAFETY FIX REACHES HIS PLAN ON ITS OWN (his ruling 21 Dec 2026, "Apply safety fixes silently"; plan-version.ts
   * SAFETY_FIX_VERSIONS). Only once the SERVER's plan is in (a plan saved from the phone's kept copy could go over a
   * newer one), and once per fix an open: a failed read or save is asked again on the next open. The Exercise line
   * (PlanUpdateLine) says it with its Undo, read from the controller, as after a tapped Apply.
   */
  const safetyTried = useRef('')
  // A check that found nowhere left to put the fix writes nothing, so nothing else redraws the line it held back.
  const [, setSafetySettled] = useState(0)
  const safetyFixDue = planFromServer && profile?.id ? planUpdate?.safetyFix ?? null : null
  // (In the start-up chain, after its checks: it saves the whole plan, so it works from the plan those left.)
  const safetyTurn = !!profile?.id && startupStage?.id === profile.id
  useEffect(() => {
    if (!safetyTurn || !profile?.id) return
    const id = profile.id, next = () => setStartupStage(s => (s?.id === id && s.at === 'safety' ? { id, at: 'come-back' } : s))
    if (safetyFixDue == null || !planUpdate) { next(); return }
    const key = `${id}:${safetyFixDue}`
    if (safetyTried.current === key) { next(); return }
    safetyTried.current = key
    void noLongerThan(planUpdate.applySafetyFix()).then(() => { setSafetySettled(n => n + 1); next() })
  }, [safetyFixDue, safetyTurn, profile?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const smartBlocks: SmartBlockController | null = profile?.id && mesocycle.length > 0 && smartBlockMemory.current ? (() => {
    const createdAt = mesocycleCreatedAt ?? profile.created_at
    const now = getAppNow(profile.id)
    const today = getLocalDateString(now)
    return onNewestPlan<SmartBlockController>(profile.id!, mesocycle, { profile, exclusions: effectiveExclusions }, (plan, { profile, exclusions }) => makeLazySmartBlocks({
      profile, mesocycle: plan, planCreatedAt: createdAt,
      liveWeek: getActiveMesocycleWeek(createdAt, now, plan.length || 4), today,
      paused: isPausedOn(today, profile.plan_paused_since ?? dueDatePauseSince(profile, today)),
      exclusions,
      // The plan as STORED, read again at the tap: a card worked out on a plan changed since is refused.
      readStored: () => restoreMesocycle(profile.id!).then(r => r?.weeks ?? null).catch(() => null),
      memory: smartBlockMemory.current!,
      loadContext: () => loadPlanEditContext(profile, plan, createdAt),
      save: weeks => saveMesocycle(profile.id!, weeks, createdAt, plan),
      show: () => { setLogsVersion(v => v + 1); bumpCoachData() },
      restart: () => handleRestartPlan(),
    }), ['plan', 'confirm', 'undo'])
  })() : null
  /**
   * THE READINESS CHECK-IN (readiness-controller.ts; his 15 Dec 2026 "When signs look off"): ONE controller for the
   * Exercise card and the coach's propose_readiness_lighter. Asked only when signs look off; nothing changes until he taps.
   */
  const readinessMemory = useRef<ReturnType<typeof newReadinessMemory> | null>(null)
  if (profile?.id && !readinessMemory.current) readinessMemory.current = newReadinessMemory(profile.id)
  const readiness: ReadinessController | null = profile?.id && mesocycle.length > 0 && readinessMemory.current ? (() => {
    const createdAt = mesocycleCreatedAt ?? profile.created_at
    const now = getAppNow(profile.id)
    const today = getLocalDateString(now)
    return onNewestPlan<ReadinessController>(profile.id!, mesocycle, { profile, exclusions: effectiveExclusions }, (plan, { profile }) => makeLazyReadiness({
      profile, mesocycle: plan, planCreatedAt: createdAt,
      liveWeek: getActiveMesocycleWeek(createdAt, now, plan.length || 4), today,
      paused: isPausedOn(today, profile.plan_paused_since ?? dueDatePauseSince(profile, today)),
      memory: readinessMemory.current!,
      smartBlocks,
      loadContext: () => loadPlanEditContext(profile, plan, createdAt),
      save: weeks => saveMesocycle(profile.id!, weeks, createdAt, plan),
      show: () => { setLogsVersion(v => v + 1); bumpCoachData() },
    }), ['due', 'answer', 'fromChat', 'confirm', 'undo'])
  })() : null
  /**
   * WHAT HIS OWN MEALS ARE PLANNED AGAINST (my-meals.ts) — his 11 Nov 2026 ruling, "My usual meals first". Profile's
   * "My meals" sizes and checks a meal against the targets, diet and avoids the rest of the app is using right now,
   * and re-reads the meals after a save. Only the facts are handed over: the planner itself loads with Profile, so
   * none of it is downloaded to open the app. Absent until there are targets to size a meal to.
   */
  const myMealsSource: MyMealsSource | null = profile?.id && macros ? {
    context: {
      profileId: profile.id, targets: macros,
      mealsPerDay: profile.meals_per_day, includeSnacks: profile.include_snacks,
      skipBreakfast: skipsBreakfast(profile),
      dietaryPreferences: mealRestrictionsOf(profile), dislikedFoods: effectiveDislikedFoods,
      todayDate: getSessionDateContext(profile.id).date, pools: mealPools,
    },
    reload: async () => { if (profile?.id) setMealPools(await getPools(profile.id)) },
  } : null
  /**
   * A NEW EQUIPMENT CHOICE STARTS THE LIST AGAIN (kit-change.ts
   * `clearKitStatements`). Awaited by Profile before it offers the rebuild, so
   * the plan is never rebuilt around the old choice's list.
   */
  const handleEquipmentChoiceChanged = async (): Promise<void> => {
    if (!profile?.id || kitFactsOnFile.length === 0) return
    await clearKitStatements(kitFactsOnFile)
    await reloadMemory(profile.id)
  }
  const [devOverrideWeek, setDevOverrideWeek] = useState<number | null>(null)
  const [devOverrideDay, setDevOverrideDay] = useState<string | null>(null)
  const [devBypassLocks, setDevBypassLocks] = useState(false)

  // ---------------------------------------------------------------------
  // FAT LOSS STALLING (11 Dec 2026, the coaching rulebook's rank 10; useFatLossTrend.ts). The app reads the trend ONCE
  // and hands the same reading to Nutrition's one-line offer and to the coach (the offer, so a Not now holds on both),
  // and one controller writes for both. The hook re-reads on a quiet starting or ending and at local midnight.
  // ---------------------------------------------------------------------
  const fatLossState = useFatLossTrend({
    profile, weightKg: targetWeightAnchorKg ?? profile?.weight_kg, ready: !isRestoring, logsVersion,
    patch: (patch, forId) => patchProfileFor(forId, patch),
  })
  const fatLossOffer = fatLossState.offer
  const fatLossController = fatLossState.controller
  const handleFatLossDecline = fatLossState.decline
  const targetDay = fatLossState.targetDay
  useEffect(() => { setDayOnScreen(targetDay) }, [targetDay])

  // THE STORED FAT-LOSS CHANGE FOLLOWS THE GOAL (the lead's review, 11 Dec 2026; calorie-adjustment.ts): leaving fat
  // loss (another goal, or Pregnant ticked) clears it; arriving at fat loss starts it afresh, dated today, so "dieting
  // since" is the day fat loss began, never the account's start. Only a CHANGE seen while the app runs writes; the first
  // read of a profile is where it already is.
  const nutritionGoalNow = profile ? nutritionGoalOf(profile) : null
  const lastNutritionGoalRef = useRef<{ id: string; goal: string | null } | null>(null)
  useEffect(() => {
    if (isRestoring || !profile?.id) return
    const last = lastNutritionGoalRef.current
    lastNutritionGoalRef.current = { id: profile.id, goal: nutritionGoalNow }
    if (!last || last.id !== profile.id) return
    const next = adjustmentOnGoalChange(last.goal, nutritionGoalNow, targetsToday(profile.id))
    if (next === undefined) return
    const id = profile.id
    void saveCalorieAdjustment(id, next).then(r => { if (r === 'saved') patchProfileFor(id, { calorie_adjustment: next }) }).catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRestoring, profile?.id, nutritionGoalNow])


  /**
   * Bumped when the coach logs steps from chat, so Home's Steps cell re-reads
   * instead of sitting on the number it loaded on mount. (Was the Exercise
   * tab's StepsRow until 6 Sep 2026; the row moved, the signal moved with
   * it — see VISION-ARCHITECTURE §5.1a.)
   *
   * The same shape as logsVersion, and for the same reason it exists: a write
   * that lands in the database and not on the screen is indistinguishable from
   * one that failed. (onWaterChanged is declared on ChatAssistant and passed
   * by NOBODY — chat water logs have this exact bug today. Not fixed here,
   * flagged in the plan, but very much the reason this line is not skipped.)
   */
  const [stepsVersion, setStepsVersion] = useState(0)
  /**
   * Everything the CHAT tab reads for itself, versioned.
   *
   * Chat is the only tab with forceMount — it stays alive across tab switches
   * so the conversation survives — which means it never gets the fresh mount
   * and fresh read every other tab gets for free. Without this it reads its
   * workout history, favourites and step count once per session and quotes
   * them for the rest of the day.
   *
   * Bumped from every source that changes one of those, including the ones
   * that happen on OTHER tabs.
   */
  const [coachDataVersion, setCoachDataVersion] = useState(0)
  /**
   * TODAY'S EXERCISE LIST STAYS LIVE ON EVERY TAB WHILE A WATCH IS IN USE (his report 10 Dec 2026: a swap or an added
   * exercise did not reach the watch, and a set from the watch did not log). The list is what sends the watch today's
   * session and what saves the watch's sets with its own ticks, and it was drawn only while Exercise was open: a swap in
   * the chat, or a set ticked while the phone showed Home, waited for it. In the phone app, for four hours from the
   * watch's last word (watch-sync.ts keepExerciseLive), Exercise is kept drawn and hidden, as the chat always is.
   */
  const [exerciseLive, setExerciseLive] = useState(() => keepExerciseLive(isPhoneApp(), watchLastSeen(), Date.now()))
  useEffect(() => {
    if (!isPhoneApp()) return
    let gone = false
    // THE LAST ANSWER ABOUT A WATCH IN REACH, used until the next one lands (the lead's review of W8, item 3): worked out
    // without it, every check drew the list false and then true again, which remounted Exercise on every tab, restarted
    // its reads and sent the watch two notes a minute.
    let connectedNow = false
    // A WATCH IN REACH counts as in use (his report 13 Dec 2026): asked only once this phone has heard our watch app.
    const check = () => {
      const seen = watchLastSeen()
      setExerciseLive(keepExerciseLive(true, seen, Date.now(), connectedNow))
      if (seen == null) return
      void import('@/lib/watch-bridge').then(m => m.watchConnected()).then(connected => {
        connectedNow = connected
        if (!gone) setExerciseLive(keepExerciseLive(true, watchLastSeen(), Date.now(), connected))
      }).catch(() => {})
    }
    check()
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    globalThis.addEventListener?.(WATCH_SEEN, check)
    document.addEventListener('visibilitychange', onVisible)
    const every = setInterval(check, 60_000)
    return () => { gone = true; globalThis.removeEventListener?.(WATCH_SEEN, check); document.removeEventListener('visibilitychange', onVisible); clearInterval(every) }
  }, [])
  const bumpCoachData = () => setCoachDataVersion(v => v + 1)

  // AN EMAILED LINK (23 Nov 2026, docs/plans/account-signin.md). A reset link opens "Set a new password" INSTEAD of
  // the start: the link signs this page in as its account, and starting first would read this phone's old plan
  // under it. A confirmation link, or one that had expired, says so once on the app.
  const [recoveryOpen, setRecoveryOpen] = useState(AUTH_LINK_AT_LOAD?.kind === 'recovery')
  const [accountNotice, setAccountNotice] = useState<string | null>(
    AUTH_LINK_AT_LOAD?.kind === 'email-confirmed' ? 'Your email is confirmed. Your plan is saved to it, and you can sign in with it on any phone.'
      : AUTH_LINK_AT_LOAD?.kind === 'link-failed' ? `${AUTH_LINK_AT_LOAD.message} Open Profile, then Account, to send a new one.`
        : null,
  )

  useEffect(() => {
    if (recoveryOpen) return
    restoreSession()
  }, [])

  // Initial route (VISION-ARCHITECTURE.md §5 — the dashboard is the settled
  // answer to vision doc Q1, no longer the interim training-day/last-tab
  // heuristic LAYOUT-DESIGN.md §5.3 used before the dashboard existed).
  // Runs once, only when the hash doesn't already encode a tab (a deep link
  // or a back-navigation must never be overridden) — lands every returning
  // profile (restored OR freshly onboarded) on Dashboard; it owns its own
  // honest empty states for a brand-new profile, so there's no separate
  // "first launch" branch to encode here.
  const initialTabAppliedRef = useRef(false)
  useEffect(() => {
    if (initialTabAppliedRef.current || isRestoring || !profile?.id) return
    initialTabAppliedRef.current = true
    if (isKnownTabHash(hash)) return
    window.location.hash = tabHash('dashboard')
  }, [isRestoring, profile?.id, hash])

  const healthInCopy = useRef<string | null>(null)
  // KEEP THE APP AS IT IS NOW, FOR THE NEXT OPEN (31 Oct 2026, boot-cache.ts). After the start has settled, and
  // again after anything it draws from changes, half a second after the last change.
  useEffect(() => {
    if (isRestoring || !storedProfile?.id) return
    // A health answer is in the copy at once: closed in the half second after a tick, the app had reopened on his lifting.
    const healthNow = `${storedProfile.health_symptoms_at}|${storedProfile.gp_cleared_on}|${storedProfile.gp_walks_since}|${gpHoldState(storedProfile)}`
    const wait = healthInCopy.current === healthNow ? 500 : 0
    healthInCopy.current = healthNow
    const keep = () => {
      saveBootSnapshot({
        profile: healthForCopy(storedProfile), facts: memoryFacts, exclusions: exerciseExclusions, macros,
        latestWeightKg, targetWeightAnchorKg, exercisePlan: storedExercisePlan, mesocycle: storedMesocycle, mesocycleCreatedAt, pools: storedMealPools,
      })
    }
    if (wait === 0) { keep(); return }
    const t = setTimeout(keep, wait)
    return () => clearTimeout(t)
  }, [isRestoring, storedProfile, memoryFacts, exerciseExclusions, macros, latestWeightKg, targetWeightAnchorKg, storedExercisePlan, storedMesocycle, mesocycleCreatedAt, storedMealPools])

  // MACROS FOLLOW THE BODY THEY WERE CALCULATED FROM — audit §2.1.
  //
  // Editing weight, age, height, sex, activity or goal on the Profile screen
  // used to leave the calorie and protein targets exactly as they were until
  // the next cold start. The old behaviour was documented in ProfileScreen as
  // "live target recalculation off an arbitrary field edit is a separate
  // feature", which is a defensible thing to decide and not what the app
  // appears to do: it shows the new weight and the old targets on the same
  // screen, and only the numbers on one of them are true.
  //
  // Deliberately the SAME call as restoreSession's, including the
  // threshold-gated weight anchor — recomputing off the raw latest reading
  // here would make an edit produce a different number than a reload does,
  // which is a worse bug than the one being fixed.
  //
  // targetWeightAnchorKg is state, not a fresh lookup: the anchor only moves
  // on a real trend, and re-querying it on every field edit would let a noisy
  // weigh-in retune calories through the back door.
  // ONE LIST, NAMED, so the change-detector and the cause-detector cannot
  // disagree. The first version of the cause read `split('|')[5]` for the goal
  // — correct on the day and silently wrong the moment anybody reorders this
  // array, with no test able to see it. Naming the keys makes the position
  // derived rather than remembered.
  // A FAT-LOSS CHANGE HE SAID YES TO (11 Dec 2026, calorie-adjustment.ts) moves the target too. It is an object, so
  // it is compared as JSON: String() of any object is "[object Object]" and would never see it change.
  const MACRO_INPUT_KEYS = ['weight_kg', 'age', 'height_cm', 'gender',
    'activity_level', 'fitness_goal', 'calorie_adjustment'] as const
  // AND WHETHER TODAY IS A MAINTENANCE-BREAK DAY (the lead's review, 11 Dec 2026): a break that starts or ends while the
  // app is open moves the target at local midnight (targetDay, below), not on the next unrelated change.
  const breakToday = profile?.id ? onMaintenanceBreak(readCalorieAdjustment(profile.calorie_adjustment), targetDay ?? targetsToday(profile.id)) : false
  const macroInputs = profile
    ? [...MACRO_INPUT_KEYS.map(k => k === 'calorie_adjustment' ? JSON.stringify(profile[k] ?? null) : String(profile[k] ?? '')), String(breakToday)].join('|')
    : null
  const lastMacroInputsRef = useRef<string | null>(null)
  useEffect(() => {
    if (isRestoring || !profile || macroInputs == null) return
    // Skip the first pass — restoreSession has already computed these, and
    // recomputing immediately would just be the same numbers again.
    if (lastMacroInputsRef.current === null) { lastMacroInputsRef.current = macroInputs; return }
    if (lastMacroInputsRef.current === macroInputs) return
    const previousMacroInputs = lastMacroInputsRef.current
    lastMacroInputsRef.current = macroInputs
    const targets = computeTargets(profile, {
      latestWeightKg: targetWeightAnchorKg ?? profile.weight_kg,
    })
    setMacros(targets)
    // AND SAY SO. Added 17 Sep 2026 with the goal change, because that is
    // what exposed it: `fitness_goal` is one of the inputs above, and
    // macro-calculator reads the goal for the deficit, the carb prescription
    // and the label — so switching from fat loss to muscle growth moves every
    // number on the Nutrition tab. Before this it moved them SILENTLY.
    //
    // The three lines are the ones handleWeightLogged has always had; this
    // path never got them, so a weigh-in explained itself and every other
    // input change did not. Ashley's standing rule is that the app says what
    // changed in plain words, and it was being kept on one path out of four.
    //
    // SAFE TO RUN AFTER A CALLER THAT ALREADY SNAPSHOTTED (the split change does):
    // snapshotTargetsIfChanged
    // compares against the last stored row and returns changedFromPrior: false
    // when the numbers match, so the notice is written once, not twice.
    // THE CAUSE IS DERIVED FROM WHICH INPUT MOVED, not assumed. This effect
    // fires for seven different fields, and until 17 Sep 2026 the sentence
    // said "with your recent weigh-ins" for all of them — so changing your
    // goal blamed weigh-ins that had not happened. The previous input string
    // is already held for the skip-if-unchanged test, so the answer is
    // readable rather than guessable.
    const priorInputs = (previousMacroInputs ?? '').split('|')
    const nowInputs = macroInputs.split('|')
    const changed = (key: typeof MACRO_INPUT_KEYS[number]) => {
      const i = MACRO_INPUT_KEYS.indexOf(key)
      return priorInputs[i] !== undefined && priorInputs[i] !== nowInputs[i]
    }
    // The goal wins when both moved: a goal change is what a person would say
    // happened, and its rebuild covers the rest anyway. Same precedence
    // detectPlanInvalidation uses for the same reason.
    const cause: TargetMoveCause =
      changed('fitness_goal') ? 'goal' : changed('weight_kg') ? 'weigh_in' : changed('calorie_adjustment') || priorInputs[MACRO_INPUT_KEYS.length] !== nowInputs[MACRO_INPUT_KEYS.length] ? 'fat_loss_change' : 'settings'
    if (profile.id) {
      const profileId = profile.id
      if (!anchorUnknownRef.current) snapshotTargetsIfChanged(profileId, profile, targets, targetWeightAnchorKg).then(result => {
        const moved = result.previous && targets ? targetsMoved(result.previous, targets, cause) : null
        // Only onto the person still on screen (B6 second review, 8): a snapshot that lands after a sign-in switch or
        // New Plan says nothing to the next person, as the restore's twin of this line already holds.
        if (result.changedFromPrior && moved && shownProfileId.current === profileId) {
          setAdaptationMessages(prev => [...prev, { text: moved }])
        }
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [macroInputs, isRestoring])

  // Remember the last tab a user actually landed on, for the next cold start.
  useEffect(() => {
    if (route.kind !== 'tab') return
    try {
      localStorage.setItem(LAST_TAB_KEY, route.tab)
    } catch { /* ignore */ }
  }, [route])

  // THE START, WITH A KEPT COPY ON SCREEN (31 Oct 2026, boot-cache.ts). With none, every one of these answers
  // "behave as before": swap everything in, show the wall on a failure.
  /** Is this value still the one drawn from the kept copy? With no copy, always (the server's answer goes in). */
  const stillAsKept = <T,>(cur: T, kept: T | undefined): boolean => !boot || Object.is(cur, kept)
  const keptOnScreen = () => !!boot
  const startRetryArmedRef = useRef(false)
  /** A start that could not reach the server, with the copy on screen: ask again the moment the phone is online. */
  const retryStartWhenOnline = () => {
    console.error('The start could not reach the server')
    if (startRetryArmedRef.current) return
    startRetryArmedRef.current = true
    window.addEventListener('online', () => { startRetryArmedRef.current = false; void restoreSession() }, { once: true })
  }

  const restoreSession = async () => {
    // SIGN IN BEFORE READING ANYTHING. Every table is scoped to auth.uid()
    // now, so a client with no session reads zero rows — indistinguishable,
    // from inside the app, from a person who has no profile yet. Getting this
    // order wrong would silently send returning users back through onboarding.
    const signIn = await ensureSignedIn()
    if (signIn.error) {
      // WITH THE KEPT COPY ON SCREEN, A FAILED START IS NOT A WALL (31 Oct 2026): she can read her plan with no
      // signal. The server is asked again the moment the phone is back online.
      if (keptOnScreen()) { retryStartWhenOnline(); return }
      setAuthError(signIn.error)
      setIsRestoring(false)
      return
    }

    const storedId = localStorage.getItem(STORAGE_KEY)

    // Claim before reading. A profile from before accounts existed has no
    // owner, and an unowned row is readable by nobody — including the person
    // whose row it is. claim_profile only touches rows still unowned, so this
    // is a no-op for everyone else and safe to run on every load.
    //
    // ONCE PER PHONE (31 Oct 2026, app start): it was a round trip on every open, before anything else could be
    // read. Once this phone has read its profile back, the row is owned and the claim can only answer "no change".
    if (storedId && !hasClaimedOnThisPhone(storedId)) await claimProfile(storedId)

    // Ask the database who this account owns rather than trusting
    // localStorage alone: someone who signed in with an email on a new device
    // has no stored id at all, and their profile is still theirs.
    //
    // ONLY FOR AN ACCOUNT WITH AN EMAIL, and that guard is doing real work.
    // "New Plan" abandons the old profile by clearing the stored id while
    // leaving the row — which this account still owns. Without the guard, the
    // very next load would find that row and restore the plan the user had
    // just chosen to replace. An anonymous session with no stored id has
    // nothing legitimate to restore; an email session is the only way to
    // arrive at a session that deliberately owns a profile you have no local
    // record of.
    const ownedId = storedId ?? (signIn.email ? await findOwnedProfileId() : null)
    if (!ownedId) {
      setIsRestoring(false)
      void shouldAskForEmail().then(setAskForEmail)
      return
    }
    if (ownedId !== storedId) localStorage.setItem(STORAGE_KEY, ownedId)

    // EVERYTHING THE START NEEDS, ASKED FOR AT ONCE (31 Oct 2026, Ashley: "When I first open the app, it takes a few
    // seconds to load"). The profile, the plan, the meals, what she has said, the latest weigh-in and the target's
    // weight were six answers in a row, about 1.8 s on a phone where each takes 300 ms (verify:app-boot). They all
    // key on the profile id alone, so they go together; each is used exactly as before. The latest weigh-in feeds
    // the target's weight only as its fallback, so it is handed over as a promise and awaited only there.
    const quiet = <T,>(p: PromiseLike<T>): Promise<T> => { const q = Promise.resolve(p); q.catch(() => {}); return q }
    const profileP = quiet(supabase.from('fitness_profiles').select('*').eq('id', ownedId).maybeSingle())
    const startReadsP = quiet(Promise.all([
      readPools(ownedId),
      supabase.from('exercise_plans').select('*').eq('profile_id', ownedId),
      restoreMesocycle(ownedId),
      // What the person has said, read WITH the plan rather than after it:
      // the block checks further down can rebuild weeks, and they run before
      // React has any state to derive a kit from. A failed read falls back to
      // the tier alone, as before any of this existed, and says so.
      getActiveFacts(ownedId).catch(err => {
        console.error('Could not read what you have told the app:', err)
        return [] as UserFactRow[]
      }),
    ]))
    // STRICT (8 Nov 2026): a failed read rejects, so it can never pass for "never weighed in" below.
    const latestWeightP = quiet(getLatestWeightKg(ownedId, true))
    // The fallback is the profile's own weight when there is no weigh-in, as it always was. Started before the
    // profile has answered (its fallback waits on both), so it is not a second round trip after it.
    const effectiveTargetWeightP = quiet(getEffectiveTargetWeightKg(
      ownedId,
      // quiet(): a failed weigh-in read rejects this, and it is awaited only on the branch that uses it.
      quiet(Promise.all([latestWeightP, profileP]).then(([w, { data: row }]) => w ?? (row?.weight_kg == null ? undefined : Number(row.weight_kg)))),
      { frozen: quiet(profileP.then(({ data: row }) => isPregnant(row as UserProfile | null))) },
    ))
    const { data: profileRow, error: profileError } = await profileP

    // A READ THAT FAILED IS NOT "NO PROFILE" (31 Oct 2026). It was treated as one: opening the app with no signal
    // wiped the stored profile id and sent her to setup, after which the phone no longer knew whose plan it held.
    // Now the kept copy stays on screen, or, with none, she is told the truth and offered Try again.
    if (profileError) {
      console.error('Reading the profile at start failed:', profileError)
      if (keptOnScreen()) { retryStartWhenOnline(); return }
      setStartError(START_UNREACHABLE)
      setIsRestoring(false)
      return
    }
    if (profileRow) markClaimedOnThisPhone(ownedId)
    if (!profileRow) {
      localStorage.removeItem(STORAGE_KEY)
      // The row is genuinely gone (the read worked and found nothing): the kept copy is not hers to show either.
      if (boot) setProfile(null)
      setIsRestoring(false)
      return
    }

    // Ashley's ruling, 30 Aug 2026: existing users keep everything and are
    // ASKED for an email next time they open the app, dismissibly — not
    // walled behind a login screen mid-training-block.
    void shouldAskForEmail().then(setAskForEmail)
    // TODAY IS A DAY IT WAS USED (his ruling 26 Nov 2026): an account unused for two years is deleted, warned first.
    void markProfileActive(profileRow.id, todayLocal(), typeof profileRow.last_active_on === 'string' ? profileRow.last_active_on : null)

    const healthScreen = healthScreenFrom(profileRow, profileRow.id)
    const savedProfile: UserProfile = {
      id: profileRow.id,
      // Number(null) is 0, not undefined — that silently turned "never given"
      // back into a fabricated measurement right at the restore boundary,
      // undoing the whole absence fix for every returning user. age/gender
      // pass through as-is (already null | T from Postgres); height/weight
      // need the Number() cast for real values but must skip it for null.
      // THE AGE IS TODAY'S (his 9 Nov option 1): worked out from the date of birth when one was picked, so it goes up
      // on a birthday. `select('*')` above needs no column to exist, so this reads the same before the migration.
      age: currentAge(profileRow.date_of_birth, profileRow.age),
      date_of_birth: profileRow.date_of_birth ?? undefined,
      gender: profileRow.gender ?? undefined,
      height_cm: profileRow.height_cm == null ? undefined : Number(profileRow.height_cm),
      weight_kg: profileRow.weight_kg == null ? undefined : Number(profileRow.weight_kg),
      activity_level: profileRow.activity_level,
      fitness_goal: profileRow.fitness_goal,
      training_days: profileRow.training_days,
      preferred_time: profileRow.preferred_time,
      dietary_preferences: profileRow.dietary_preferences || [],
      session_duration_preference: profileRow.session_duration_preference || '45-60',
      workout_split_preference: profileRow.workout_split_preference || 'ai_recommendation',
      // ONE METHOD (his ruling 25 Nov 2026, "Take it out"): a profile saved on the old day-by-day mode reads as Standard.
      macro_calculation_mode: 'STANDARD_STATIC',
      equipment_access: profileRow.equipment_access || 'full_gym',
      training_style: profileRow.training_style || 'hybrid',
      training_experience: profileRow.training_experience || 'novice',
      coaching_persona: profileRow.coaching_persona || 'supportive',
      recovery_capacity: profileRow.recovery_capacity || 'moderate',
      conditioning_preference: profileRow.conditioning_preference || 'tolerate',
      // No `|| default` — absent means never asked, which isStartingOut
      // reads as "keep the plan they have". A default here would answer for
      // them (see the start_preference migration).
      start_preference: profileRow.start_preference ?? undefined,
      // Absent before its migration (`select('*')` needs no column): read as none.
      enjoyed_activities: Array.isArray(profileRow.enjoyed_activities) ? profileRow.enjoyed_activities : [],
      // What a doctor has said to watch (health-conditions.ts), absent before its migration: read as none.
      health_conditions: Array.isArray(profileRow.health_conditions) ? profileRow.health_conditions : [],
      // Setup's health screen (gp-hold.ts): absent or null is never asked; unreadable is marked; an answer this phone still
      // has to send is laid over them, so a tick that has not reached the server still holds the plan.
      health_symptoms: healthScreen.health_symptoms ?? null,
      health_symptoms_on: healthScreen.health_symptoms_on ?? null,
      health_symptoms_at: healthScreen.health_symptoms_at ?? null,
      gp_cleared_on: healthScreen.gp_cleared_on ?? null,
      gp_walks_since: healthScreen.gp_walks_since ?? null,
      current_training: healthScreen.current_training ?? null,
      current_training_at: healthScreen.current_training_at ?? null,
      // The due date (pregnancy, 15 Nov 2026), absent before its migration: read as none.
      due_date: typeof profileRow.due_date === 'string' ? profileRow.due_date : null,
      // The allergy card (18 Nov 2026), absent before its migration: read as none.
      allergies: allergiesOf({ allergies: profileRow.allergies }),
      // The coach's running memory of the chat (chat-summary.ts). Written to the profile since 17 Nov 2026 and never
      // read back: on a new phone, or after the browser cleared its storage, the summary in the database was ignored
      // (test:profile-restore, red from the day the column was added). Absent before its migration runs.
      chat_summary: profileRow.chat_summary && typeof profileRow.chat_summary === 'object' ? profileRow.chat_summary : null,
      // The running goal (running.ts), absent before its migration: read as none.
      running_goal: typeof profileRow.running_goal === 'string' ? profileRow.running_goal : null,
      running_race_date: typeof profileRow.running_race_date === 'string' ? profileRow.running_race_date : null,
      running_base_minutes: typeof profileRow.running_base_minutes === 'number' ? profileRow.running_base_minutes : null,
      // Cardio days a week (cardio-days.ts), absent before its migration: read as none asked.
      cardio_days_per_week: typeof profileRow.cardio_days_per_week === 'number' ? profileRow.cardio_days_per_week : null,
      // The training he enjoys (workout-types.ts), absent before its migration: read as none picked.
      enjoyed_training: Array.isArray(profileRow.enjoyed_training) ? profileRow.enjoyed_training : [],
      // Helping test the app (tester toolkit, 25 Nov 2026): the date they agreed, null when not a tester, and ABSENT
      // (undefined) before its migration, so the tester log is never switched off by a read that did not say.
      tester_since: 'tester_since' in profileRow ? (typeof profileRow.tester_since === 'string' ? profileRow.tester_since : null) : undefined,
      // Slice 4's two settings, absent before their migration: read as the defaults.
      meal_variety: profileRow.meal_variety === 'some' || profileRow.meal_variety === 'same' ? profileRow.meal_variety : 'variety',
      show_numbers: profileRow.show_numbers !== false,
      meals_per_day: profileRow.meals_per_day ?? 3,
      include_snacks: profileRow.include_snacks ?? true,
      batch_cooking: profileRow.batch_cooking ?? true,
      // Read through its own reader: a json column, absent before its migration (`select('*')` needs no column).
      meals_elsewhere: readMealsElsewhere(profileRow.meals_elsewhere),
      // A plan pause (his "Add a pause"), absent before its migration: read as running.
      plan_paused_since: typeof profileRow.plan_paused_since === 'string' ? profileRow.plan_paused_since : null,
      // A fat-loss change he said yes to (calorie-adjustment.ts), through its own reader: absent before its migration.
      calorie_adjustment: readCalorieAdjustment(profileRow.calorie_adjustment),
      cooking_time_preference: profileRow.cooking_time_preference || 'moderate',
      // Meal-realism round, part 3: onboarding's optional food-preference
      // answers — see the field docs on UserProfile in types.ts.
      favorite_cuisines: profileRow.favorite_cuisines || [],
      disliked_foods: profileRow.disliked_foods || [],
      breakfast_style: profileRow.breakfast_style || undefined,
      // Vision-architecture patch round, fix 2: injuries (onboarding's
      // body-part codes: 'lower_back'/'knees'/...) and exercise_exclusions
      // (ban_exercise's exact exercise names) used to share this one
      // column — reading exercise_exclusions back as "injuries" meant a
      // ban silently corrupted the injury list with an exercise name that
      // never matches INJURED_JOINTS, and vice versa at onboarding. Now a
      // dedicated column.
      injuries: profileRow.injuries || [],
      // Vision-architecture patch round, fix 6: read the known-lift columns
      // back so a reload doesn't silently revert to "no known lifts,
      // calibration week 1" after onboarding collected real numbers.
      skip_calibration_week: profileRow.skip_calibration_week ?? false,
      known_squat_kg: profileRow.known_squat_kg != null ? Number(profileRow.known_squat_kg) : undefined,
      known_bench_kg: profileRow.known_bench_kg != null ? Number(profileRow.known_bench_kg) : undefined,
      known_deadlift_kg: profileRow.known_deadlift_kg != null ? Number(profileRow.known_deadlift_kg) : undefined,
      display_name: profileRow.display_name || '',
      // MAPPED HERE OR IT DOES NOT EXIST. restoreSession builds the profile
      // column by column, so anything missing from this list is silently
      // undefined for the whole session however faithfully the database
      // stores it. Absent stays absent (?? null, never 0) — a zero would be
      // a target of no steps rather than "never set one".
      daily_step_target: profileRow.daily_step_target ?? null,
      // THE EIGHT THAT WERE SAVED AND NEVER READ BACK. All written correctly
      // — water-store.ts, load-ceiling-prompt.ts, handleMacroSplitChange —
      // and all undefined for the whole session because this list did not
      // name them. Every one is `?? null`/`?? undefined`, never `?? 0` and
      // never Number(): this function's own top comment exists because
      // coercing a null to a number turned "never given" back into a
      // fabricated measurement at exactly this boundary. A 0 ceiling is a
      // trainee who can lift nothing; a 0 protein target is a diet.
      max_dumbbell_kg: profileRow.max_dumbbell_kg ?? null,
      max_single_implement_kg: profileRow.max_single_implement_kg ?? null,
      max_improvised_kg: profileRow.max_improvised_kg ?? null,
      load_ceilings_declined: profileRow.load_ceilings_declined ?? null,
      macro_split_preset: profileRow.macro_split_preset ?? undefined,
      macro_protein_per_kg: profileRow.macro_protein_per_kg ?? undefined,
      macro_fat_percent: profileRow.macro_fat_percent ?? undefined,
      water_target_ml: profileRow.water_target_ml ?? undefined,
      concurrent_activities: profileRow.concurrent_activities || [],
      weekly_schedule: profileRow.weekly_schedule || {},
      created_at: profileRow.created_at || new Date().toISOString(),
      bmr: Number(profileRow.bmr),
      tdee: Number(profileRow.tdee),
      calorie_target: Number(profileRow.calorie_target),
      protein_g: Number(profileRow.protein_g),
      carbs_g: Number(profileRow.carbs_g),
      fat_g: Number(profileRow.fat_g),
    }
    // A LEVEL OR INJURIES LIST NOT READ STAYS NOT KNOWN (P3b, the lead's review item 10): the fills above keep the plan
    // buildable, and the mark keeps every fail-safe reader (jumps, the calibration ramp, catch-up) from reading a fill
    // as a known novice with nothing flagged. Both columns are NOT NULL in the database, so this marks only a read that
    // came back without them.
    if (!profileRow.training_experience) (savedProfile as { [LEVEL_NOT_READ]?: boolean })[LEVEL_NOT_READ] = true
    if (!Array.isArray(profileRow.injuries)) (savedProfile as { [INJURIES_NOT_READ]?: boolean })[INJURIES_NOT_READ] = true
    if (!Array.isArray(profileRow.health_conditions)) (savedProfile as { [HEALTH_NOT_READ]?: boolean })[HEALTH_NOT_READ] = true
    if (gpHoldState(healthScreen) === 'not_known') (savedProfile as { [SYMPTOMS_NOT_READ]?: boolean })[SYMPTOMS_NOT_READ] = true

    const restoredExclusions: string[] = profileRow.exercise_exclusions || []
    setExerciseExclusions(restoredExclusions)

    const [restoredPools, { data: exerciseRows }, fullMesocycle, restoredFacts] = await startReadsP
    // The same two functions as the derivation at the top of this component,
    // so the cold-load chain and every tab read the same kit.
    const restoredProfile: UserProfile = profileWithKit(savedProfile, compileKitStatements(restoredFacts))

    let restoredExercises: WorkoutDay[] = []
    let restoredMesocycle: MesocycleWeek[] = []

    if (fullMesocycle && fullMesocycle.weeks.length > 0) {
      // Full-fidelity path: every week, load/RPE/phase/warmup data intact,
      // exactly as generated. Supersedes the exercise_plans reconstruction
      // below entirely when present.
      restoredMesocycle = fullMesocycle.weeks
      // Live-week detection anchors to the PLAN's creation, not the profile's
      // (C0 Part 6) — a profile created months before its current plan would
      // otherwise open weeks deep into (or past) a cycle it just started.
      setMesocycleCreatedAt(cur => (stillAsKept(cur, boot?.mesocycleCreatedAt) ? fullMesocycle.createdAt : cur))
      const week1 = restoredMesocycle.find(w => w.week_number === 1)
      if (week1) restoredExercises = week1.days
    } else if (exerciseRows) {
      // Legacy fallback for profiles created before mesocycle_weeks existed —
      // reconstructs only the columns exercise_plans actually has (no loads,
      // no phase info, and in practice only ever week 1: persistWeeklyPlan
      // historically ran before the mesocycle state was set, so week_number
      // never got written past 1).
      const hasWeekData = exerciseRows.some(r => r.week_number && r.week_number > 0)
      if (hasWeekData) {
        // The same four strings used to be written out again here. One list,
        // one place: a second literal copy of a label set is how two screens
        // start disagreeing about what week 3 is called.
        const weekLabels = MESOCYCLE_WEEK_LABELS
        const byWeek = new Map<number, Map<string, typeof exerciseRows>>()
        for (const row of exerciseRows) {
          const wk = row.week_number || 1
          if (!byWeek.has(wk)) byWeek.set(wk, new Map())
          const dayMap = byWeek.get(wk)!
          const existing = dayMap.get(row.day) || []
          existing.push(row)
          dayMap.set(row.day, existing)
        }
        for (const [wk, dayMap] of byWeek) {
          const days: WorkoutDay[] = []
          for (const [day, exercises] of dayMap) {
            days.push({
              day,
              focus: exercises[0].focus,
              exercises: exercises.map(r => ({
                id: r.id,
                name: r.name,
                sets: r.sets,
                reps: r.reps,
                rest: r.rest,
                substitution: r.substitution || '',
                movement_pattern: r.movement_pattern || undefined,
                tier: r.tier || undefined,
                fatigue_cost: r.fatigue_cost || undefined,
              })),
            })
          }
          restoredMesocycle.push({
            week_number: wk,
            label: weekLabels[wk - 1] || `Week ${wk}`,
            days,
          })
        }
        restoredMesocycle.sort((a, b) => a.week_number - b.week_number)
        const week1 = restoredMesocycle.find(w => w.week_number === 1)
        if (week1) restoredExercises.push(...week1.days)
      } else {
        const grouped = new Map<string, typeof exerciseRows>()
        for (const row of exerciseRows) {
          const existing = grouped.get(row.day) || []
          existing.push(row)
          grouped.set(row.day, existing)
        }
        for (const [day, exercises] of grouped) {
          restoredExercises.push({
            day,
            focus: exercises[0].focus,
            exercises: exercises.map(r => ({
              id: r.id,
              name: r.name,
              sets: r.sets,
              reps: r.reps,
              rest: r.rest,
              substitution: r.substitution || '',
              movement_pattern: r.movement_pattern || undefined,
              tier: r.tier || undefined,
              fatigue_cost: r.fatigue_cost || undefined,
            })),
          })
        }
      }
    }

    // WAITING FOR A GP: the checks further down (heavier weights, block starts) read walks too, never the lifting plan a
    // rebuild has not replaced yet.
    // (What is stored, for the plan in hand: an old profile with no stored weeks has none.)
    const weeksAsStored = fullMesocycle ? restoredMesocycle : []
    if (onEasyWalks(restoredProfile)) {
      const today = getLocalDateString(getAppNow(ownedId))
      // The save that made it walks never landed: owed again (saveHeldPlanAgain).
      heldPlanOwed.current = waitsForGp(restoredProfile) && trainingStillStored(restoredMesocycle, fullMesocycle?.createdAt ?? restoredProfile.created_at, today)
      if (heldPlanOwed.current) setHeldPlanOwedSeen(n => n + 1)
      restoredMesocycle = planUnderGpHold(restoredMesocycle, restoredProfile, { planCreatedAt: fullMesocycle?.createdAt ?? restoredProfile.created_at, today, loggedToday: setsLoggedToday(getLocalSetsForDate(ownedId, today).rows) })
      restoredExercises = walksOnly([{ week_number: 1, label: '', days: restoredExercises } as MesocycleWeek])[0].days
    }
    // Sent if it is still the newer answer; where another phone's is, that one stands here too.
    void sendPendingHealthScreen(ownedId).then(now => { if (now) setProfile(prev => (prev && prev.id === ownedId && sameHealthAnswers(prev, savedProfile) ? withHealthAnswers(prev, now) : prev)) })

    // Living targets (M0): computed on read from the profile + the latest
    // weigh-in, never from the frozen fitness_profiles macro columns (still
    // written at onboarding for back-compat; nothing reads them anymore).
    // A FAILED WEIGH-IN READ IS NOT "NEVER WEIGHED IN" (8 Nov 2026). It was: the backfill below then wrote the
    // sign-up weight over a real weigh-in on the sign-up date, and the target fell back to the sign-up weight and was
    // saved and announced as a move. Unread, nothing here writes, records or announces, and what is on screen stays.
    let weighInsUnread = false
    let restoredWeight = await latestWeightP.catch(() => { weighInsUnread = true; return null })
    // Fix 1c (ux-sweep), existing-profile half: a profile from before the
    // onboarding-seed fix above still has zero daily_metrics rows. Lazy
    // check-on-load backfill (matches this app's existing convention, e.g.
    // checkAndRevertExpiredAdaptations) — one dated seed row, same pipeline,
    // so it never needs a standalone migration to reach in-flight accounts.
    if (!weighInsUnread && restoredWeight == null && restoredProfile.weight_kg) {
      try {
        await upsertDailyMetric({
          profile_id: restoredProfile.id!,
          date: (restoredProfile.created_at ?? new Date().toISOString()).slice(0, 10),
          weight_kg: restoredProfile.weight_kg,
        })
        restoredWeight = restoredProfile.weight_kg
      } catch (err) {
        console.error('Backfilling onboarding weigh-in failed:', err)
      }
    }
    // targetWeightAnchorKg (not restoredWeight) drives the actual target
    // number — a threshold-gated 7-day average, so a single noisy reading
    // doesn't retune calories on its own. See getEffectiveTargetWeightKg's
    // doc comment.
    // Read at the top, with the rest. Its fallback is the same figure this line used to pass (the latest
    // weigh-in, else the profile's weight). The one difference is the rare backfill above: its row is now written
    // after the read rather than before, and the figure it writes IS that fallback, so the answer is the same.
    const effectiveTargetWeight = await effectiveTargetWeightP
    const targetsUnread = weighInsUnread || effectiveTargetWeight.unread === true
    // Unread, the targets are drawn from the weight they were last SET from, and only where nothing better is on
    // screen; with that unreadable too, the sign-up weight, for display only (no save, no notice, no anchor).
    const liveTargets = computeTargets(restoredProfile, {
      latestWeightKg: effectiveTargetWeight.weightKg ?? (targetsUnread ? restoredProfile.weight_kg : undefined),
    })

    // Both in one batch, so no render sees the saved profile without its kit.
    //
    // OVER THE KEPT COPY, ONLY WHERE NOTHING CHANGED (31 Oct 2026, boot-cache.ts). With the app drawn from the
    // phone's copy, she may already have changed something before these answers landed; each value is swapped for
    // the server's only while the one on screen is still the one drawn from the copy. And a plan or meals that
    // come back EMPTY while the copy had them is a read that failed, not a deleted plan (New Plan clears the stored
    // id, so it never gets here): the copy stays.
    const keptMeso = boot?.mesocycle ?? []
    const freshMesoMissing = restoredMesocycle.length === 0 && keptMeso.length > 0
    // THE PERSON ON SCREEN IS THIS ONE FROM NOW, not from the next render (B6 sweep, 13 Dec 2026): on a first open with no
    // kept copy, the restore's own answers (the "targets moved" line, the sweep and the chain's messages) can land before
    // React draws the profile, and the guard below then read "nobody" and dropped the first person's own line. Claimed only
    // where the setter just below puts this profile on screen: no kept copy, or the kept person still shown (a reset
    // or another person since then keeps theirs, so B6's cross-profile guard stands).
    if (restoreClaimsScreen(!!boot, shownProfileId.current, boot?.profile?.id ?? null)) shownProfileId.current = savedProfile.id ?? null
    // Whatever else changed on screen meanwhile, his health answers are the server's (with this phone's own kept ones over
    // them) unless he has answered since the app opened: another phone's tick must not wait for the next time it opens.
    setMemoryFacts(cur => (stillAsKept(cur, boot?.facts) ? restoredFacts : cur))
    setProfile(cur => (stillAsKept<UserProfile | null | undefined>(cur, bootProfile) ? savedProfile
      : cur && cur.id === savedProfile.id && sameHealthAnswers(cur, bootProfile) ? withHealthAnswers(cur, healthScreenFrom(profileRow as unknown as Record<string, unknown>, ownedId)) : cur))
    if (!weighInsUnread) setLatestWeightKg(cur => (stillAsKept(cur, boot?.latestWeightKg) ? restoredWeight : cur))
    // A kept copy's targets beat a guess; with no copy, the anchor is left unset rather than set from a fallback.
    if (!targetsUnread) setTargetWeightAnchorKg(cur => (stillAsKept(cur, boot?.targetWeightAnchorKg) ? effectiveTargetWeight.weightKg ?? null : cur))
    // Unread, the weight the target was last SET from is a recorded figure, not a guess: it may stand in where the
    // phone kept none. With neither, the anchor is unknown until a read succeeds.
    else if (!boot && effectiveTargetWeight.weightKg != null) setTargetWeightAnchorKg(effectiveTargetWeight.weightKg)
    anchorUnknownRef.current = targetsUnread && boot?.targetWeightAnchorKg == null && effectiveTargetWeight.weightKg == null
    if (!(targetsUnread && boot?.macros)) setMacros(cur => (stillAsKept(cur, boot?.macros) ? liveTargets : cur))
    if (!(restoredPools.failed && boot)) setMealPools(cur => (stillAsKept(cur, boot?.pools) ? restoredPools.pools : cur))
    // A read that FAILED must not render as "No meal plan generated yet" — that
    // sends someone whose meals exist to regenerate them, and the button they
    // are pointed at deletes and rewrites the plan they still had.
    if (restoredPools.failed && !boot) {
      setMealRegenerateError("I couldn't load your meals just then — that's a connection problem, not a missing plan. Pull down to refresh before regenerating anything.")
    }
    if (!freshMesoMissing) {
      setExercisePlan(cur => (stillAsKept(cur, boot?.exercisePlan) ? restoredExercises : cur))
      // THE SERVER'S PLAN IS THE ONE IN HAND, with whatever he changed on the kept copy meanwhile already in it (restoreMesocycle, plan-live.ts).
      if (savedProfile.id && restoredMesocycle.length > 0 && shownProfileId.current === savedProfile.id) holdPlan(savedProfile.id, restoredMesocycle, false, weeksAsStored)
      setMesocycle(cur => (stillAsKept(cur, boot?.mesocycle) ? restoredMesocycle : cur))
      // The server's plan is in: only now may anything automatic write to it (the testing-week sweep below). Before
      // this the screen may be showing the copy kept on the phone, and a week saved from that copy could go over a
      // newer one on the server.
      setPlanFromServer(restoredMesocycle.length > 0)
    }
    setIsRestoring(false)

    // Goal-proximity nudge (ask-first, never auto-changes anything — see
    // goal-proximity.ts's own doc comment): checked against the same
    // threshold-gated weight the targets themselves just used.
    if (restoredProfile.id) {
      getActiveGoals(restoredProfile.id).then(goals => {
        const weightGoal = goals.find(g => g.metric === 'body_weight_kg')
        if (!weightGoal) return
        const info = effectiveTargetWeight.weightKg == null ? null : describeGoalProximity(effectiveTargetWeight.weightKg, weightGoal)
        if (info && !isGoalProximityDismissed(info.goalId)) {
          setAdaptationMessages(prev => prev.some(m => m.goalId === info.goalId) ? prev : [...prev, { text: info.message, goalId: info.goalId }])
        }
      }).catch(console.error)
    }

    // Persisted per-date meal picks (UX-sweep fix) — a confirmed swap must
    // survive reload, not just live in manualMealPicks React state.
    if (restoredProfile.id) {
      const todayDate = getSessionDateContext(restoredProfile.id).date
      const picksFor = restoredProfile.id
      getMealPicksForDate(picksFor, todayDate).then(picks => { if (shownProfileId.current === picksFor) setManualMealPicks(picks) }).catch(console.error)
    }

    // Lazy check-on-load sweep (no scheduled-job infra exists in this
    // codebase) — ends any injury/equipment adaptation whose stated period has
    // passed, surfacing only a client-authored message, never a model-narrated
    // one.
    //
    // IT RUNS FIRST AND THE BLOCK CHECKS BELOW WAIT FOR IT (9 Oct 2026). It
    // used to be a sibling fire-and-forget: two writers of the same weeks
    // starting from the same snapshot, which is the exact hazard the comment
    // on the chain below describes. And it loads the edit context once — which
    // days are already trained, what is temporarily being eased off — for
    // everything in that chain that rebuilds.
    let sweptMesocycle = restoredMesocycle
    const editContextReady = restoredProfile.id && restoredMesocycle.length > 0
      ? loadPlanEditContext(restoredProfile, restoredMesocycle, fullMesocycle?.createdAt ?? restoredProfile.created_at ?? undefined)
      : null
    // The ease-off read above begins its request as it starts (item 4, 13 Dec 2026); with no read, no request, so a
    // refresh in flight is not superseded by nothing.
    const restoreNewest = editContextReady ? adaptationsOrder.begin() : () => false
    const adaptationSweep = editContextReady
      ? editContextReady.then(async context => {
          try {
            const result = await checkAndRevertExpiredAdaptations(restoredProfile.id!, {
              mesocycle: restoredMesocycle, isProtected: context.isProtected, profile: restoredProfile, exclusions: restoredExclusions, planCreatedAt: fullMesocycle?.createdAt ?? restoredProfile.created_at ?? undefined,
              readFailed: context.readFailed, adaptations: context.adaptations, again: context.again,
            })
            // ONLY ONTO THE PROFILE IT WAS SWEPT FOR (item 4, 13 Dec 2026): a reset or another sign-in since the restore
            // began must not take this plan's weeks or messages.
            const stillShown = shownProfileId.current === restoredProfile.id
            if (result.mesocycle) sweptMesocycle = result.mesocycle
            if (stillShown && result.messages.length > 0) setAdaptationMessages(prev => [...prev, ...result.messages.map(text => ({ text }))])
          } catch (err) {
            console.error(err)
          }
          // Only for the profile it was read for (item 4): a reset or another sign-in since then keeps its own answer. And
          // only while it is the NEWEST answer (13 Dec 2026): a full read (or a whole list written) started during a slow
          // restore stands. An ending is partial and never makes this stale; it is left out on landing (`landed`).
          if (shownProfileId.current === restoredProfile.id && restoreNewest()) {
            setActiveAdaptations(adaptationsOrder.landed(context.adaptations, restoreNewest))
            setAdaptationsKnown(context.adaptationsRead)
          }
          return context
        })
      : null

    // VISION.md Step 4 + Step 5 — same lazy check-on-load sweep pattern as
    // the adaptation-expiry check just above, run right after it. Both fire
    // on the exact same trigger (the live week just became week 1 of a new
    // block) and can both touch the same weeks — Step 4 holds a stalled
    // main lift's LOAD flat, Step 5 holds a low-attendance block's VOLUME
    // flat. Chained with .then(), not run independently: each check's saved
    // write (and the mesocycle array it hands to the next) already includes
    // whatever the previous check just changed. Two independent
    // fire-and-forget calls would each build their patch from the SAME
    // original snapshot and could silently clobber each other's save
    // (and the client state) if both trigger on the same visit — this
    // sequencing is what prevents that, not just the merge-by-week-number
    // pattern each check's own save already uses.
    if (restoredProfile.id && restoredMesocycle.length > 0) {
      const blockCheckPlanCreatedAt = fullMesocycle?.createdAt ?? restoredProfile.created_at ?? new Date().toISOString()
      const blockCheckNow = getAppNow(restoredProfile.id)
      // Hoisted so every stage of the chain can read/update "the mesocycle
      // as patched so far" — each `.then()` below is a separate callback,
      // not nested, so a `const` declared inside one isn't visible to the
      // next; this `let`, declared in the enclosing scope all three close
      // over, is what lets Step 6 see Step 4 and 5's patches without
      // threading them through each promise's resolved value.
      let workingMesocycle = restoredMesocycle
      // Set by the first link and read by the two rebuilds further down.
      let editContext: Awaited<NonNullable<typeof editContextReady>> | null = null
      // ONLY ONTO THE PROFILE IT WAS RESTORED FOR (B6, 13 Dec 2026), as the sweep above: a reset or another sign-in while
      // a check ran keeps its own plan and messages. Each check's own save is this profile's and stands.
      const chainShown = () => shownProfileId.current === restoredProfile.id
      // (Each check saves through plan-live.ts's writeForApp: worked out on the plan in hand, whole days or nothing, and nothing said unless it landed.
      // The screen draws the plan in hand by itself.)
      const landCheck = (result: MesocycleWeek[]) => {
        workingMesocycle = result
      }
      // EACH CHECK HAS ITS OWN CATCH (the lead's #11, startup-step.ts): one that throws is logged and answers "nothing
      // to do", and the checks after it still run on the plan as it stood.
      const chain = startupStep('adaptation sweep', () => adaptationSweep ?? null, null)
        .then(context => {
          editContext = context
          workingMesocycle = sweptMesocycle
          return startupStep('block review', () => checkForBlockReview(restoredProfile.id!, workingMesocycle, restoredProfile, blockCheckPlanCreatedAt, blockCheckNow), { messages: [] as string[] } as Awaited<ReturnType<typeof checkForBlockReview>>)
        })
        .then(blockReviewResult => {
          if (blockReviewResult.mesocycle) {
            landCheck(blockReviewResult.mesocycle)
          }
          if (chainShown() && blockReviewResult.messages.length > 0) setAdaptationMessages(prev => [...prev, ...blockReviewResult.messages.map(text => ({ text }))])

          return startupStep('consistency hold', () => checkForConsistencyHold(restoredProfile.id!, workingMesocycle, restoredProfile, blockCheckPlanCreatedAt, blockCheckNow), { messages: [] as string[] } as Awaited<ReturnType<typeof checkForConsistencyHold>>)
        })
        .then(consistencyResult => {
          if (consistencyResult.mesocycle) {
            landCheck(consistencyResult.mesocycle)
          }
          if (chainShown() && consistencyResult.messages.length > 0) setAdaptationMessages(prev => [...prev, ...consistencyResult.messages.map(text => ({ text }))])

          // A plan can sit above a ceiling its own trainee already stated,
          // because this function did not read those columns back for a
          // while — so every plan generated after someone said "my dumbbells
          // go to 24kg" was built as though they never had. Mapping the
          // columns above fixes the NEXT plan; this fixes the one they are
          // already in, which was Ashley's call over waiting up to sixteen
          // weeks for it to age out.
          //
          // From the ACTIVE week forward only: rewriting a load someone has
          // already trained against would change what their own logs are
          // measured against. Idempotent — it looks for prescribed loads
          // above the ceiling, so after a rebuild there is nothing to find.
          // No context means the plan could not be checked for trained days,
          // and a rebuild that cannot check does not run.
          if (!editContext) return { messages: [], violations: [] }
          const ceilingContext = editContext
          return startupStep('stated ceilings', () => reconcileToStatedCeilings(
            restoredProfile.id!,
            workingMesocycle,
            restoredProfile,
            restoredExclusions,
            getActiveMesocycleWeek(blockCheckPlanCreatedAt, blockCheckNow, workingMesocycle.length),
            ceilingContext,
          ), { messages: [], violations: [] } as Awaited<ReturnType<typeof reconcileToStatedCeilings>>)
        })
        .then(ceilingResult => {
          if (ceilingResult.mesocycle) {
            landCheck(ceilingResult.mesocycle)
          }
          if (chainShown() && ceilingResult.messages.length > 0) setAdaptationMessages(prev => [...prev, ...ceilingResult.messages.map(text => ({ text }))])

          // Vision Step 6 — never patches the mesocycle itself (see
          // load-suggestions.ts's own header comment for why); only ever
          // surfaces a proposal, via the same dashboard banner, now with
          // real Confirm/Decline buttons instead of a plain Dismiss.
          return startupStep('load suggestions', () => checkForLoadSuggestions(restoredProfile.id!, workingMesocycle, restoredProfile, blockCheckPlanCreatedAt, blockCheckNow), { suggestions: [] } as unknown as Awaited<ReturnType<typeof checkForLoadSuggestions>>)
        })
        .then(loadSuggestionResult => {
          if (chainShown() && loadSuggestionResult.suggestions.length > 0) {
            setAdaptationMessages(prev => [
              ...prev,
              ...loadSuggestionResult.suggestions.map(s => ({ text: s.text, loadSuggestionId: s.id })),
            ])
          }

          // Backlog 2b follow-on — offer to rebuild starting weights now that
          // we know what they actually weigh. Like Step 6 above it never
          // patches anything itself; it only ever surfaces an offer.
          //
          // The cheap gate runs HERE rather than inside the check so the
          // getActiveFacts read below only happens for a profile that could
          // actually be offered something — the vast majority of plans hold
          // no 'assumed_body' loads at all and should cost nothing.
          if (!planHasAssumedBodyLoads(workingMesocycle)) return null
          // Read the exclusions fresh rather than closing over
          // compiledExerciseExclusions: that memo is derived from memoryFacts,
          // which reloadMemory populates asynchronously AFTER this chain
          // starts, so the closed-over value here is empty on a cold load.
          // The preview would then be built against a different exercise pool
          // than the confirm, and could name a banned lift in the offer text.
          return startupStep('weight basis offer', () => getActiveFacts(restoredProfile.id!)
            .catch(() => [] as UserFactRow[])
            .then(facts => editContext ? checkForWeightBasisOffer({
              profileId: restoredProfile.id!,
              profile: restoredProfile,
              mesocycle: workingMesocycle,
              basisWeightKg: effectiveTargetWeight.weightKg,
              exclusions: compileExerciseExclusions(facts),
              planCreatedAt: blockCheckPlanCreatedAt,
              now: blockCheckNow,
              context: editContext,
            }) : null), null)
        })
        .then(weightBasisOffer => {
          if (weightBasisOffer && chainShown()) {
            setAdaptationMessages(prev => [...prev, { text: weightBasisOffer.text, weightBasisOfferId: weightBasisOffer.id }])
          }
          // (The block-start offer that ended this chain is retired: the weeks ahead follow his log on their own,
          // the re-forecast sweep below; his ruling 17 Dec 2026, "Update automatically".)
        })
        .catch(console.error)
        .then(async () => { while (startupWrites.current.length > 0) await Promise.allSettled(startupWrites.current.splice(0)) })
      // THE LAST TWO STEPS (startupStage): once the open's other plan writers have landed, whatever happened to a check, or when one is not answering.
      void noLongerThan(chain).then(() => { if (chainShown()) setStartupStage({ id: restoredProfile.id!, at: 'safety' }) })
    }
    if (restoredProfile.id) { void reloadMemory(restoredProfile.id, true); void reloadGrocery(restoredProfile.id, true) }

    // Version today's targets when they differ from the last snapshot —
    // fire-and-forget; the M3 trend loop reads this history. changedFromPrior
    // (a real move from an EXISTING prior snapshot, not a profile's first
    // one ever) is the one-time "your target changed" notice trigger.
    if (!targetsUnread) snapshotTargetsIfChanged(restoredProfile.id!, restoredProfile, liveTargets, effectiveTargetWeight.weightKg)
      .then(result => {
        // ONE SENTENCE, FROM THE PHRASEBOOK. This and its twin below were two
        // hand-written copies of the same line, naming only calories and only
        // the new figure. targetsMoved returns null when nothing actually
        // moved, so the notice cannot fire on a change that did not happen.
        const moved = result.previous && liveTargets ? targetsMoved(result.previous, liveTargets, 'unknown') : null
        if (result.changedFromPrior && moved && shownProfileId.current === restoredProfile.id) {
          setAdaptationMessages(prev => [...prev, { text: moved }])
        }
      })
  }

  /**
   * "Get more options": every short meal topped up to seven, first served the
   * day after today and the last day on the shopping list, so neither moves.
   * The same generator settings as "find more options" below; the list is
   * read strictly, because "could not read it" must never pass for "empty".
   *
   * ONE RUN FOR BOTH SURFACES (29 Sep 2026): the Nutrition button and the
   * coach's confirm both call this, and only differ in where the receipt is
   * shown. The coach cannot top up something the button would refuse.
   */
  const runMealTopUpNow = async (startTomorrow = false): Promise<TopUpOutcome | null> => {
    if (!profile?.id || !macros || initialMealBuild) return null
    const profileId = profile.id
    const targets = macros
    const r = await topUpMealPlan({
      profileId,
      today: mealRotationDate,
      needs: mealTopUpNeeds,
      deep: mealTopUpPlan?.deep ?? false,
      legacyStartDate: readGroceryBuildMemo(profileId)?.startDate,
      // M62, her pick only: start tomorrow, then re-work the list's days from the meals as they now are (the new
      // ones included, read back from the store, not the stale pools in this closure).
      startTomorrow,
      refreshList: async () => refreshGroceryDays({
        profileId, mealPools: await getPools(profileId), targets, targetsFor: macrosByDate, softLikedFoods: compiledSoftFoodPreferences,
        todaysPicks: chosenMeals, pinsByDate: mealDays.pinsByDate, mealShape, today: mealRotationDate,
        legacyStartDate: readGroceryBuildMemo(profileId)?.startDate,
      }),
      generation: {
        targets: macros,
        dietaryPreferences: mealRestrictionsOf(profile),
        mealsPerDay: profile.meals_per_day,
        skipBreakfast: skipsBreakfast(profile),
        includeSnacks: profile.include_snacks,
        cookingTimePreference: profile.cooking_time_preference,
        favoriteCuisines: profile.favorite_cuisines,
        dislikedFoods: effectiveDislikedFoods,
        timingRules: compiledTimingRules,
        breakfastStyle: profile.breakfast_style,
        likedFoods: typedFoodLikes,
        favouriteMeals: steerableFavouriteMeals,
      },
    })
    if (r.unrecognised.length > 0) setUnrecognisedDietaryRestrictions(r.unrecognised)
    if (r.added > 0) setMealPools(await getPools(profileId))
    return r
  }
  /** The Nutrition tab's button: the receipt is the banner on that tab. */
  const handleMealTopUp = async (startTomorrow = false) => {
    if (mealTopUpBusy) return
    setMealTopUpBusy(true)
    setMealTopUpNote(null)
    try {
      const r = await runMealTopUpNow(startTomorrow)
      if (r) setMealTopUpNote(r.note)
    } finally {
      setMealTopUpBusy(false)
    }
  }
  /** The coach's confirm: same run, and the receipt is in the chat, not on the Nutrition tab. */
  const handleMealTopUpFromChat = async (startTomorrow = false): Promise<TopUpOutcome | null> => {
    if (mealTopUpBusy) return null
    setMealTopUpBusy(true)
    try {
      return await runMealTopUpNow(startTomorrow)
    } finally {
      setMealTopUpBusy(false)
    }
  }
  // SAID BEFORE THE TAP (runs 7-10, M62; Ashley, 20 Oct 2026, "Say it, and offer sooner"): while the offer shows,
  // the day the new meals would start is read from the list the way the run reads it, and the offer names it. A
  // start past the day strip adds the sooner button. A list that cannot be read leaves the offer as it was.
  const [mealTopUpStart, setMealTopUpStart] = useState<{ label: string; beyondStrip: boolean } | null>(null)
  const mealTopUpShown = !!mealTopUpOffer && !mealTopUpNote
  useEffect(() => {
    if (!mealTopUpShown || !profile?.id) { setMealTopUpStart(null); return }
    let cancelled = false
    const profileId = profile.id
    // Read again whenever the list changes: adding a day to it moves the start, and the offer must say the new one.
    const read = () => {
      void previewTopUpStart({ profileId, today: mealRotationDate, legacyStartDate: readGroceryBuildMemo(profileId)?.startDate })
        .then(p => { if (!cancelled) setMealTopUpStart(p ? { label: p.label, beyondStrip: p.beyondStrip } : null) })
    }
    read()
    const unsubscribe = subscribeGroceryStore(read)
    return () => { cancelled = true; unsubscribe() }
  }, [mealTopUpShown, profile?.id, mealRotationDate])
  /** The day the new meals would start, for the coach's card to state before the tap. */
  const previewMealTopUpStart = () => (
    profile?.id
      ? previewTopUpStart({ profileId: profile.id, today: mealRotationDate, legacyStartDate: readGroceryBuildMemo(profile.id)?.startDate })
      : Promise.resolve(null)
  )

  const handleFindMoreMealOptions = async (slot: MealSlotName): Promise<{ added: string[]; error?: string }> => {
                // Ashley's ruling on running out of swaps: OFFER to find new
                // ones, never do it unasked. This only runs on a confirmed
                // card, and appendToExisting is what keeps the meals they
                // already have — a plain regenerate would delete the pool and
                // hand them five different meals instead of five more.
                if (!profile?.id || !macros) return { added: [], error: "I need your body details before I can fit new meals to your targets." }
                // The one meal path with no button to disable — it is reached
                // from the coach chat. appendPools bases its pool_index on the
                // slot length it reads up front, so running it against a first
                // build that is still writing collides on that index. Every
                // other caller is already blocked by a disabled control.
                if (initialMealBuild) return { added: [], error: "I'm still building your first set of meals — give me a moment and ask me again." }
                try {
                  const result = await generateMealPools({
                    profileId: profile.id,
                    targets: macros,
                    dietaryPreferences: mealRestrictionsOf(profile),
                    mealsPerDay: profile.meals_per_day,
                    skipBreakfast: skipsBreakfast(profile),
                    includeSnacks: profile.include_snacks,
                    cookingTimePreference: profile.cooking_time_preference,
                    favoriteCuisines: profile.favorite_cuisines,
                    dislikedFoods: effectiveDislikedFoods,
                    timingRules: compiledTimingRules,
                    breakfastStyle: profile.breakfast_style,
                    likedFoods: typedFoodLikes,
                    favouriteMeals: steerableFavouriteMeals,
                    onlySlots: [slot],
                    appendToExisting: true,
                  })
                  if (result.unrecognisedPreferences.length > 0) {
                    setUnrecognisedDietaryRestrictions(result.unrecognisedPreferences)
                    return { added: [], error: `I can't check meals against "${result.unrecognisedPreferences.join('", "')}" — that needs fixing in Profile first.` }
                  }
                  const added = result.accepted[slot] ?? []
                  if (added.length === 0) {
                    // Same distinction handleRegenerateMealSlot draws: the
                    // generator running and finding nothing that fits is
                    // deterministic advice, not "try again".
                    return { added: [], error: result.generatorReached
                      ? `I couldn't find any new ${slot} options that fit your diet, your foods to avoid and your targets. Taking something off your foods to avoid would give me more to work with.`
                      : `I couldn't reach the meal generator just then — try me again in a moment.` }
                  }
                  // Refresh the on-screen pool so the Meals tab shows them
                  // immediately; the DB write already happened inside
                  // generateMealPools.
                  const pools = await getPools(profile.id)
                  setMealPools(pools)
                  return { added: added.map(o => o.name) }
                } catch {
                  return { added: [], error: `I couldn't reach the meal generator just then — try me again in a moment.` }
                }
              }

  /**
   * The first meal-pool build, run in the background after the app has already
   * been handed over. Fire-and-forget on purpose: nothing above it waits.
   *
   * Two guards, both earned rather than defensive:
   *
   *  - The result is dropped unless the profile it was built for is still the
   *    one on screen. This `.then` closes over the render that started it,
   *    where `profile` is null and stays null, so the live answer has to come
   *    from activeProfileIdRef. A reset and re-onboard inside the build window
   *    would otherwise paint one person's meals onto the next.
   *  - The commit MERGES per slot instead of replacing the object, and only
   *    where the new options are non-empty. Four other things write mealPools
   *    (the two regenerate handlers, find-more-options, and the chat swap
   *    path); a build landing late must not blank what one of them just put
   *    there. Same shape handleRegenerateAllMeals already uses.
   *
   * What it cannot do is CANCEL: generateMealPools takes no AbortSignal, and
   * its own 45s abort is internal per round. Ignoring a result is the whole of
   * the available remedy — the edge-function spend is already incurred.
   */
  const startInitialMealBuild = (profileId: string, forProfile: UserProfile, targets: MacroTargets) => {
    setInitialMealBuild(true)
    setMealRegenerateError(null)
    generateMealPools({
      profileId,
      targets,
      dietaryPreferences: mealRestrictionsOf(forProfile),
      mealsPerDay: forProfile.meals_per_day,
      skipBreakfast: skipsBreakfast(forProfile),
      includeSnacks: forProfile.include_snacks,
      cookingTimePreference: forProfile.cooking_time_preference,
      favoriteCuisines: forProfile.favorite_cuisines,
      dislikedFoods: forProfile.disliked_foods,
      breakfastStyle: forProfile.breakfast_style,
      // At signup the likes he gave setup are not rows yet (they are written just after), so they ride on the profile.
      likedFoods: [...new Set([...typedFoodLikes, ...(forProfile.usual_foods ?? [])])],
      favouriteMeals: steerableFavouriteMeals,
    })
      .then(result => {
        if (activeProfileIdRef.current !== profileId) return
        // Onboarding's dietary_preferences always comes from the picker, so
        // this branch is defensive rather than reachable today — but it costs
        // nothing to keep the one piece of state honest from first load
        // rather than only ever touched by the regenerate handlers.
        if (result.unrecognisedPreferences.length > 0) setUnrecognisedDietaryRestrictions(result.unrecognisedPreferences)
        const filled = Object.entries(result.accepted).filter(([, o]) => (o?.length ?? 0) > 0)
        if (filled.length > 0) {
          setMealPools(prev => {
            const next = { ...prev }
            for (const [slot, options] of filled) next[slot as MealSlotName] = options as PoolOption[]
            return next
          })
          return
        }
        // Nothing came back. Until now this was a bare console.error, which
        // was survivable only because a blocking screen ended in an empty
        // state that explained itself. In the background it has to say so.
        // generatorReached is the distinction that matters here: "the call
        // worked and nothing fits your targets" is deterministic and worth
        // naming a fix for; "the call failed" is transient and retrying
        // genuinely is the advice. Neither line claims an existing plan was
        // preserved — on a first build there is nothing to preserve.
        setMealRegenerateError(
          result.generatorReached
            ? "I couldn't fit any meals to your diet, your foods to avoid and your targets. Take something off your foods to avoid, or change how many meals you have on Profile, then generate below."
            : "I couldn't reach the meal generator to build your meals. Your training plan is ready — generate them below when you're back on a good connection."
        )
      })
      .catch(err => {
        console.error('Initial meal pool build failed:', err)
        if (activeProfileIdRef.current !== profileId) return
        setMealRegenerateError("I couldn't reach the meal generator to build your meals. Your training plan is ready — generate them below when you're back on a good connection.")
      })
      .finally(() => {
        if (activeProfileIdRef.current !== profileId) return
        setInitialMealBuild(false)
      })
  }

  const handleOnboardingComplete = async (userProfile: UserProfile) => {
    setIsGenerating(true)
    setSetupError(null)
    setGeneratingStatus('Calculating your macro targets...')

    // Everything below runs inside try/finally. Without it, a single failure
    // anywhere in this function skipped setIsGenerating(false) entirely and
    // left the user watching a spinner with no way forward and no error shown.
    try {

    // Null when the user declined a body metric. bmr/tdee/targets then stay
    // undefined on the profile rather than being computed from a guessed
    // weight — the training plan below is generated either way, because it
    // does not need these numbers.
    const onboardingMetrics = resolveBodyMetrics(userProfile)
    const bmr = onboardingMetrics ? computeBMR(onboardingMetrics) : undefined
    const tdee = onboardingMetrics ? staticTDEEFor(userProfile, onboardingMetrics) : undefined
    // No weigh-ins can exist yet at onboarding, so computeTargets here is
    // equivalent to the static calculation — but going through the one
    // shared entry point keeps every consumer on identical numbers.
    const calculatedMacros = computeTargets(userProfile)

    const enrichedProfile: UserProfile = {
      ...userProfile,
      bmr,
      tdee,
      calorie_target: calculatedMacros?.calories,
      protein_g: calculatedMacros?.protein,
      carbs_g: calculatedMacros?.carbs,
      fat_g: calculatedMacros?.fat,
    }

    // "Never give me burpees" has to reach THIS call, not just the database.
    // The user_facts rows written after the insert below are what keeps the
    // exclusion alive for every later regenerate — but they are written after
    // the plan already exists, and exerciseExclusions is [] for a brand-new
    // signup, so relying on them alone would hand someone a first plan
    // containing the exact exercise they just said they never wanted to see.
    // That is the half-landed shape this whole change exists to fix, so the
    // in-memory answer is resolved and merged in here.
    //
    // resolveExerciseTarget returns 'unresolved' for a phrase that matches no
    // catalogue entry ("those jumpy squat things"). Those contribute nothing
    // to the exclusion list — there is no name to exclude — but they are
    // still recorded below, so the answer is never silently dropped and the
    // coach can pick it up in conversation.
    const onboardingExerciseDislikes = enrichedProfile.disliked_exercises ?? []
    const resolvedDislikeRefs = [...new Set(
      onboardingExerciseDislikes.flatMap(phrase => {
        const r = resolveExerciseTarget(phrase)
        return r.resolution === 'resolved' ? r.resolvedRefs : []
      }),
    )]
    const effectiveOnboardingExclusions = [...new Set([...exerciseExclusions, ...resolvedDislikeRefs])]

    const planResult = generateExercisePlan(enrichedProfile, effectiveOnboardingExclusions)
    const workout = planResult.plan
    // A NEW PLAN IS BUILT BY TODAY'S ENGINE, and says so (plan-update.ts), so "Update my plan" is never offered on it.
    const mesocycleData = stampEngineVersion(generateMesocycle(enrichedProfile, workout, effectiveOnboardingExclusions), { liveWeek: 1 })

    // The insert policy requires owner_id = auth.uid(), so a profile cannot be
    // created without a session and cannot be created owned by somebody else.
    // Sign in here as well as in restoreSession: onboarding is reachable on a
    // first load, and an unsigned insert would fail with a policy error the
    // user could do nothing about.
    const signIn = await ensureSignedIn()
    if (signIn.error || !signIn.userId) {
      // setupError, not authError: this is the onboarding screen's own error
      // surface, which is where the person actually is when it happens.
      // Plain words only; the detail goes to the log (the lead's ask, 4 Dec 2026, after the save banner showed RLS text).
      console.error('Setup sign-in failed:', signIn.error ?? 'no session')
      setSetupError(
        `${couldNot('start your account')} There was nowhere to save your plan. ` +
        `Check your connection and try again — nothing was lost.`,
      )
      return
    }

    const profileInsert = {
        owner_id: signIn.userId,
        age: enrichedProfile.age,
        // Kept so the age goes up on a birthday (his 9 Nov option 1). A database that has not run the migration yet
        // refuses the whole insert over it, so the insert below is tried once more without it (missing-column.ts).
        date_of_birth: enrichedProfile.date_of_birth ?? null,
        gender: enrichedProfile.gender,
        height_cm: enrichedProfile.height_cm,
        weight_kg: enrichedProfile.weight_kg,
        activity_level: enrichedProfile.activity_level,
        fitness_goal: enrichedProfile.fitness_goal,
        training_days: enrichedProfile.training_days,
        preferred_time: enrichedProfile.preferred_time,
        dietary_preferences: enrichedProfile.dietary_preferences,
        session_duration_preference: enrichedProfile.session_duration_preference,
        workout_split_preference: enrichedProfile.workout_split_preference,
        macro_calculation_mode: enrichedProfile.macro_calculation_mode,
        equipment_access: enrichedProfile.equipment_access,
        training_style: enrichedProfile.training_style,
        training_experience: enrichedProfile.training_experience,
        coaching_persona: enrichedProfile.coaching_persona,
        recovery_capacity: enrichedProfile.recovery_capacity,
        conditioning_preference: enrichedProfile.conditioning_preference,
        start_preference: enrichedProfile.start_preference ?? null,
        // What he enjoys besides walking (pathway.ts). Column pending its migration: dropped on retry below.
        enjoyed_activities: enrichedProfile.enjoyed_activities ?? [],
        // What a doctor has said to watch (health-conditions.ts). Column pending its migration: dropped on retry below.
        health_conditions: enrichedProfile.health_conditions ?? [],
        // Setup's health screen (gp-hold.ts). Columns pending their migration: dropped on retry below, and then kept on the phone.
        health_symptoms: enrichedProfile.health_symptoms ?? null,
        health_symptoms_on: enrichedProfile.health_symptoms_on ?? null,
        health_symptoms_at: enrichedProfile.health_symptoms_at ?? null,
        gp_cleared_on: null,
        gp_walks_since: enrichedProfile.gp_walks_since ?? null,
        current_training: enrichedProfile.current_training ?? null,
        current_training_at: enrichedProfile.current_training_at ?? null,
        // The running goal (running.ts). Column pending its migration: dropped on retry below.
        running_goal: enrichedProfile.running_goal ?? null,
        // Cardio days a week (cardio-days.ts). Column pending its migration: dropped on retry below.
        cardio_days_per_week: enrichedProfile.cardio_days_per_week ?? null,
        // The training he enjoys (workout-types.ts). Column pending its migration: dropped on retry below.
        enjoyed_training: enrichedProfile.enjoyed_training ?? [],
        meals_per_day: enrichedProfile.meals_per_day ?? 3,
        include_snacks: enrichedProfile.include_snacks ?? true,
        // NAMED HERE OR WRITTEN ONCE AND NEVER READ BACK — this insert is
        // column by column, which is the trap CLAUDE.md names for every new
        // profile column.
        batch_cooking: enrichedProfile.batch_cooking ?? true,
        cooking_time_preference: enrichedProfile.cooking_time_preference ?? 'moderate',
        // Vision-architecture patch round, fix 2: injuries (body-part codes
        // from onboarding) and exercise_exclusions (exact exercise names
        // banned later via ban_exercise) are separate columns now — see the
        // restore-path comment above for why sharing one broke both.
        injuries: enrichedProfile.injuries || [],
        exercise_exclusions: [],
        // Vision-architecture patch round, fix 6: these four already flowed
        // into generateMesocycle via enrichedProfile (see
        // OnboardingFlow.tsx), so the first mesocycle honored them — but
        // they were never written here, so a reload always restored a
        // profile with no known lifts and a calibration week 1.
        skip_calibration_week: enrichedProfile.skip_calibration_week ?? false,
        known_squat_kg: enrichedProfile.known_squat_kg ?? null,
        known_bench_kg: enrichedProfile.known_bench_kg ?? null,
        known_deadlift_kg: enrichedProfile.known_deadlift_kg ?? null,
        // Another sport said in setup (her 7 Nov "Remember it when they say
        // it"; setup-sports.ts). Named here or the first plan is built around
        // it and a reload forgets it.
        concurrent_activities: enrichedProfile.concurrent_activities ?? [],
        // A ceiling volunteered during setup, so the Exercise tab does not ask
        // for something already said (roadmap item 11). Named here explicitly
        // because this insert is column-by-column: the same shape omitted these
        // three from restoreSession, and every plan built after someone said
        // "my dumbbells go to 24kg" was built as though they never had — see
        // the header of ceiling-reconcile.ts.
        max_dumbbell_kg: enrichedProfile.max_dumbbell_kg ?? null,
        max_single_implement_kg: enrichedProfile.max_single_implement_kg ?? null,
        max_improvised_kg: enrichedProfile.max_improvised_kg ?? null,
        // Meal-realism round, part 3: onboarding's optional food-preference
        // answers — see the field docs on UserProfile in types.ts.
        favorite_cuisines: enrichedProfile.favorite_cuisines || [],
        // Fix — food/exercise preferences have two competing stores:
        // disliked_foods is now written to user_facts only (below, once
        // data.id exists), never this column — see the deprecation note on
        // UserProfile.disliked_foods in types.ts.
        disliked_foods: [],
        breakfast_style: enrichedProfile.breakfast_style || null,
        display_name: enrichedProfile.display_name || null,
        bmr: enrichedProfile.bmr,
        tdee: enrichedProfile.tdee,
        calorie_target: enrichedProfile.calorie_target,
        protein_g: enrichedProfile.protein_g,
        carbs_g: enrichedProfile.carbs_g,
        fat_g: enrichedProfile.fat_g,
    }
    // THE SIGN-UP INSTANT COMES BACK WITH THE ID (beta prep, 1 Dec 2026): the database stamps created_at, and the profile
    // this session keeps must carry it, or every first-day rule reads "not today" until the app is reopened: day one's
    // lunch was labelled last night's leftovers and Nutrition said "Protein is behind — 147g to go" at noon on sign-up.
    let { data, error: insertError } = await supabase.from('fitness_profiles').insert(profileInsert).select('id, created_at').maybeSingle()
    // COLUMNS WHOSE MIGRATIONS MAY NOT HAVE RUN YET: each is dropped and the insert retried, so a pending
    // migration costs that one answer and never the whole profile.
    const droppedColumns: string[] = []
    {
      let pending: Record<string, unknown> = profileInsert
      const PENDING_COLUMNS = ['date_of_birth', 'enjoyed_activities', 'running_goal', 'health_conditions', 'cardio_days_per_week', 'enjoyed_training', ...HEALTH_SCREEN_COLUMNS]
      for (let tries = 0; tries < PENDING_COLUMNS.length; tries++) {
        // Whichever one the database named, in either order.
        const column = PENDING_COLUMNS.find(c => c in pending && insertError && isMissingColumnError(insertError, c))
        if (!column) break
        // The health screen's columns are one migration: the first one refused takes them all, so sign-up is asked once more, not seven times.
        const gone = goneWith(column, pending)
        pending = Object.fromEntries(Object.entries(pending).filter(([c]) => !gone.includes(c)))
        droppedColumns.push(...gone)
        ;({ data, error: insertError } = await supabase.from('fitness_profiles').insert(pending).select('id, created_at').maybeSingle())
      }
    }
    // HIS PICKS ARE SAID NOT TO HAVE SAVED (P3b, the lead's review): with the column's migration still to run, the
    // training he enjoys was dropped from the insert and would be gone on the next open, with nothing said.
    if (!insertError && droppedColumns.includes('enjoyed_training') && (enrichedProfile.enjoyed_training ?? []).length > 0) {
      setUnsavedProfileWarning(WORKOUT_TYPE_WORDS.picksNotSaved)
    }

    // A SYMPTOM THAT DID NOT SAVE STILL HOLDS THE PLAN, and he is told (gp-hold-store.ts).
    if (data && HEALTH_SCREEN_COLUMNS.some(c => droppedColumns.includes(c)) && (enrichedProfile.health_symptoms != null || enrichedProfile.current_training)) {
      const wrote = keepHealthScreen(data.id, {
        ...(enrichedProfile.health_symptoms != null ? { health_symptoms: enrichedProfile.health_symptoms, health_symptoms_on: enrichedProfile.health_symptoms_on ?? null, health_symptoms_at: enrichedProfile.health_symptoms_at ?? null, gp_walks_since: enrichedProfile.gp_walks_since ?? null } : {}),
        ...(enrichedProfile.current_training ? { current_training: enrichedProfile.current_training, current_training_at: enrichedProfile.current_training_at ?? null } : {}),
      })
      setUnsavedProfileWarning(healthSaveSay(wrote ? 'kept' : 'open_only'))
    }

    if (insertError) {
      // Surface this rather than swallowing it. The most likely cause after a
      // schema change is a column the database does not have yet — silently
      // continuing would leave the user with a plan that vanishes on reload.
      // The detail goes to the log; the person reads plain words (AI testers, 4 Dec 2026: the banner showed "new row
      // violates row-level security policy for table fitness_profiles").
      console.error('Saving profile failed:', insertError)
      setUnsavedProfileWarning(PROFILE_NOT_SAVED_BANNER)
    }

    // The seven commits that make the app appear, as a function so both paths
    // below can call it exactly once: the normal one, right after the plan is
    // saved and BEFORE the meals are built, and the insert-failure one.
    //
    // MUST be called after `enrichedProfile.id = data.id` on the saved path.
    // AppTour renders nothing without a profileId, several tabs key off it —
    // and enrichedProfile is mutated in place, so assigning .id after
    // setProfile would not re-render at all: same object, same identity.
    const commitPlan = () => {
      // Synchronously, not via the mirror effect below: the meal build starts
      // in this same tick, and a build that resolved before React flushed
      // that effect would find a null ref, decide the profile had changed,
      // and throw its own result away.
      activeProfileIdRef.current = enrichedProfile.id ?? null
      // The person on screen changes NOW, not at the next render, so a late save or read for the last one is refused.
      shownProfileId.current = enrichedProfile.id ?? null
      setProfile(enrichedProfile)
      // A BRAND-NEW PROFILE HAS A KNOWN, EMPTY EASE-OFF LIST (the lead's third review of bc08e61, A): nothing can be running
      // on an account made a second ago, so its first session's calibration ramp holds and its evidence counts.
      adaptationsOrder.reset()
      setActiveAdaptations([])
      setAdaptationsKnown(true)
      setMacros(calculatedMacros)
      // Arms the app tour. Deliberately here and not in the `finally` below:
      // this line is only reached when a plan was genuinely built, and a tour of
      // an app whose onboarding just failed would be the wrong thing to show
      // someone staring at an error.
      setTourArmed(true)
      // The onboarding weight IS the first weigh-in (it's written to
      // daily_metrics above) — seed the shared latestWeightKg from it so the
      // derivation/targets never render a previous profile's stale weight.
      setLatestWeightKg(enrichedProfile.weight_kg ?? null)
      setExercisePlan(workout)
      setMesocycle(mesocycleData)
      // BORN ON THE APP'S TODAY, as saved below (the testers' report, 4 Dec 2026, S2 #3): the phone's own date put week 1
      // in the future wherever the app's clock differs, so Home read "0 of 0 sessions" and every day "before your plan started".
      setMesocycleCreatedAt(snapPlanStart(getAppNow(enrichedProfile.id).toISOString(), mesocycleData[0]?.days))
    }

    // Kept even when the save failed: the profile in hand began today either way.
    enrichedProfile.created_at = (data as { created_at?: string | null } | null)?.created_at ?? new Date().toISOString()
    if (data) {
      enrichedProfile.id = data.id
      localStorage.setItem(STORAGE_KEY, data.id)
      // THE FIRST ANCHOR. The 1 kg rule compares the 7-day average with "the
      // average that last set the target", and at sign-up nothing had recorded
      // one — so the first weigh-in became it, and 82 kg -> 81.2 kg the same
      // day moved the target (test log H10). Written here, held in state so
      // this session reads it without a reload. Not awaited beyond the write
      // itself failing quietly: a missed anchor is the old behaviour, never a
      // blocked sign-up.
      anchorTargetsAtSignUp(data.id, enrichedProfile, calculatedMacros)
        .then(anchorKg => {
          // The new profile, or setup still finishing it (the ref is set when the plan is committed, and the write can
          // land first: dropping it then left the anchor empty and the targets were later worked out at another weight).
          if (anchorKg != null && (activeProfileIdRef.current === data.id || activeProfileIdRef.current == null)) setTargetWeightAnchorKg(anchorKg)
        })
        .catch(err => console.error('Anchoring the first targets failed:', err))
      // Conversational-onboarding draft: context facts / goals volunteered
      // mid-conversation queue in the draft (user_context_facts/user_goals
      // need a profile_id that didn't exist until this insert). Flush them
      // ONLY for a draft the chat path stamped `completing` — a draft
      // abandoned for the questionnaire is discarded unflushed, so a
      // half-conversation's facts can never attach to a form-built profile.
      // Per-item try/catch: one failed write must not lose the rest, and on
      // any failure the draft is KEPT (it's inert once a profile exists)
      // rather than cleared into permanent silent data loss. Clearing on
      // success is also the no-duplicate-row guard: a cleared draft can
      // never re-run completion.
      try {
        const onboardingDraft = loadOnboardingDraft()
        if (onboardingDraft?.completing) {
          let allFlushed = true
          for (const fact of onboardingDraft.pendingContextFacts) {
            try {
              await createContextFact({
                profileId: data.id,
                source: 'chat',
                rawPhrase: fact.rawPhrase,
                displayText: fact.displayText,
              })
            } catch (err) {
              allFlushed = false
              console.error('Flushing onboarding context fact failed:', fact.displayText, err)
            }
          }
          for (const goal of onboardingDraft.pendingGoals) {
            try {
              await createGoal({
                profileId: data.id,
                metric: goal.metric,
                trackable: goal.metric === 'directional' ? 'directional' : 'measurable',
                baselineValue: goal.baselineValue,
                baselineSource: goal.baselineValue != null ? 'user_stated' : undefined,
                targetValue: goal.targetValue,
                targetDate: goal.targetDate,
                source: 'chat',
                rawPhrase: goal.rawPhrase,
                displayText: goal.displayText,
              })
            } catch (err) {
              allFlushed = false
              console.error('Flushing onboarding goal failed:', goal.displayText, err)
            }
          }
          if (onboardingDraft.pendingContextFacts.length > 0 || onboardingDraft.pendingGoals.length > 0) {
            try {
              await reloadMemory(data.id)
            } catch (err) {
              console.error('Reloading memory after draft flush failed:', err)
            }
          }
          if (allFlushed) {
            clearOnboardingDraft()
          } else {
            console.error('Onboarding draft kept: some queued facts/goals failed to save')
          }
        } else if (onboardingDraft) {
          clearOnboardingDraft()
        }
      } catch (err) {
        console.error('Flushing onboarding draft failed:', err)
      }
      // Fix — food/exercise preferences have two competing stores:
      // onboarding's disliked-foods answer is no longer written to the
      // `disliked_foods` column (see the insert above) — it's recorded as
      // user_facts rows instead, the same shape a later "I hate marmite"
      // chat turn would produce, so both paths land in exactly one place.
      // Meal-pool generation just below still reads enrichedProfile.disliked_foods
      // directly (the in-memory onboarding answer) since memoryFacts hasn't
      // been fetched yet at this point in a brand-new signup.
      // Fix 1c (ux-sweep) — onboarding weight only ever wrote to
      // fitness_profiles.weight_kg, which nothing outside computeTargets'
      // fallback reads. Dashboard's trend, ProfileScreen's "current weight",
      // goal progress and chat's own context payload all read exclusively
      // from daily_metrics, seeing zero rows and reporting the honest-but-
      // unhelpful "no weigh-ins yet" — while chat, holding the onboarding
      // weight in the very same context payload, contradicted itself by
      // asking the user for a number it already had. One dated seed row
      // (today, via the same upsertDailyMetric path a manual weigh-in
      // uses) fixes every one of those reads through the single existing
      // pipeline, and — since weight-trend.ts already has a tested
      // single-sample path (sampleCount===1: shows a level, no rate) —
      // this reports honestly rather than fabricating a trend from one point.
      // Only seed a weigh-in if there is a weight to seed. Writing one from a
      // missing value would put a fabricated number into the weight SERIES,
      // which then anchors every future target — the worst place for a guess
      // to land, because it looks like something the user measured.
      if (enrichedProfile.weight_kg != null) {
        try {
          await upsertDailyMetric({
            profile_id: data.id,
            date: getSessionDateContext(data.id).date,
            weight_kg: enrichedProfile.weight_kg,
          })
        } catch (err) {
          console.error('Seeding onboarding weigh-in failed:', err)
        }
      }
      // Same shape as the food block below, on purpose: one createFact per
      // phrase, source 'onboarding', hard dislike — identical to what a later
      // "never give me burpees" chat turn writes, so both paths land in
      // exactly one place and compileExerciseExclusions sees them the same
      // way. An unresolved phrase still gets a row (nothing is lost, and it
      // shows on the Profile screen) with no resolved_refs, so it excludes
      // nothing rather than excluding something wrong.
      if (onboardingExerciseDislikes.length > 0) {
        try {
          await Promise.all(onboardingExerciseDislikes.map(phrase => {
            const r = resolveExerciseTarget(phrase)
            return createFact({
              profileId: data.id,
              kind: 'exercise_preference',
              source: 'onboarding',
              rawPhrase: phrase,
              displayText: wontText('exercise_preference', phrase),
              polarity: 'dislike',
              hardness: 'hard',
              resolvedRefs: r.resolution === 'resolved' ? r.resolvedRefs : [],
            })
          }))
          await reloadMemory(data.id)
        } catch (err) {
          console.error('Recording onboarding exercise dislikes failed:', err)
        }
      }
      if (enrichedProfile.disliked_foods && enrichedProfile.disliked_foods.length > 0) {
        try {
          await Promise.all(enrichedProfile.disliked_foods.map(food => createFact({
            profileId: data.id,
            kind: 'food_preference',
            source: 'onboarding',
            rawPhrase: food,
            displayText: wontText('food_preference', food),
            polarity: 'dislike',
            hardness: 'hard',
            resolvedRefs: resolveFoodTarget(food),
          })))
          await reloadMemory(data.id)
        } catch (err) {
          console.error('Recording onboarding food dislikes failed:', err)
        }
      }
      // WHAT HE USUALLY EATS (setup's usualFoods; his 11 Nov 2026 ruling, "My usual meals first"). One like per meal
      // or food, the SAME row Profile's "Foods and meals I like" writes (soft like), so it shows there and can be
      // taken off there. One he also said to leave out is not written: an avoid always wins, and a like of an
      // avoided food is the contradiction Profile refuses.
      // Nor one his diet or allergies keep out (Marcus test, 15 Nov 2026): the meals could never serve it.
      const usualFoods = (enrichedProfile.usual_foods ?? []).filter(meal => !(enrichedProfile.disliked_foods ?? []).some(avoid => avoid.trim() && containsPhrase('', [meal], avoid))
        && !likeClash(meal, mealRestrictionsOf(enrichedProfile)))
      if (usualFoods.length > 0) {
        try {
          await Promise.all(usualFoods.map(meal => createFact({
            profileId: data.id,
            kind: 'food_preference',
            source: 'onboarding',
            rawPhrase: meal,
            displayText: `likes ${meal}`,
            polarity: 'like',
            hardness: 'soft',
            resolvedRefs: resolveFoodTarget(meal),
          })))
          await reloadMemory(data.id)
        } catch (err) {
          console.error('Recording what he usually eats failed:', err)
        }
      }
      // THE KIT THEY SAID THEY HAVE (the kitList slot). The first plan above
      // was already built from it — assembleProfile attached it — and this
      // row is what keeps it for every later plan, swap and rebuild: the same
      // shape Profile's ticks and the coach's card write (kitStatementFact).
      if ((enrichedProfile.kit_statements ?? []).length > 0) {
        try {
          for (const statement of enrichedProfile.kit_statements ?? []) {
            await createFact({ profileId: data.id, ...kitStatementFact(statement, { source: 'onboarding', rawPhrase: describeKitStatement(statement) }) })
          }
          await reloadMemory(data.id)
        } catch (err) {
          console.error('Recording the kit said in setup failed:', err)
        }
      }
      try {
        await persistLegacyExercisePlan(data.id, workout)
      } catch (err) {
        // A failure to persist the plan must not block showing it.
        console.error('Persisting exercise plan failed:', err)
      }
      try {
        // Full-fidelity save — every week, with loads/phase/warmup intact.
        // Passing mesocycleData directly (not the `mesocycle` state) matters:
        // setMesocycle() below hasn't run yet, so the state is still empty.
        await saveMesocycle(data.id, mesocycleData, getAppNow(data.id).toISOString())
      } catch (err) {
        console.error('Persisting mesocycle failed:', err)
      }
      // HAND THE APP OVER HERE — before the meals, not after them.
      //
      // Everything the app needs is now built AND saved: the plan and the
      // mesocycle were generated synchronously above and persisted in the two
      // blocks just before this. The only work left is meal generation, which
      // is up to three sequential calls to an edge function against a 45s
      // abort each. Until 6 Sep 2026 the state commits sat below that await,
      // so a new user watched a spinner reading "Building your meal pools..."
      // for as long as a minute while a finished plan sat on the other side
      // of it. Ashley asked for the app and its tour to load while the meals
      // finish in the background, and nothing here needs them to.
      commitPlan()
      if (calculatedMacros) startInitialMealBuild(data.id, enrichedProfile, calculatedMacros)
    }

    // The insert-failure path. `data` is null, unsavedProfileWarning is set
    // above, and the app must still come up so that warning has somewhere to
    // render — see the state's own note. THIS IS WHY commitPlan IS A FUNCTION
    // called twice rather than lines moved up into the `if (data)` block: put
    // them in there and a failed insert drops the user back into onboarding
    // with the warning rendered nowhere.
    if (!data) commitPlan()
    } catch (err) {
      console.error('Onboarding failed:', err)
      setSetupError(SETUP_FAILED_LINE)
    } finally {
      // Always runs — the user is never left stranded on the loading screen.
      setIsGenerating(false)
    }
  }

  /** Legacy exercise_plans mirror — meal persistence now goes through generateMealPools -> meal_plan_slots (M1); this only handles the exercise-side legacy table. */
  const persistLegacyExercisePlan = async (profileId: string, workout: WorkoutDay[]) => {
    const exerciseRows = mesocycle.length > 0
      ? mesocycle.flatMap(week =>
          week.days.flatMap(day =>
            day.exercises.map(ex => ({
              profile_id: profileId,
              day: day.day,
              focus: day.focus,
              name: ex.name,
              sets: ex.sets,
              reps: ex.reps,
              rest: ex.rest,
              substitution: ex.substitution,
              week_number: week.week_number,
              movement_pattern: ex.movement_pattern || null,
              tier: ex.tier || null,
              fatigue_cost: ex.fatigue_cost || null,
            }))
          )
        )
      : workout.flatMap(day =>
          day.exercises.map(ex => ({
            profile_id: profileId,
            day: day.day,
            focus: day.focus,
            name: ex.name,
            sets: ex.sets,
            reps: ex.reps,
            rest: ex.rest,
            substitution: ex.substitution,
            week_number: 1,
            movement_pattern: ex.movement_pattern || null,
            tier: ex.tier || null,
            fatigue_cost: ex.fatigue_cost || null,
          }))
        )

    await supabase.from('exercise_plans').insert(exerciseRows)
  }

  const handlePlanUpdate = async (action: PlanAction) => {
    // replace_food/replace_exercise are gone from PlanAction entirely —
    // categorically superseded by propose_meal_swap/propose_exercise_swap's
    // pending-action rail, which writes through meal-store/mesocycle-edit
    // directly rather than forwarding through this handler.
    // adjust_volume and update_workout_schedule are gone from PlanAction too,
    // for the same reason and one round later (audit §2.4): they are now
    // propose_volume_change / propose_schedule_change on the pending-action
    // rail, which writes through mesocycle-persistence and profile-store.
    // The branches that stood here mutated setExercisePlan and
    // fitness_profiles.weekly_schedule — a flat fallback and a column the
    // Exercise tab does not render from. That is precisely how one real
    // profile ended up carrying three disagreeing schedules, so this is
    // deleted rather than left unreachable: an unreachable second writer is
    // one restored code path away from being the same bug again.
    if (action.type === 'ban_exercise') {
      // No sheet on this path to show the result in, so a failure goes to
      // the one write-error slot as it always did.
      void handleBanExercise(action.exercise_name).then(r => setWriteError(r.error))
    }
  }

  /**
   * A MEAL OPTION BECOMES TODAY'S PICK — one path, whoever asked for it.
   *
   * Was an inline prop on ChatAssistant until 12 Sep 2026, when the Nutrition
   * screen gained the ability to change one food inside a meal and needed the
   * identical follow-through: persist the pick, and only then move what is on
   * screen. Returning a boolean is the point — the caller rolls its own write
   * back when this comes back false rather than claiming a change that did
   * not land.
   */
  /** What is stored is what is drawn: after any write to a meal's options the list is read back, never patched. */
  const rereadMealPools = async (profileId: string) => {
    try {
      setMealPools(await getPools(profileId))
    } catch (err) {
      console.error('meal options: re-read failed', err)
    }
  }

  const handleMealPickApplied = async (slot: MealSlotName, chosenName: string): Promise<boolean> => {
    // Persist chat-confirmed swaps (and their undo, which calls
    // this with the restored previous name) BEFORE updating the
    // on-screen pick — awaited and checked by the caller, which
    // downgrades the receipt to "Couldn't apply" on failure
    // instead of claiming a swap that didn't actually land.
    if (!profile?.id) return true
    // An empty name means "no pick" — undoing a meal ADDITION,
    // where the slot goes back to whatever assembleDay chose
    // rather than to a named previous option. undoMealAddition
    // has already cleared the stored pick, so this only has to
    // drop the on-screen override; writing '' as a meal_name
    // here would persist a pick for a meal that doesn't exist.
    if (!chosenName) {
      setManualMealPicks(prev => { const next = { ...prev }; delete next[slot]; return next })
      // THE OPTIONS ARE RE-READ HERE TOO (the Nutrition walk, 19 Nov 2026). An empty name is the Undo of an edit, an
      // addition or a move between meals, and that Undo has just DELETED the option it made. This branch returned
      // before the re-read below, so the deleted dish stayed in the swap list ("Swap · 1", "Chicken and rice without
      // white rice"), and choosing it answered "That swap didn't save".
      await rereadMealPools(profile.id)
      return true
    }
    const todayDate = getSessionDateContext(profile.id).date
    try {
      await setMealPick(profile.id, todayDate, slot, chosenName)
    } catch (err) {
      console.error('onMealSwapApplied: setMealPick failed', err)
      return false
    }
    setManualMealPicks(prev => ({ ...prev, [slot]: chosenName }))
    // RE-READ THE POOL. A chat meal ADDITION inserts a brand-new
    // option into meal_plan_slots, and mealPools was only ever
    // refilled on load, generation, regenerate or reset — never
    // here. So the pick pointed at a meal this component did not
    // have (see the `mealPools[slot]?.find(...)` lookup above),
    // it resolved to undefined, and the slot went on rendering
    // the old dinner. Ashley, 3 Sep 2026: the coach said "Added"
    // and the Nutrition tab did not change. The row HAD been
    // written — only a full reload would have shown it.
    //
    // Re-reading rather than splicing the option in from the
    // payload keeps one source of truth: what renders is exactly
    // what was stored, and cannot drift from it. Harmless for a
    // plain swap, where the pool is unchanged.
    await rereadMealPools(profile.id)
    return true
  }
  // ONE meal-mutation layer (M1): the UI swap goes through
  // meal-store.swapPoolMeal — the same call the chat's replace_food handler
  // makes (App.tsx handlePlanUpdate is unaffected; that path was already
  // wired to swapPoolMeal in M0). Picking a specific alternative just
  // records the choice as a session-local override (manualMealPicks) —
  // the pool itself doesn't change, only which option is "today's pick".
  // SWAP, REGENERATE ONE, REGENERATE ALL live in src/lib/meal-plan-actions.ts
  // since 9 Oct 2026 (test log M22), behind a hook the browser harness shares
  // — they sat here as three inline handlers that no driver could reach. This
  // hands the hook what the screen holds; the hook hands back the handlers.
  const mealActions = useMealPlanActions({
    profileId: profile?.id,
    today: () => getSessionDateContext(profile?.id).date,
    pools: mealPools,
    picks: manualMealPicks,
    showingName: slot => chosenMeals[slot]?.name,
    generation: profile?.id && macros ? {
      profileId: profile.id,
      targets: macros,
      dietaryPreferences: mealRestrictionsOf(profile),
      mealsPerDay: profile.meals_per_day,
      skipBreakfast: skipsBreakfast(profile),
      includeSnacks: profile.include_snacks,
      cookingTimePreference: profile.cooking_time_preference,
      favoriteCuisines: profile.favorite_cuisines,
      dislikedFoods: effectiveDislikedFoods,
      timingRules: compiledTimingRules,
      breakfastStyle: profile.breakfast_style,
      likedFoods: typedFoodLikes,
      favouriteMeals: steerableFavouriteMeals,
    } : null,
    slotLabel: MEAL_SLOT_LABEL,
    setPools: setMealPools,
    setPicks: setManualMealPicks,
    setGenerating: setIsGeneratingMeals,
    setError: setMealRegenerateError,
    setUnrecognised: setUnrecognisedDietaryRestrictions,
  })
  const handleSwapMealSlot = mealActions.swap
  const handleRegenerateMealSlot = mealActions.regenerateSlot

  /**
   * SAME MEALS, NEW AMOUNTS — the confirm half of Ashley's 17 Sep ruling.
   *
   * Deliberately NOT handleRegenerateAllMeals, which is the thing this exists
   * to avoid: that costs a paid call, replaces the whole pool, clears every
   * manual pick and leaves the grocery list naming ingredients for meals that
   * no longer exist. This writes portions and nothing else, so the names, the
   * picks and the shopping list all stay exactly as they were.
   *
   * THE SCREEN IS RE-READ FROM STORAGE RATHER THAN SET FROM THE TRIAL. The
   * resized pools in hand are what SHOULD be stored; what IS stored is what
   * the writes actually achieved, and on a partial failure those are two
   * different things. Showing the trial would be the app printing a portion
   * nobody's database holds — the same class of lie as a receipt for a write
   * that did not land.
   */
  const handleMealRefitConfirm = async (): Promise<{ updated: number; failed: number } | null> => {
    if (!profile?.id || !mealRefit) return null
    const refitProfileId = profile.id
    setMealRefitBusy(true)
    setMealRefitError(null)
    // RETURNED, not just rendered. The coach confirms through this same
    // function, and its receipt has to say what actually landed — so the one
    // write path reports back rather than the chat re-running the write.
    let refitResult: { updated: number; failed: number } | null = null
    try {
      const result = await persistResizedPools(refitProfileId, mealRefit.pools)
      setMealPools(await getPools(refitProfileId))
      refitResult = result
      if (result.updated === 0) {
        setMealRefitError(`${couldNot('resize your meals')} They're exactly as they were — try again in a moment.`)
      } else if (result.failed > 0) {
        // Named, not rounded off. A partial write is the one outcome where
        // the day on screen is neither the old day nor the promised one, and
        // saying "some" would leave her unable to tell which.
        setMealRefitError(`I resized ${result.updated} of your meals, but ${result.failed} didn't save — those are still their old size.`)
      }
      // A clean write needs no message and no dismissal. The re-read above
      // puts the resized meals on screen, the day now fits, and the offer
      // stops being needed on the next render because the assembly says so —
      // the same mechanism that decided to show it in the first place.
    } catch (error) {
      console.error('Resizing the meals failed:', error)
      setMealRefitError(`${couldNot('resize your meals')} They're exactly as they were — try again in a moment.`)
    } finally {
      setMealRefitBusy(false)
    }
    return refitResult
  }

  /** "Leave them" — remembered against these targets only, so a later move asks again. */
  const handleMealRefitDecline = () => {
    if (!profile?.id) return
    declineRefit(profile.id, macros)
    setMealRefitDeclineTick(t => t + 1)
  }

  const handleRegenerateAllMeals = mealActions.regenerateAll

  // Vision Step 6 — the one message in adaptationMessages that's an action
  // rather than a fact, so it needs real handlers instead of a plain
  // dismiss. Confirm patches the mesocycle (same forceStartingWeightKg
  // mechanism the load-hold already uses, just going up); decline is
  // permanent per exercise, enforced by checkForLoadSuggestions' own
  // declined-row check next time this runs, not by anything client-side.
  const handleLoadSuggestionConfirm = async (id: string) => {
    if (!profile?.id) return
    setLoadSuggestionBusy(id)
    try {
      await onLatestPlan(profile.id, mesocycle, plan => confirmLoadSuggestion(id, plan, profile, profile.id!))
      setAdaptationMessages(prev => prev.filter(m => m.loadSuggestionId !== id))
    } finally {
      setLoadSuggestionBusy(null)
    }
  }

  const handleLoadSuggestionDecline = async (id: string) => {
    setLoadSuggestionBusy(id)
    try {
      await declineLoadSuggestion(id)
      setAdaptationMessages(prev => prev.filter(m => m.loadSuggestionId !== id))
    } finally {
      setLoadSuggestionBusy(null)
    }
  }

  // The weight-basis offer's own pair. Same shape as the load-suggestion
  // handlers above and deliberately not merged with them: that one patches a
  // single exercise across one block via forceStartingWeightKg, this one
  // regenerates whole weeks. Sharing a handler would mean sharing a branch on
  // which kind of row it is, which is how the two would eventually drift.
  const handleWeightBasisConfirm = async (id: string) => {
    if (!profile?.id) return
    setLoadSuggestionBusy(id)
    try {
      const rebuilt = await onLatestPlan(profile.id, mesocycle, async mesocycle => confirmWeightBasisOffer({
        offerId: id,
        profileId: profile.id!,
        profile,
        mesocycle,
        exclusions: compiledExerciseExclusions,
        planCreatedAt: mesocycleCreatedAt ?? profile.created_at ?? new Date().toISOString(),
        mesocycleCreatedAt: mesocycleCreatedAt ?? profile.created_at,
        now: getAppNow(profile.id),
        context: await loadPlanEditContext(profile, mesocycle, mesocycleCreatedAt ?? profile.created_at),
      }))
      if (!rebuilt) {
        // confirmWeightBasisOffer returns null when it did NOT rebuild — the
        // row was already answered elsewhere, or there were no future weeks
        // left to touch. An earlier cut posted the success receipt anyway,
        // which is the app claiming a write that never happened; a browser
        // run caught it. Leave the offer standing so the choice is still
        // theirs to make.
        setAdaptationMessages(prev => [
          ...prev,
          { text: "That offer had already been answered, so nothing changed. Your plan is as it was." },
        ])
        return
      }
      setAdaptationMessages(prev => [
        ...prev.filter(m => m.weightBasisOfferId !== id),
        // A receipt, not a celebration — the same plain statement of what
        // changed that every other write in this app produces.
        { text: 'Done — the rest of your plan now uses your real weight. Log a set and it keeps tuning from there.' },
      ])
    } catch (err) {
      console.error('Weight-basis rebuild failed:', err)
      setAdaptationMessages(prev => [
        ...prev.filter(m => m.weightBasisOfferId !== id),
        { text: `${couldNot('rebuild your plan just then')} Nothing was changed — try again in a moment.` },
      ])
    } finally {
      setLoadSuggestionBusy(null)
    }
  }


  const handleWeightBasisDecline = async (id: string) => {
    setLoadSuggestionBusy(id)
    try {
      await declineWeightBasisOffer(id)
      setAdaptationMessages(prev => prev.filter(m => m.weightBasisOfferId !== id))
    } finally {
      setLoadSuggestionBusy(null)
    }
  }

  // Calibration week's answer, written into the printed program. Her ruling,
  // 10 Sep 2026: from a calibration week the heaviest logged set re-anchors
  // the rest of the block AUTOMATICALLY, once — the printed number was an
  // admitted guess and the cue promised "your heaviest set becomes next
  // week's weight". Weeks after calibration follow his log on their own too, from 17 Dec 2026 (the re-forecast
  // sweep below, his "Update automatically"). Outside a calibration week this is a no-op.
  // START THE PLAN AGAIN FROM WEEK 1, after a very long break (plan-restart.ts; her
  // ruling 8 Oct 2026: OFFER it, one tap, never automatic). The new plan is born TODAY
  // on the app's clock, so week 1 starts today.
  // History, meals and the profile are untouched; only the plan is replaced.
  // Returns a sentence when it could not, null when it did.
  const handleRestartPlan = async (): Promise<string | null> => {
    if (!profile?.id) return couldNot('start your plan again')
    try {
      // (Which lifts he has logged, read again: a weight he has lifted climbs as the plan has it, guessed-climb.ts.)
      await noLongerThan(readTrainingHistory(profile.id), 6000)
      const weeks = buildRestartedPlan(profile, effectiveExclusions)
      if (weeks.length === 0) return couldNot('start your plan again')
      const bornAt = getAppNow(profile.id).toISOString()
      await saveMesocycle(profile.id, weeks, bornAt)
      // A plan started again starts the fat-loss tree again too (calorie-adjustment.ts): no trim carried, dated today.
      const fresh = adjustmentOnRestart(nutritionGoalOf(profile), targetsToday(profile.id))
      if (profile.calorie_adjustment || fresh) void saveCalorieAdjustment(profile.id, fresh).then(r => { if (r === 'saved') patchProfileFor(profile.id, { calorie_adjustment: fresh }) }).catch(() => {})
      // B8b review 1: her restarted plan (and its fat-loss reset) is SAVED under her id whatever happens; only what is
      // drawn on the screen waits for her to still be the one shown. Done for her, so nothing to say to anyone else.
      if (!stillShown(profile.id)) return null
      drawPlan(profile.id, weeks)
      setExercisePlan(weeks[0].days)
      rebuildLanded()
      void sayPlanTaken()
      setMesocycleCreatedAt(snapPlanStart(bornAt, weeks[0]?.days))
      setLogsVersion(v => v + 1)
      bumpCoachData()
      return null
    } catch (err) {
      console.error('Restarting the plan failed:', err)
      return stillShown(profile.id) ? couldNot('start your plan again') : null
    }
  }

  const handleCalibrationSessionFinished = async ({ date, dayName, day }: { date: string; dayName: string; day: RampFinishFacts }) => {
    // Every Finish, testing week or not: today's session now counts for the weeks ahead (the re-forecast sweep).
    setFinishedOn(date)
    if (!profile?.id || mesocycle.length === 0) return
    try {
      // FINISH SEES WHAT THE CARD SAW (the lead's review of 3d32785, M1): the card's profile (ease-offs laid over) and its
      // reading of the break, so the summary's preview, the saved plan and the card agree.
      const r = await applyCalibrationAnchors({
        profileId: profile.id,
        profile: poolProfile ?? profile,
        mesocycle,
        planCreatedAt: mesocycleCreatedAt ?? profile.created_at,
        sessionDate: date,
        dayName,
        // The card's own per-lift reading and whether its ease-off read landed (items 1-2): not known re-anchors no block.
        day,
      })
      if (r.applied.length === 0 || r.nextWeekNumber == null) return
      // Null when next week's own number did not move (a later week of the
      // block did): the plan is adopted either way, and nothing is announced
      // that the person could not go and see.
      const said = calibrationAnchorMessage(r.nextWeekNumber!, r.applied)
      if (said) setAdaptationMessages(prev => [...prev, { text: said }])
    } catch (err) {
      console.error('[calibration-anchor] failed to re-anchor the program:', err)
    }
  }

  // THE TESTING WEEK COUNTS HOWEVER IT WAS LOGGED (18 Nov 2026). Finish anchors today's session above; this covers
  // every testing-week day already behind him that Finish never saw: a session the six-hour window closed, one
  // logged through "I did it, not in the app", one the coach logged, a set added after Finish. Same rule, same
  // sentence. Runs once the plan has been read from the server (never on the phone's kept copy alone), when the day
  // turns, and after a log lands from another surface.
  const mesocycleNow = useRef(mesocycle)
  mesocycleNow.current = mesocycle
  /** The plan as it is this moment (plan-live.ts). */
  const planNow = (id: string) => planInHand(id, mesocycleNow.current)
  // THE SCREEN DRAWS THE PLAN IN HAND, whoever wrote it and in whatever order the answers come back.
  useLayoutEffect(() => {
    const id = profile?.id
    if (!id) return
    if (planInHand(id, []).length === 0 && mesocycleNow.current.length > 0) holdPlan(id, mesocycleNow.current)
    return onPlanInHand(id, setMesocycle)
  }, [profile?.id])
  // AND THE APP WRITES TO IT FOR HIM AS HE IS NOW: a health answer, a due date, an injury or a ban reaches a check already on its way (plan-live.ts).
  const banned = compiledExerciseExclusions.join('|')
  useLayoutEffect(() => {
    if (profile?.id) holdPerson(profile.id, { profile, pool: poolProfile ?? profile, exclusions: compiledExerciseExclusions })
  }, [profile, poolProfile, banned]) // eslint-disable-line react-hooks/exhaustive-deps
  const planReady = mesocycle.length > 0 && planFromServer
  const sweepToday = profile?.id ? getLocalDateString(getAppNow(profile.id)) : null
  useEffect(() => {
    // THE SWEEP SEES WHAT FINISH SEES (the lead's re-review of f88f3f0, item 6): the card's profile, ease-offs laid over,
    // and only once the ease-off read has landed (item 2: a read not landed or failed is not known, so nothing is swept on
    // a guess; it runs when the read lands).
    if (!profile?.id || !planReady || !sweepToday || !adaptationsKnown) return
    let live = true
    startupWrites.current.push(sweepCalibrationWeek({
      profileId: profile.id,
      profile: poolProfile ?? profile,
      // The block ramp's facts start from the stored profile and lay the ramp day's ease-offs over it (M3), as the offer.
      rampBaseProfile: profile,
      current: () => planNow(profile.id!),
      planCreatedAt: mesocycleCreatedAt ?? profile.created_at,
      today: sweepToday,
    }).then(r => {
      if (!live || r.applied.length === 0 || r.nextWeekNumber == null) return
      const said = calibrationAnchorMessage(r.nextWeekNumber, r.applied)
      if (said) setAdaptationMessages(prev => [...prev, { text: said }])
    }).catch(err => console.error('[calibration-anchor] the sweep failed:', err)))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, planReady, mesocycleCreatedAt, sweepToday, logsVersion, coachDataVersion, adaptationsKnown])

  // THE WEEKS AHEAD FOLLOW HIS LOG, ON THEIR OWN (reforecast.ts; his ruling 17 Dec 2026, "Update automatically"): after a
  // log lands, the day turns or the plan is read, each lift's weeks after this one are re-forecast from what he lifted,
  // saved, and said in one Exercise line with an Undo for ten minutes. Never a trained or running day; down only where a log
  // was corrected or the card is holding the lift (reforecast.ts).
  const [reforecast, setReforecast] = useState<{ applied: AppliedReforecast | null; line: string; undoUntil: number; said?: string } | null>(null)
  /** The date a session was last finished on this phone: today's sets count for the re-forecast once Finish is tapped. */
  const [finishedOn, setFinishedOn] = useState<string | null>(null)
  // A SET PUT RIGHT OR TAKEN OFF AFTER FINISH re-runs the sweep below (22 Dec 2026), a few seconds after the last change so
  // the write has landed; before Finish nothing of today's is read, so a running session never costs a read here.
  const [setEditTick, setSetEditTick] = useState(0)
  useEffect(() => {
    if (finishedOn == null || finishedOn !== sweepToday) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const off = subscribeSetLogView(() => { clearTimeout(timer); timer = setTimeout(() => setSetEditTick(n => n + 1), 4000) })
    return () => { off(); clearTimeout(timer) }
  }, [finishedOn, sweepToday])
  useEffect(() => {
    if (!profile?.id || !planReady || !sweepToday || !adaptationsKnown) return
    let live = true
    const pid = profile.id
    const sweepProfile = poolProfile ?? profile
    // LOADED ON DEMAND (test:bundle): the re-forecast pulls the progression engine and the testing week's reader, which
    // the first paint never needs.
    startupWrites.current.push(import('@/lib/reforecast').then(({ applyReforecast, isFailedReforecast }) => applyReforecast({
      profileId: pid,
      profile: sweepProfile,
      current: () => planNow(profile.id!),
      planCreatedAt: mesocycleCreatedAt ?? profile.created_at ?? "",
      today: sweepToday,
      todayFinished: finishedOn === sweepToday,
      now: getAppNow(profile.id),
    }).then(r => {
      if (!r) return
      // EVERY WRITE SUCCEEDS OR SAYS IT DID NOT (the lead's review, item 7): a save that failed is said on the line.
      if (isFailedReforecast(r)) { if (live) setReforecast({ applied: null, line: r.text, undoUntil: 0, said: r.text }); return }
      setReforecast({ applied: r, line: r.line, undoUntil: Date.now() + 10 * 60 * 1000 })
    })).catch(err => console.error('[reforecast] the sweep failed:', err)))
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, planReady, mesocycleCreatedAt, sweepToday, logsVersion, coachDataVersion, adaptationsKnown, finishedOn, setEditTick])
  const handleReforecastUndo = async (): Promise<{ ok: boolean; text: string }> => {
    if (!profile?.id || !reforecast?.applied) return { ok: false, text: 'Nothing to put back.' }
    const { undoReforecast } = await import('@/lib/reforecast')
    const r = await undoReforecast(profile.id, reforecast.applied, planNow(profile.id))
    setReforecast(prev => (prev ? { ...prev, said: r.text } : prev))
    return r
  }

  // A SAVED PLAN TAKES THE CURRENT WARM-UP PRICE AND PUTS ITS COMPOUNDS WITH THE COMPOUNDS — ONE PASS, ONE SAVE (the
  // lead's review of b1575ff). primer-repair.ts: a warm-up weight written by an older rule (his 8 kg swing) is repriced.
  // compound-repair.ts: a press saved after the lateral raises moves up, as every edit path already places it. THE
  // CURRENT PLAN WEEK IS LEFT ALONE by the re-order: it holds today's row, a session moved onto today, one pulled in by
  // "Train anyway" and anything logged today, and a started session is never redrawn; it is put right from next week.
  // A save that fails says so, once, where adaptation notes show.
  useEffect(() => {
    if (!profile?.id || !planReady) return
    const profileId = profile.id
    const liveWeek = getActiveMesocycleWeek(mesocycleCreatedAt ?? profile.created_at, getAppNow(profileId), mesocycleNow.current.length || 4)
    const tidied = (from: MesocycleWeek[], now: UserProfile) => {
      const primed = repricePrimerSlots(from, now), ordered = placeSavedCompounds(primed.next, liveWeek)
      return primed.changed.length + ordered.changed.length > 0 ? { next: ordered.next, value: null } : null
    }
    startupWrites.current.push(writeForApp(profileId, planNow(profileId), { profile }, async (from, who) => tidied(from, who.profile)).then(r => {
      if (r.landed || !r.error) return
      console.error('[plan-repair] could not save:', r.error)
      setAdaptationMessages(prev => [...prev, { text: "I tidied your plan's warm-up weights and exercise order but couldn't save it just now. It will try again next time you open the app." }])
    }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id, planReady, profile?.weight_kg, profile?.training_experience, profile?.gender])

  /**
   * THE FIRST SESSION BACK AFTER WEEKS AWAY, WRITTEN INTO THE PLAN (28 Dec 2026, come-back.ts): the card already shows it smaller; this makes
   * the session's own count agree, today and in the days after. THE LAST STEP OF THE START-UP CHAIN (startupStage), worked out on the
   * plan as it stands once every read is in, and one week saved, never the plan. Once a day, only over the server's plan, never once a set
   * is logged today, never while paused. A save that fails puts the week back and is asked again next open.
   */
  const comeBackTried = useRef('')
  const comeBackTurn = !!profile?.id && startupStage?.id === profile.id && startupStage.at === 'come-back'
  useEffect(() => {
    if (!comeBackTurn || !planReady || !profile?.id || !sweepToday) return
    const id = profile.id, now = getAppNow(id), createdAt = mesocycleCreatedAt ?? profile.created_at
    if (comeBackTried.current === `${id}|${sweepToday}` || isPausedOn(sweepToday, profile.plan_paused_since ?? dueDatePauseSince(profile, sweepToday))) return
    comeBackTried.current = `${id}|${sweepToday}`
    void (async () => {
      const [{ comeBackToday }, { layoffStatus }, { getLastWorkingSessionDate, getLocalSetsForDate, getSetsForDate, getTrainingRows }, { sessionTrainedOn }, { backBefore }] = await Promise.all([import('@/lib/come-back-plan'), import('@/lib/layoff'), import('@/lib/set-log-store'), import('@/lib/session-trained'), import('@/lib/back-sessions')])
      const lastSessionDate = await getLastWorkingSessionDate(id, sweepToday), status = layoffStatus(lastSessionDate, sweepToday)
      if ((await getSetsForDate(id, sweepToday)).length > 0 || shownProfileId.current !== id) return
      const since = backBefore(await getTrainingRows(id), sweepToday)
      if (!createdAt) return
      // Worked out on the plan as it stands, and again if he or a sweep changed it meanwhile (plan-live.ts).
      const wrote = await writeForApp(id, planNow(id), { profile, pool: poolProfile ?? profile }, async (plan, who) => {
        // (A set logged since the reads above: he has begun, and the session stays as he sees it.)
        if (shownProfileId.current !== id || getLocalSetsForDate(id, sweepToday).rows.length > 0) return null
        // The session he trains TODAY: moved here, borrowed ("Train anyway"), or the weekday's own. Moved away or not read: nothing is written,
        // and the log says what it was afterwards (back-sessions.ts). Asked each time: he may have moved it since.
        const trains = await sessionTrainedOn(id, sweepToday, createdAt, plan.length)
        if (!trains) return null
        const week = await comeBackToday({ profileId: id, profile: who.pool, mesocycle: plan, planCreatedAt: createdAt, liveWeek: getActiveMesocycleWeek(createdAt, now, plan.length), today: sweepToday, status, lastSessionDate, trains, ...(since !== undefined ? { since } : {}) })
        return week ? { next: plan.map(w => (w.week_number === week.week_number ? week : w)), value: null } : null
      })
      if (!wrote.landed) return
      bumpCoachData()
    })().catch(err => console.warn('[come-back] today keeps the plan\'s own sets', err))
  }, [comeBackTurn, planReady, profile?.id, sweepToday, profile?.plan_paused_since]) // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * The write behind a ban — recording the preference, rewriting the plan,
   * and handing back an Undo that reverses both (screen-ban.ts, shared with
   * the browser harness). Reached only AFTER the Exercise tab's confirm sheet
   * (M10, 9 Oct 2026): until then this ran on one tap of a menu item, with no
   * question before it and no word after it. The sheet shows the result, so
   * a failure is said where the tap was rather than at the top of the page.
   */
  const handleBanExercise = async (exerciseName: string): Promise<BanOutcome> => {
    if (!profile?.id) return { error: null, banned: false, undo: null }
    const profileId = profile.id
    return banOnScreen({
      // The replacement must not be something a running adaptation rules out.
      profile: poolProfile ?? profile, mesocycle, exerciseName,
      exclusions: compiledExerciseExclusions,
      planCreatedAt: mesocycleCreatedAt,
      show: weeks => drawPlan(profile.id!, weeks),
      reloadMemory: () => reloadMemory(profileId),
    })
  }

  const handleSwapExercise = async (
    weekNumber: number,
    dayName: string,
    exIndex: number,
    newExercise: ExerciseEntry,
    scope: SwapScope
  ) => {
    if (!profile || mesocycle.length === 0) return
    // ONE FUNCTION, shared with the browser harness (screen-swap.ts) so a
    // driver taps the same swap this screen runs. It says when nothing
    // changed, and puts the plan back when the write fails.
    setWriteError(await swapOnScreen({
      profile, mesocycle, weekNumber, dayName, exIndex, newExercise, scope,
      planCreatedAt: mesocycleCreatedAt ?? profile.created_at,
      show: weeks => drawPlan(profile.id!, weeks),
    }))
  }

  /**
   * The user said yes to rebuilding around a change they just made.
   *
   * FORWARD ONLY. Past weeks hold logged sets — real work they actually did —
   * so rewriting them would make their own history disagree with what they
   * remember doing. rebuildFromCurrentWeek enforces that; this just supplies
   * the week to start from.
   */
  /**
   * A corrected implement ceiling, applied to the plan she is already in.
   *
   * ASHLEY'S RULING, 13 Sep 2026: update this plan's weights now, from this
   * week onward, exercises unchanged, and say what moved. So this APPLIES
   * rather than offering — there is no confirm dialog — but it is never
   * silent: the receipt names the largest move and its two numbers.
   *
   * It is not `handleConfirmRebuild`'s sibling by accident of placement. That
   * one regenerates weeks and can change which exercises the plan holds; this
   * one may not, which is why it goes through `repriceForCorrectedProfile`
   * rather than `rebuildFromCurrentWeek`.
   */
  const handleCeilingsCorrected = async (patch: Partial<UserProfile>) => {
    if (!profile?.id || mesocycle.length === 0) return
    const forId = profile.id
    const corrected = { ...profile, ...patch } as UserProfile
    // THE APP'S CLOCK, never the phone's raw one (QA walk Q2, 11 Dec 2026): with the clock moved (the test page's
    // dev clock) a rebuild read week 13 on week 1 and rebuilt weeks nobody was in.
    const liveWeek = getActiveMesocycleWeek(
      mesocycleCreatedAt ?? profile.created_at, getAppNow(profile.id), mesocycle.length || 4,
    )
    let changes: ReturnType<typeof repriceForCorrectedProfile>['changes'] = []
    try {
      await onLatestPlan(forId, mesocycle, async plan => {
        const r = repriceForCorrectedProfile(plan, profile, corrected, repriceableWeekNumbers(plan, liveWeek))
        changes = r.changes
        // (Only the days that moved are sent.)
        if (changes.length > 0) await savePlan(forId, plan, r.mesocycle)
      })
    } catch (err) {
      console.error('Re-pricing after a corrected ceiling failed to save — reverting', err)
      if (stillShown(forId)) setWriteError("Your weights couldn't be updated just now — the plan is unchanged.")
      return
    }
    if (changes.length === 0) return
    if (!stillShown(forId)) return
    const text = describeReprice(changes)
    if (text) setAdaptationMessages(prev => [...prev, { text }])
  }

  /**
   * "END NOW" — Profile's line, the Exercise tab's line and the coach's
   * "recovered" card all land here. The coach has always said "tell me anytime
   * to end it early"; until 9 Oct 2026 nothing could.
   *
   * Puts back what the adaptation itself changed, on days not yet trained,
   * and keeps anything the person has edited on those days since
   * (revertAdaptationChanges). Returns a sentence when it could not, so the
   * caller says so instead of the line quietly staying put.
   */
  const handleEndAdaptation = async (adaptationId: string): Promise<string | null> => {
    // NOT A SILENT SUCCESS (run 5, H27): null means "ended", so a tap that could not run must say why.
    if (!profile?.id) return "That can't be ended until your profile has loaded."
    if (endingAdaptationId) return 'One change is already being ended — give it a moment, then try again.'
    setEndingAdaptationId(adaptationId)
    // ONLY ONTO THE PROFILE IT WAS ENDED FOR (B6, 13 Dec 2026), as the restore sweep's setters: a reset or another
    // sign-in while it ran keeps its own plan and list. The ending itself was his and stands.
    const forId = profile.id
    try {
      const context = await loadPlanEditContext(profile, mesocycle, mesocycleCreatedAt ?? profile.created_at)
      const result = await endAdaptationEarly(profile.id, adaptationId, {
        mesocycle, isProtected: context.isProtected, profile, exclusions: effectiveExclusions, planCreatedAt: mesocycleCreatedAt ?? profile.created_at,
        readFailed: context.readFailed, adaptations: context.adaptations, again: context.again,
      })
      if (!result.mesocycle) {
        refreshAdaptations()
        return "That didn't end just now — try again in a moment."
      }
      // PARTIAL, as below: marked ended whoever is on screen, so a read of his list that lands later leaves it out.
      adaptationsOrder.ended(adaptationId)
      if (shownProfileId.current !== forId) return null
      // PARTIAL, so it never makes a read in flight stale (13 Dec 2026, item 1): a boot restore or another ease-off's
      // refresh still lands, less this one.
      setActiveAdaptations(prev => adaptationsOrder.landed(prev))
      setLogsVersion(v => v + 1)
      return null
    } catch (err) {
      console.error('Ending an adaptation early failed:', err)
      return "That didn't end just now — try again in a moment."
    } finally {
      setEndingAdaptationId(null)
    }
  }

  /**
   * The rebuild from this week, for a given profile: shared by the rebuild offer below and the first-session lifts
   * card (which rebuilds from a profile it has just saved, so it cannot wait for the state to catch up). Returns the
   * sentence to show when it fails, or null when the plan was rebuilt and saved.
   */
  /** "Couldn't be rebuilt", until a rebuild lands: the try that worked had left it on screen (the third review, 27 Dec 2026). */
  const rebuildFailedSaid = useRef<string | null>(null)
  const sayRebuildFailed = (said: string) => { rebuildFailedSaid.current = said; setWriteError(said) }
  const rebuildLanded = () => setWriteError(cur => (cur !== null && cur === rebuildFailedSaid.current ? null : cur))
  /**
   * HIS WALKS ARE OVER, SAID ON ANOTHER PHONE (the third review): his answers and the plan that phone built are taken together, and
   * never his walks written over it. False when the plan could not be read: then nothing here changes, and it is asked again.
   */
  const takePlanBuiltElsewhere = async (id: string, now: HealthScreenPatch): Promise<boolean> => {
    const got = await restoreMesocycle(id, true).catch(() => null)
    if (!stillShown(id)) return true
    if (!got) { askHealthAgain(); return false }
    heldPlanOwed.current = false
    setPlanInvalidation(null)
    if (got.createdAt) setMesocycleCreatedAt(got.createdAt)
    holdPlan(id, got.weeks, true)
    drawPlan(id, got.weeks)
    setExercisePlan(got.weeks.find(w => w.week_number === 1)?.days ?? got.weeks[0].days)
    setProfile(prev => (prev && prev.id === id ? withHealthAnswers(prev, now) : prev))
    setLogsVersion(v => v + 1)
    bumpCoachData()
    return true
  }
  /** Before this phone builds over his walks: does the server say they are over? Then that plan is taken instead. */
  const builtElsewhere = async (id: string): Promise<boolean> => {
    if (!profile || !onEasyWalks(profile)) return false
    const now = await readHealthScreen(id)
    if (!now || onEasyWalks(now)) return false
    await takePlanBuiltElsewhere(id, now)
    return true
  }
  const rebuildPlanFrom = async (
    p: UserProfile, seedKey?: string, cause?: PlanInvalidation | null,
    /** `fromDate`: the first date it may change (R5). `isCurrent`: false once a later request has started; nothing is then written (U1). */
    run: { fromDate?: string; isCurrent?: () => boolean } = {},
  ): Promise<string | null> => {
    if (!p.id) return `${couldNot('rebuild your plan just now')} Nothing has changed.`
    // (A tick made here now, title '', becomes walks whatever another phone built.)
    if (cause?.title !== '' && await builtElsewhere(p.id)) return cause?.field === 'health_symptoms' ? REBUILD_SUPERSEDED : GP_WORDS.builtElsewhere
    const currentWeek = getActiveMesocycleWeek(
      mesocycleCreatedAt ?? p.created_at, getAppNow(p.id), mesocycle.length || 4,
    )
    // Which days are already trained, read at the moment of the tap: the
    // rebuild leaves every one of them exactly as it is.
    const context = await loadPlanEditContext(p, mesocycle, mesocycleCreatedAt ?? p.created_at)
    // R3 (the lead, 11 Dec 2026): a read that failed is never planned on; nothing is written, and it says so.
    if (context.readFailed) return REBUILD_READ_FAILED
    // (The whole of it again on the plan as it is when that moved while it was worked out: PlanMoved, plan-live.ts.)
    return onLatestPlan(p.id, mesocycle, async plan => {
    const result = await rebuildFromCurrentWeek(p, effectiveExclusions, plan, currentWeek, context, { seedKey, ...(run.fromDate ? { fromDate: run.fromDate } : {}), ...rebuildKeepFor(p, cause) })
    if (run.isCurrent && !run.isCurrent()) return REBUILD_SUPERSEDED
    if (!result.ok || !result.mesocycle) return result.error ?? `${couldNot('rebuild your plan just now')} Nothing has changed.`
    const rebuilt = result.mesocycle
    const write = async (): Promise<string | null> => {
      // HER PLAN IS ALWAYS SAVED UNDER HER ID (B8b review 3): a sign-in switch or reset during the reads above stops only
      // what is drawn on the screen now showing somebody else; her own rebuilt plan still lands, so a saved due date or
      // first-session lifts never sit beside a plan that was never rebuilt.
      try {
        // Same reasoning as the ban path: this is an EDIT of the live plan,
        // so the original creation time has to survive or live-week
        // detection rewinds to week 1.
        await saveMesocycle(p.id!, rebuilt, mesocycleCreatedAt ?? p.created_at, plan)
      } catch (err) {
        // The profile change itself already landed and is real. Only the plan
        // rewrite failed, so say exactly that rather than implying the injury
        // was not saved.
        console.error('Persisting rebuild failed:', err)
        if (!stillShown(p.id)) return REBUILD_SUPERSEDED
        return "That change is saved, but your plan couldn't be rebuilt right now — reopen the app to try again."
      }
      if (!stillShown(p.id)) return REBUILD_SUPERSEDED
      drawPlan(p.id!, rebuilt)
      lastRebuilt.current = planInHand(p.id, rebuilt)
      rebuildLanded()
      setLogsVersion(v => v + 1)
      return null
    }
    // #15: an automatic rebuild writes in turn, and only if it is still the latest when its turn comes, immediately
    // before the save, so the database ends on the latest request's plan.
    return run.isCurrent ? autoRebuildWrites.current.write(run.isCurrent, write) : write()
    })
  }
  const lastRebuilt = useRef<MesocycleWeek[] | null>(null)
  /** U1: each automatic rebuild takes a number; only the latest one's result is written or shown. */
  const autoRebuildWrites = useRef(makeLatestWins())

  /**
   * HER DUE DATE REBUILDS THE PLAN AT ONCE (his ruling 11 Dec 2026, "Rebuild automatically"; due-date-ask.ts). A change
   * that carries `automatic` gets no question: the rebuild road runs from today, keeping trained days, history and his
   * exercises except what her new weeks rule out, and one line says so with an Undo. The save has already landed (both
   * roads call this only after it). A failure says so and offers to try again; it is never silent. Undo puts the plan back
   * EXCEPT a move her weeks rule out (the pregnancy rules are a hard stop), and says so.
   */
  type DueDateNotice =
    | { kind: 'working' }
    | { kind: 'done'; previous: MesocycleWeek[]; rebuilt: MesocycleWeek[]; p: UserProfile; fromWeek: number; at: number; changedDays: { weekNumber: number; dayName: string }[] }
    | { kind: 'failed'; inv: PlanInvalidation; text?: string }
    | { kind: 'undone' } | { kind: 'late'; text?: string }
  const [dueDateNotice, setDueDateNotice] = useState<DueDateNotice | null>(null)
  const runAutomaticRebuild = async (inv: PlanInvalidation) => {
    if (!profile?.id || !inv.automatic || mesocycle.length === 0) return
    const p: UserProfile = { ...profile, ...inv.automatic }
    const previous = mesocycle
    const now = getAppNow(p.id!)
    const today = getLocalDateString(now)
    const fromWeek = getActiveMesocycleWeek(mesocycleCreatedAt ?? p.created_at, now, mesocycle.length || 4)
    // THE LATEST REQUEST WINS (U1): a second due date typed while the first rebuild runs discards the first's result.
    const isCurrent = autoRebuildWrites.current.begin()
    setDueDateNotice({ kind: 'working' })
    lastRebuilt.current = null
    // FROM TODAY (R5): never a day before it, whatever week it sits in.
    const failed = await rebuildPlanFrom(p, `due-date:${p.id}:${inv.automatic.due_date ?? 'none'}:${today}`, inv, { fromDate: today, isCurrent })
    // B8b review 2: a run that is no longer the latest leaves the banner to the run that is; one whose person is no
    // longer shown clears its "working" line, so it never sticks on the next person's screen.
    if (!stillShown(p.id)) { setDueDateNotice(n => (n?.kind === 'working' ? null : n)); return }
    if (failed === REBUILD_SUPERSEDED || !isCurrent()) return
    const rebuilt = lastRebuilt.current
    if (failed || !rebuilt) { setDueDateNotice({ kind: 'failed', inv, ...(failed === REBUILD_READ_FAILED ? { text: failed } : {}) }); return }
    bumpCoachData()
    const changedDays = changedPlanDays(previous, rebuilt, fromWeek)
    setDueDateNotice({ kind: 'done', previous, rebuilt, p, fromWeek, at: Date.now(), changedDays })
  }
  const undoDueDateRebuild = async () => {
    const n = dueDateNotice
    if (!n || n.kind !== 'done' || !n.p.id) return
    // Only while the plan is as the rebuild left it, and for ten minutes (measured on the clock that elapses).
    if (mesocycle !== n.rebuilt || Date.now() - n.at > 10 * 60_000) { setDueDateNotice({ kind: 'late' }); return }
    // A SET LOGGED ON A DAY IT CHANGED IS THE RECORD (U1, as the plan update): the Undo refuses, and a read that failed
    // refuses too, never guessing.
    const context = await loadPlanEditContext(n.p, mesocycle, mesocycleCreatedAt ?? n.p.created_at)
    if (!stillShown(n.p.id)) return
    if (context.readFailed) { setDueDateNotice({ kind: 'late', text: DUE_DATE_REBUILD_WORDS.undoCantCheck }); return }
    if (n.changedDays.some(d => context.isProtected(d.weekNumber, d.dayName))) { setDueDateNotice({ kind: 'late', text: DUE_DATE_REBUILD_WORDS.undoTrained }); return }
    const { undoKeepingPregnancyRules } = await import('@/lib/keep-his-lifts')
    const { settleWeek } = await import('@/lib/settle-week')
    if (!stillShown(n.p.id)) return
    const undone = undoKeepingPregnancyRules(n.previous, n.rebuilt, n.p, mesocycleCreatedAt ?? n.p.created_at, n.fromWeek, context.isProtected)
    // A DAY THAT MIXES THE TWO (a banned move kept from the rebuild among his old rows) goes through the tail every
    // edit runs, so its order, warm-up and balance hold.
    const weeks = undone.weeks.map(w => {
      const was = n.previous.find(x => x.week_number === w.week_number)
      let out = w
      for (const d of w.days) if (was && d !== was.days.find(x => x.day === d.day)) out = settleWeek(out, d.day, n.p).week
      return out
    })
    try {
      await saveMesocycle(n.p.id, weeks, mesocycleCreatedAt ?? n.p.created_at, n.rebuilt)
    } catch (err) {
      console.error('Undoing the due-date rebuild failed:', err)
      if (!stillShown(n.p.id)) return
      setWriteError("That couldn't be undone just now. Your plan still follows your weeks.")
      return
    }
    if (!stillShown(n.p.id)) return
    setLogsVersion(v => v + 1)
    bumpCoachData()
    setDueDateNotice({ kind: 'undone' })
  }
  /**
   * THE RUNNING PLAN BECOMES THE WALKING START (gp-hold.ts). Trained days and history stay. Every screen already shows walks
   * from the moment of the tick (underGpHold), so a rebuild that fails only leaves the stored copy behind, and it says so.
   */
  const rebuildForGpHold = async (hold: NonNullable<PlanInvalidation['gpHold']>, quietly = false) => {
    if (!profile?.id || storedMesocycle.length === 0) return
    const p = { ...profile, ...hold } as UserProfile
    if (!quietly) setPlanInvalidation(null)
    const failed = await rebuildPlanFrom(p, undefined, { field: 'health_symptoms', title: '', detail: '' }, { fromDate: getLocalDateString(getAppNow(profile.id)) })
    if (!stillShown(p.id)) return
    heldPlanOwed.current = !!failed && failed !== REBUILD_SUPERSEDED
    if (failed && failed !== REBUILD_SUPERSEDED) { if (!quietly) sayRebuildFailed("You're on easy walks from now. The saved copy of your plan couldn't be updated just now, so I'll keep showing the walks."); return }
    bumpCoachData()
  }
  /**
   * THE HEALTH ANSWERS, SAVED FROM ANYWHERE BUT PROFILE'S OWN SHEET: his answer stands here as the server settles it (another
   * phone's newer one wins). `failed`: the sentence to say when it was refused. `now`: his profile with what stands.
   */
  const saveHealthAnswer = async (id: string, patch: HealthScreenPatch): Promise<{ failed: string | null; now: UserProfile | null }> => {
    try {
      const done = await saveHealthScreen(id, patch, profile ?? {})
      if (!stillShown(id) || !profile) return { failed: null, now: null }
      const say = healthSaveSay(done.how)
      if (say) setUnsavedProfileWarning(say)
      // (Not his yes, given here: another phone has said it already, and built his plan.)
      if (done.now && patch.gp_walks_since !== null && onEasyWalks(profile) && !onEasyWalks(done.now)) { await takePlanBuiltElsewhere(id, done.now); return { failed: null, now: null } }
      setProfile(prev => (prev && prev.id === id ? withHealthAnswers(prev, done.now ?? patch) : prev))
      return { failed: null, now: withHealthAnswers(profile, done.now ?? patch) }
    } catch (err) {
      console.error('Saving a health answer failed:', err)
      // AN ANSWER THAT HOLDS THE PLAN IS NEVER REFUSED (Undo, "keep me on easy walks"): kept on this phone and said, as a tick on
      // Profile is. A clearance the database refused changes nothing.
      // HIS YES TO THE PLAN IS KEPT TOO (the third review): the plan is built and saved by then, and he had been shown walks over it.
      const holding = profile && profile.id === id && (patch.gp_walks_since === null && !('health_symptoms' in patch) || 'health_symptoms' in patch && waitsForGp(withHealthAnswers(profile, patch)))
      if (holding && stillShown(id)) {
        setUnsavedProfileWarning(healthSaveSay(keepHealthScreen(id, patch, profile) ? 'kept' : 'open_only'))
        setProfile(prev => (prev && prev.id === id ? withHealthAnswers(prev, patch) : prev))
        return { failed: null, now: withHealthAnswers(profile, patch) }
      }
      return { failed: `${couldNot('save that just now')} Nothing has changed.`, now: null }
    }
  }
  /** The training his other answers earn, offered: from week 1 after a long wait, else from this week. */
  const gpOffer = (p: UserProfile): PlanInvalidation => {
    const signedUpOn = p.created_at ? getLocalDateString(new Date(p.created_at)) : null
    return gpClearedOffer(p, heldLong(p, getLocalDateString(getAppNow(p.id)), signedUpOn))
  }
  /** He said yes to the training plan (or started again from week 1): his walks end, and that is kept with his answers. */
  const sayPlanTaken = async () => {
    if (profile?.id && !waitsForGp(profile) && profile.gp_walks_since) await saveHealthAnswer(profile.id, planTakenPatch())
  }
  /** "My GP says I'm fine to train", said yes to, from any screen or the coach's card: saved, then the plan he has earned is OFFERED. */
  const handleGpClear = async (): Promise<string | null> => {
    if (!profile?.id || gpHoldState(profile) !== 'held') return null
    const id = profile.id
    const patch = clearancePatch(getLocalDateString(getAppNow(id)), profile)
    const { failed, now } = await saveHealthAnswer(id, patch)
    // (Another phone's newer tick may stand instead: then nothing is cleared, and nothing is offered.)
    // (Nor is anything offered where another phone has already built the plan: that one is on screen now.)
    if (now && !waitsForGp(now) && onEasyWalks(now) && stillShown(id)) setPlanInvalidation(gpOffer(now))
    if (failed) return failed
    return null
  }
  /** ...taken back: the same signs, waiting since the same day, and the plan is walks again. */
  const handleGpUndo = async (): Promise<string | null> => {
    if (!profile?.id || gpHoldState(profile) !== 'cleared') return null
    const id = profile.id
    const patch = clearanceUndoPatch(profile, new Date().toISOString())
    const { failed } = await saveHealthAnswer(id, patch)
    if (failed || !stillShown(id)) return failed
    const inv = detectPlanInvalidation(profile, patch)
    if (inv?.gpHold) void rebuildForGpHold(inv.gpHold)
    return null
  }
  const gpWalksAhead = !!profile && !waitsForGp(profile) && onEasyWalks(profile)
  if (profile?.id) {
    const p = profile
    noteGpHold(p)
    noteRunner(p)
    setGpClearHandler({ profileId: profile.id, clear: handleGpClear, undo: handleGpUndo, offer: () => { if (!waitsForGp(p)) setPlanInvalidation(gpOffer(p)) } })
  }
  /**
   * THE APP COMES BACK TO THE FRONT (the second review, 27 Dec 2026): another phone may have ticked a sign while this one sat in
   * his pocket with a session open. His answers are read again, at most once a minute, and a hold applies at once, the session
   * in progress included (useActiveSession closes it with its sets). A read that fails changes nothing, and is asked again a few
   * seconds on: no signal at the front and a signal a moment later must not wait out the minute. And a walking plan
   * whose save never landed is saved again.
   */
  const onFront = useRef<() => void>(() => {})
  const lastFront = useRef(0)
  /** A read that failed is asked again by itself: after 5 s, then 10, 20, 40 and every minute, only while the app is in front. */
  const healthAskWait = useRef(5_000)
  const healthAskTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const askHealthAgain = () => {
    clearTimeout(healthAskTimer.current)
    healthAskTimer.current = setTimeout(() => { lastFront.current = 0; onFront.current() }, healthAskWait.current)
    healthAskWait.current = Math.min(60_000, healthAskWait.current * 2)
  }
  useEffect(() => () => clearTimeout(healthAskTimer.current), [])
  onFront.current = () => {
    const id = profile?.id
    if (!id || isRestoring || document.visibilityState === 'hidden') return
    if (Date.now() - lastFront.current < 60_000) return
    lastFront.current = Date.now()
    void (async () => {
      await sendPendingHealthScreen(id)
      const now = await readHealthScreen(id)
      if (!now) { lastFront.current = Date.now() - 55_000; askHealthAgain() } else healthAskWait.current = 5_000
      if (!stillShown(id)) return
      if (now && onEasyWalks(profile) && !onEasyWalks(now)) { await takePlanBuiltElsewhere(id, now); return }
      // (Never over an answer he gave while this was being read.)
      if (now && !sameHealthAnswers(profile, now)) setProfile(prev => (prev && prev.id === id && sameHealthAnswers(prev, profile) ? withHealthAnswers(prev, now) : prev))
      if (now && waitsForGp(now) && !waitsForGp(profile) && gpHoldState(now) === 'held') await rebuildForGpHold({ health_symptoms: now.health_symptoms, health_symptoms_on: now.health_symptoms_on, health_symptoms_at: now.health_symptoms_at, gp_cleared_on: null, gp_walks_since: now.gp_walks_since })
      else if (heldPlanOwed.current && gpHoldState(now ?? profile) === 'held') await rebuildForGpHold({}, true)
    })().catch(console.error)
  }
  useEffect(() => {
    const go = () => onFront.current()
    document.addEventListener('visibilitychange', go)
    window.addEventListener('focus', go); window.addEventListener('online', go)
    return () => { document.removeEventListener('visibilitychange', go); window.removeEventListener('focus', go); window.removeEventListener('online', go) }
  }, [])
  // ...and on opening the app, once the plan is on screen.
  useEffect(() => {
    if (heldPlanOwedSeen > 0 && !isRestoring && heldPlanOwed.current && profile && gpHoldState(profile) === 'held' && storedMesocycle.length > 0) void rebuildForGpHold({}, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldPlanOwedSeen, isRestoring, profile?.id])
  /** Every change that may rebuild the plan comes through here: automatic ones run, the rest are offered. */
  const handlePlanInvalidated = (inv: PlanInvalidation) => {
    // A SYMPTOM WAS TICKED: walks at once, through the one rebuild road, with no question and nothing to undo while the tick
    // stands (taking the tick off, or "My GP says I'm fine to train", offers the plan back).
    if (inv.gpHold) { void rebuildForGpHold(inv.gpHold); return }
    // The tick came off ("None of these"): the same offer, read off how long the plan has been walks.
    if (inv.field === 'health_symptoms' && profile && !inv.restart) { setPlanInvalidation(gpOffer({ ...profile, gp_walks_since: profile.gp_walks_since ?? profile.health_symptoms_on })); return }
    // How often he trains shapes the first block only; past it there is nothing to offer.
    if (inv.field === 'current_training' && getActiveMesocycleWeek(mesocycleCreatedAt ?? profile?.created_at, getAppNow(profile?.id), mesocycle.length || 4) > (mesocycle.filter(w => w.block_number === 1).length || 4)) return
    if (inv.automatic) {
      const id = profile?.id
      const previousDue = inv.previous?.due_date ?? null
      void (async () => {
        // #13: a refused due date (out of the reader's range) neither rebuilds nor lifts a pause; now that Profile's write
        // has landed, the old date is written back over it.
        const refusal = id ? await dueDateRefusal(inv.automatic?.due_date, id) : null
        if (refusal && id) { refuseDueDate(id, previousDue, refusal); return }
        if (!stillShown(id)) return
        void clearMistakenDueDatePause(inv)
        void runAutomaticRebuild(inv)
      })()
    } else setPlanInvalidation(inv)
  }
  /**
   * A DUE DATE ENTERED BY MISTAKE, THEN CORRECTED (the lead's ruling D1, 11 Dec 2026): a past date paused the plan (the
   * due-date pause starts on it); corrected to a date still ahead, the pause it started is lifted, with no paused window
   * kept, since she was never really paused. Only the pause that date started: one she chose herself is left alone.
   */
  const clearMistakenDueDatePause = async (inv: PlanInvalidation) => {
    if (!profile?.id || !inv.automatic || !inv.previous) return
    const id = profile.id
    const today = getLocalDateString(getAppNow(id))
    const was = inv.previous.due_date ?? null
    const now = inv.automatic.due_date
    if (!was || profile.plan_paused_since !== was || (now != null && now <= today)) return
    try {
      const outcome = await savePlanPause(id, null)
      if (outcome === 'saved') setProfile(prev => (prev && prev.id === id ? { ...prev, plan_paused_since: null } : prev))
    } catch (err) {
      console.error('Lifting the due-date pause after a corrected date failed:', err)
      setWriteError("Your due date is saved, but the pause it started couldn't be lifted just now. Resume it from Profile.")
    }
  }

  /**
   * THE FIRST-SESSION LIFTS CARD (his "Ask at the first session", 14 Nov 2026; first-session-lifts.ts): his numbers are
   * saved and the plan rebuilt from this week around them, the first week's testing skipped. His tap on "Start from
   * these" is the yes. Returns the sentence to show when it fails; nothing is half-done silently.
   */
  const handleFirstSessionLifts = async (patch: Partial<UserProfile>): Promise<string | null> => {
    if (!profile?.id) return `${couldNot('save those numbers just now')} Nothing has changed.`
    try {
      await updateProfileField(profile.id, patch)
    } catch (err) {
      console.error('First-session lifts save failed:', err)
      return `${couldNot('save those numbers just now')} Nothing has changed.`
    }
    const next = { ...profile, ...patch }
    // B8b review 3: his numbers are saved and HIS plan is rebuilt and saved under his id even if somebody else is now on
    // screen (rebuildPlanFrom draws only for the person shown); the mirror and the card's answer are the shown person's.
    if (stillShown(profile.id)) setProfile(prev => (prev && prev.id === profile.id ? { ...prev, ...patch } : prev))
    const failed = await rebuildPlanFrom(next)
    return failed === REBUILD_SUPERSEDED || !stillShown(profile.id) ? null : failed
  }

  const handleConfirmRebuild = async () => {
    if (!profile?.id || rebuilding) return
    let rebuiltOk = false
    setRebuilding(true)
    try {
      // THE POSTNATAL RESTART (the lead's ruling P): a fresh plan from week 1, never a rebuild of the pregnancy-era one.
      const failed = planInvalidation?.restart ? (await builtElsewhere(profile.id)) ? REBUILD_SUPERSEDED : await handleRestartPlan() : await rebuildPlanFrom(profile, rebuildPreview?.seedKey, planInvalidation)
      if (failed === REBUILD_SUPERSEDED || !stillShown(profile.id)) return
      if (failed) {
        sayRebuildFailed(failed)
        return
      }
      // His yes to the training plan: only now do the walks end (gp-hold.ts onEasyWalks).
      if (planInvalidation?.field === 'health_symptoms') await sayPlanTaken()
      // THE FOOD HALF OF A GOAL CHANGE — Ashley's ruling, 17 Sep 2026, from
      // three options: training AND food, from this week. She rejected asking
      // about food as a second question, because somebody training for muscle
      // while still eating a fat-loss deficit is the worst of both.
      //
      // ONLY for the goal. Every other invalidating field (equipment, days,
      // injuries, style, session length, the known lifts) changes what you
      // DO, not what you need to eat — none of them is an input to
      // computeTargets, so regenerating meals for them would be a slow paid
      // call that changed nothing.
      //
      // The targets themselves already moved, at save time, through the macro
      // effect keyed on fitness_goal — this is the MEALS following them.
      // Deliberately here on the confirm rather than at save: it costs an edge
      // call and real time, and the dialog says it is coming, so it must not
      // start before the tap. What that leaves is stated in BACKLOG rather
      // than hidden: declining means new targets with the old meals still
      // fitted to the old ones, the same shape declining has always had.
      if (planInvalidation?.field === 'fitness_goal') await handleRegenerateAllMeals()
      // SAID WHERE THE TAP WAS (2 Nov 2026, the UX pass, item 4; whole-app test #29): the dialog closed and nothing
      // said the plan had changed. It now stays open on the result until she closes it.
      rebuiltOk = true
      setRebuildDoneFor(planInvalidation)
    } finally {
      setRebuilding(false)
      if (!rebuiltOk) setPlanInvalidation(null)
    }
  }
  const closeRebuildDialog = () => setPlanInvalidation(null)
  // A PROFILE ANSWER TAKEN BACK FROM THE CHAT (the lead's reviews, 5 Dec 2026). Its Apply raised Profile's rebuild offer;
  // its Undo must not leave that offer standing for an answer he no longer has, nor a plan rebuilt for it unsaid. An
  // offer not yet taken is withdrawn; a plan rebuilt FROM THAT CARD'S OFFER is offered the rebuild back, for the old
  // answer, ONLY WHILE IT IS STILL THE PLAN: the record keeps the shape of the plan that rebuild made (plan-shape.ts), so
  // any replacement since (a restart, a kit or equipment change, another rebuild, first-session lifts, New Plan) ends
  // it, in one place, while a re-priced weight does not.
  // THE PLAN'S SHAPE, NOT THE ARRAY (the lead's follow-up): the calibration sweep re-prices weights into a new array and
  // the plan is still the one the rebuild made, so the offer stands; any change of exercises ends it.
  const rebuiltForChatCard = useRef<{ cardId: string; shape: string } | null>(null)
  useEffect(() => {
    if (rebuildDoneFor?.fromChatCard) rebuiltForChatCard.current = { cardId: rebuildDoneFor.fromChatCard, shape: planShape(mesocycle) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rebuildDoneFor])
  const handleProfileAnswerUndone = (before: Partial<UserProfile>, cardId: string): 'withdrawn' | 'offered' | 'kept' | 'none' => {
    if (planInvalidation && planInvalidation.fromChatCard === cardId && rebuildDoneFor !== planInvalidation) { setPlanInvalidation(null); return 'withdrawn' }
    const rec = rebuiltForChatCard.current
    if (profile && rec && rec.cardId === cardId && rec.shape === planShape(mesocycle)) {
      rebuiltForChatCard.current = null
      const back = detectPlanInvalidation(profile, before)
      if (!back) return 'none'
      // ANOTHER OFFER STILL OPEN (card C's, say) is never written over: it stays, and this Undo says its rebuild was not offered.
      if (planInvalidation && rebuildDoneFor !== planInvalidation) return 'kept'
      setRebuildDoneFor(null); setPlanInvalidation(back); return 'offered'
    }
    return 'none'
  }
  // "LEAVE IT AS IT IS" LEAVES IT (his ruling 14 Nov 2026, "Undo the goal change"): a goal is saved before this question
  // and moves the calorie targets at once (1,810 to 1,448 kcal measured), so declining puts the old goal back and the
  // targets follow it through the same effect. Every other field's "leave it" keeps the saved answer, as before.
  const leaveAsItIs = async () => {
    const inv = planInvalidation
    setPlanInvalidation(null)
    if (inv?.field !== 'fitness_goal' || inv.previousGoal === undefined || !profile?.id) return
    const patch = { fitness_goal: inv.previousGoal } as Partial<UserProfile>
    handleProfilePatched(patch)
    try { await updateProfileField(profile.id, patch) } catch (err) { console.error('Putting the goal back did not save', err) }
  }

  // THE OFFER SAYS WHAT THE REBUILD WILL DO, read off a trial of it (run 5, H28, 11 Oct 2026): the same rebuild,
  // seeded, so the plan the tap applies is the plan the dialog described.
  const [rebuildPreview, setRebuildPreview] = useState<{ lines: string[]; seedKey: string } | null>(null)
  useEffect(() => {
    setRebuildPreview(null)
    if (!planInvalidation || !profile?.id || mesocycle.length === 0 || planInvalidation.restart) return
    let cancelled = false
    const seedKey = `profile-rebuild:${profile.id}:${planInvalidation.title}:${getLocalDateString(getAppNow(profile.id))}`
    const createdAt = mesocycleCreatedAt ?? profile.created_at
    const currentWeek = getActiveMesocycleWeek(createdAt, getAppNow(profile.id), mesocycle.length || 4)
    void (async () => {
      const context = await loadPlanEditContext(profile, mesocycle, createdAt)
      const trial = await rebuildFromCurrentWeek(profile, effectiveExclusions, mesocycle, currentWeek, context, { seedKey, ...rebuildKeepFor(profile, planInvalidation) })
      if (cancelled || !trial.ok || !trial.mesocycle) return
      const today = context.calendar.today
      // WALKS BECOMING TRAINING (gp-hold.ts): the days, never dozens of new exercises.
      if (planInvalidation.field === 'health_symptoms') {
        const week = trial.mesocycle.find(w => w.week_number === currentWeek + 1) ?? trial.mesocycle.find(w => w.week_number === currentWeek)
        const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].filter(n => week?.days.some(d => d.day === n && d.exercises.length > 0))
        setRebuildPreview({ seedKey, lines: names.length > 0 ? [GP_WORDS.trainingBack(names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0])] : [] })
        return
      }
      setRebuildPreview({ seedKey, lines: describeRebuild(mesocycle, trial.mesocycle, { start: { fromWeek: currentWeek, fromDate: today, said: 'from today' }, planCreatedAt: createdAt, moves: context.calendar.moves, today }) })
    })().catch(console.error)
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planInvalidation])

  // THE TRAINER'S LINE ON HOME — design_handoff_app_polish. The adaptation
  // messages used to render as a stack of InsightBanner tone="ai" above every
  // tab; now the FIRST one is the Home nudge, with its confirm/decline as
  // inline text buttons, and Home falls back to the coach tip when there is
  // none (Dashboard.tsx owns that fallback). Same handlers, same busy state,
  // same labels — only where it renders changed. The remaining messages wait
  // their turn: answering or dismissing the first reveals the next.
  const homeNudge = useMemo<TrainerNudgeProps | null>(() => {
    // On easy walks nothing about his lifts is offered: "start heavier" from before the tick waits with them (gp-hold.ts).
    const msg = adaptationMessages.find(m => !!m.goalId || !(profile && onEasyWalks(profile)))
    if (!msg) return null
    if (msg.loadSuggestionId) {
      const id = msg.loadSuggestionId
      const busy = loadSuggestionBusy === id
      return { text: msg.text, actions: [
        { label: busy ? 'Applying…' : 'Start heavier', onClick: () => void handleLoadSuggestionConfirm(id), disabled: busy },
        { label: 'Keep as is', onClick: () => void handleLoadSuggestionDecline(id), disabled: busy, secondary: true },
      ] }
    }
    if (msg.weightBasisOfferId) {
      const id = msg.weightBasisOfferId
      const busy = loadSuggestionBusy === id
      // "No thanks" and not "Dismiss": this records a permanent answer, and
      // the label has to say so.
      return { text: msg.text, actions: [
        { label: busy ? 'Rebuilding…' : 'Yes, redo them', onClick: () => void handleWeightBasisConfirm(id), disabled: busy },
        { label: 'No thanks', onClick: () => void handleWeightBasisDecline(id), disabled: busy, secondary: true },
      ] }
    }
    return { text: msg.text, actions: [{
      label: 'Dismiss', secondary: true,
      onClick: () => {
        if (msg.goalId) dismissGoalProximity(msg.goalId)
        setAdaptationMessages(prev => prev.filter(m => m !== msg))
      },
    }] }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adaptationMessages, loadSuggestionBusy, profile])

  const handleReset = async () => {
    setNewPlanResetting(true)
    try {
      // "New Plan" abandons the current profile — after this, its pending
      // local-first writes (logged sets/water/grocery/cardio) can never be
      // reached from the UI again to retry a failed sync. Give them one
      // last best-effort chance to land in the DB against the OLD profile
      // before it becomes unreachable, rather than leaving them stranded
      // in localStorage forever. Each queued item carries its own userId,
      // so this is safe to call regardless of which profile is "current."
      // Best-effort: a slow/offline flush must never block starting the
      // new plan (flushPending() itself already no-ops while offline).
      await Promise.race([
        Promise.allSettled([flushSetLogPending(), flushWaterPending(), flushGroceryPending(), flushCardioPending()]),
        new Promise(resolve => setTimeout(resolve, 4000)),
      ])
    } finally {
      // THE ONBOARDING DRAFT IS PART OF THE RESET. Reported live: "New Plan"
      // dropped straight onto the review card with every previous answer
      // filled in and Generate armed, instead of starting a fresh
      // conversation. The draft is a single GLOBAL key
      // (fitplan_onboarding_draft), not a per-profile one, so wiping the
      // profile left it behind for the next run to restore — every slot
      // confirmed, so readyToGenerate was true on mount and the review card
      // opened immediately.
      //
      // Completion already clears it (see handleOnboardingComplete); reset was
      // the one path that did not. An audit of every global localStorage key
      // in src/ says this was the only one missing: the appearance keys and
      // the offline set-log queues survive a reset deliberately (a theme is
      // not plan data, and queued sets carry their own profile id so they can
      // still sync). `test:reset-clears-draft` holds the whole list.
      clearOnboardingDraft()
      // The tester log belongs to the person being left (tester toolkit, 25 Nov 2026): off, and nothing of theirs waits.
      setTester(null)
      // New Plan is a choice to start again, so it goes straight to setup, past the welcome page.
      setWelcomeOpen(false)
      // A question parked during the OLD plan's setup ("I'll answer that once
      // you're set up") is owed to that setup's first chat, not the next
      // one's. test:reset-clears-draft caught this key the day it was added.
      localStorage.removeItem('fitplan_parked_questions')
      // Found by that same audit: the tab the OLD profile was last on would
      // otherwise greet the new one after onboarding.
      localStorage.removeItem(LAST_TAB_KEY)
      // The copy of the OLD plan kept for a fast open (boot-cache.ts). It is filed under the old profile and never
      // read for another, so this is tidiness, not safety: the next open starts from the server either way.
      clearBootSnapshot()
      clearKeptWeeks()
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem('active_session_cache')
      localStorage.removeItem('offline_log_queue')
      localStorage.removeItem('exercise_plan_cache')
      localStorage.removeItem('user_profile_cache')
      localStorage.removeItem('mesocycle_cache')
      // Sets ticked on the watch for the OLD plan's session: never pressed onto the new plan's rows.
      localStorage.removeItem('fitplan_watch_sets')
      // A watch End waiting for the OLD plan's session: never finishes the new plan's.
      localStorage.removeItem('fitplan_watch_finish')
      localStorage.removeItem('fitplan_watch_close')
      // ...nor a watch's weights start, its rests, or the ids saved for it (10 Dec 2026, watch-sync.ts).
      localStorage.removeItem('fitplan_watch_start')
      localStorage.removeItem('fitplan_watch_rest')
      localStorage.removeItem('fitplan_watch_saved')
      // THE WATCH LETS GO OF THE OLD PROFILE (W9, his report 21 Dec 2026): its today, week ahead and timer go, so nothing
      // is logged against the old plan's session; its sets still waiting stay stamped for the old profile alone, and the
      // new profile is told to the watch the moment it exists (startWatchBridge). Not awaited: the reset never waits.
      if (isPhoneApp()) void import('@/lib/watch-bridge').then(m => m.clearWatchOnSignOut()).catch(() => {})
      // The OLD person's recent foods on Nutrition's + sheet (batch 1): never offered to the next one.
      localStorage.removeItem('fitplan_recent_foods_v1')
      // ...nor the count of their ease-off endings that failed (B6 review, 1c).
      localStorage.removeItem('fitplan_easeoff_end_failures')
      shownProfileId.current = null
      setProfile(null)
      setMacros(null)
      // Per-profile derived state — leaving this set leaked the previous
      // profile's last weigh-in into the NEXT profile's target derivation.
      setLatestWeightKg(null)
      setExercisePlan([])
      if (profile?.id) forgetPlan(profile.id)
      setMesocycle([])
        setMealPools({})
      setManualMealPicks({})
      setExerciseExclusions([])
      // The remembered facts belong to the profile being left. The profile
      // handed to every tab is derived from them (the kit list), so a new
      // profile must not start life wearing the old one's kit.
      setMemoryFacts([])
      // NOTHING OF THE LAST PERSON SURVIVES A NEW PLAN (his Sal and Margaret test, 14 Nov 2026). The app is not
      // reloaded, so every piece of per-profile state is cleared here by name. The weight anchor was the serious one:
      // left set, the next profile's targets were worked out at the LAST person's weight (Margaret, who gave none,
      // got 1,596 kcal and 160 g from Sal-era 80 kg) and saved under the new id; the notice list carried Sal's
      // "targets moved" line onto Margaret's Home.
      setTargetWeightAnchorKg(null)
      anchorUnknownRef.current = false
      lastMacroInputsRef.current = null
      setAdaptationMessages([])
      setMealRegenerateError(null)
      setMealTopUpNote(null)
      setActiveAdaptationsForReset([])
      // A NEW PERSON NEVER INHERITS THE LAST ONE'S EASE-OFFS OR THEIR "READ" FLAG (the lead's third review, A).
      adaptationsOrder.reset()
      setActiveAdaptations([])
      setAdaptationsKnown(false)
      setPlanInvalidation(null)
      setGroceryItems([])
      setMemoryGoals([])
      setMemoryContextFacts([])
      setUnrecognisedDietaryRestrictions(null)
      setWriteError(null)
      // B8b review 2: every per-person notice goes with the person (a "working" due-date line has no OK to close it).
      setDueDateNotice(null)
      setRebuildPreview(null)
      setRebuildDoneFor(null)
      setMealRefitError(null)
      setInitialMealBuild(false)
      activeProfileIdRef.current = null
      // Two device keys that are not filed under a profile: the shopping day (and its snooze) and a chat draft.
      try { sessionStorage.removeItem('fitplan_chat_prefill_v1') } catch { /* private mode */ }
      setLogsVersion(0)
      setNewPlanResetting(false)
      setNewPlanConfirmOpen(false)
    }
  }

  /** Macro-accuracy round, Part 2 — same optimistic-apply + revert-on-failure shape as ProfileScreen's savePatch, plus the living-targets recompute (the split is one of computeTargets' inputs). */
  // SAYS WHETHER IT LANDED (Builder E's coach card needs the answer; Profile ignores it): a revert is a false.
  // MEALS COOKED ELSEWHERE, FOR THE COACH (Builder D's route): the same save Profile's grid uses (saveMealsElsewhere,
  // saved before it is believed), read live through a ref so a confirm re-plans against the answer as it is NOW.
  const mealsElsewhereLive = useRef(profile?.meals_elsewhere)
  mealsElsewhereLive.current = profile?.meals_elsewhere
  const mealsElsewhereController = useMemo(() => makeMealsElsewhereController({
    read: () => mealsElsewhereLive.current,
    save: async next => {
      if (!profile?.id) return 'failed'
      // A thrown save is a failure, said as one; 'not-yet' is only the database without the column (E's find, 29 Nov).
      const result = await saveMealsElsewhere(profile.id, next).catch(() => 'failed' as const)
      if (result === 'saved') patchProfileFor(profile.id, { meals_elsewhere: next })
      return result
    },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [profile?.id])

  const handleMacroSplitChange = (patch: Partial<UserProfile>): Promise<boolean> => {
    if (!profile?.id) return Promise.resolve(false)
    const revertPatch = Object.fromEntries(
      Object.keys(patch).map(k => [k, profile[k as keyof UserProfile]])
    ) as Partial<UserProfile>
    const updated = { ...profile, ...patch }
    setProfile(updated)
    // Reuse the current anchor: no weight moved, so no notice.
    const targets = computeTargets(updated, { latestWeightKg: targetWeightAnchorKg })
    setMacros(targets)
    // A FAILED SAVE AND A REJECTED ONE PUT THE SAME THING BACK (the lead's review SHOULD 11, 28 Nov 2026): a rejection had
    // left the new split showing while nothing was saved.
    const forId = profile.id
    const revert = (why: unknown) => {
      console.error('Macro split save failed — reverting', why)
      // B8b: put back only onto the person it was changed for.
      if (!stillShown(forId)) return false
      setProfile(prev => (prev ? { ...prev, ...revertPatch } : prev))
      setMacros(computeTargets({ ...updated, ...revertPatch }, { latestWeightKg: targetWeightAnchorKg }))
      return false
    }
    return Promise.resolve(supabase.from('fitness_profiles').update(patch).eq('id', profile.id)).then(({ error }) => {
      if (error) return revert(error)
      // Moved below the write on 5 Sep 2026: this snapshot is the target history, and a revert that leaves
      // one behind records a target the user was shown for a second and never
      // actually had. Both handlers now snapshot only what survived.
      if (profile.id && !anchorUnknownRef.current) snapshotTargetsIfChanged(profile.id, updated, targets, targetWeightAnchorKg)
      return true
    }, revert)
  }

  /** Re-derives targets after a new weigh-in lands (Part 5's capture calls this). */
  const handleWeightLogged = async (profileCorrection?: { kg: number; previousKg: number | null }): Promise<{ correctedStartKg?: number } | undefined> => {
    if (!profile?.id) return
    // One function for the whole chain (nutrition-targets.ts), so the 7-day /
    // 1 kg ruling it carries is run by a gate rather than read off this file.
    // PROFILE'S "Onboarding weight" corrects the setup figure (his "Correct it now", 14 Nov 2026): the same chain,
    // after the wrong figure is rewritten. It had moved nothing: the target followed the anchor, not this field.
    const retarget = profileCorrection
      ? await correctStartingWeight(profile.id, { ...profile, weight_kg: profileCorrection.kg }, profileCorrection.previousKg, exercisePlan)
      : await retargetAfterWeighIn(profile.id, profile, exercisePlan)
    // Unread (8 Nov 2026): the weigh-in is saved; the targets stay as they are until a read can see it.
    if (retarget.unread) return
    // B8b: saved for the person it was logged for; somebody else on screen now keeps their own targets.
    const forId = profile.id
    if (!stillShown(forId)) return
    // A weigh-in that corrected the setup figure the same day: the profile takes the right weight too.
    const correctedStartKg = retarget.correctedStartKg
    if (correctedStartKg != null) {
      setProfile(prev => (prev && prev.id === forId ? { ...prev, weight_kg: correctedStartKg } : prev))
      await updateProfileField(profile.id, { weight_kg: correctedStartKg }).catch(err => console.error('The corrected setup weight did not save on the profile', err))
      if (!stillShown(forId)) return
    }
    anchorUnknownRef.current = false
    const targets = retarget.targets
    setLatestWeightKg(retarget.latestWeightKg)
    setTargetWeightAnchorKg(retarget.anchorKg)
    setMacros(targets)
    retarget.recorded.then(result => {
      const moved = result.previous && targets ? targetsMoved(result.previous, targets, 'weigh_in') : null
      if (result.changedFromPrior && moved && stillShown(forId)) {
        setAdaptationMessages(prev => [...prev, { text: moved }])
      }
    })

    // The training half of the same event. Food targets follow a weigh-in on
    // their own (above); prescribed loads never did — generateMesocycle runs
    // once, at onboarding, so someone who declined their weight stays on a
    // deliberately-light plan forever. Ashley's ruling was to ask rather than
    // rebuild silently, so this only ever surfaces an offer.
    if (mesocycle.length > 0 && planHasAssumedBodyLoads(mesocycle)) {
      loadPlanEditContext(profile, mesocycle, mesocycleCreatedAt ?? profile.created_at).then(context => checkForWeightBasisOffer({
        profileId: profile.id!,
        profile,
        mesocycle,
        basisWeightKg: retarget.anchorKg,
        exclusions: compiledExerciseExclusions,
        planCreatedAt: mesocycleCreatedAt ?? profile.created_at ?? new Date().toISOString(),
        now: getAppNow(profile.id),
        context,
      }))
        .then(offer => {
          // Never stacks: checkForWeightBasisOffer returns the SAME row while
          // one is outstanding, so a second weigh-in re-surfaces the existing
          // offer rather than adding a second banner.
          if (offer && stillShown(forId)) {
            setAdaptationMessages(prev =>
              prev.some(m => m.weightBasisOfferId === offer.id)
                ? prev
                : [...prev, { text: offer.text, weightBasisOfferId: offer.id }])
          }
        })
        .catch(console.error)
    }

    // Goal-proximity nudge — same ask-first check as the initial load path.
    const goals = await getActiveGoals(profile.id).catch(() => [])
    if (!stillShown(forId)) return correctedStartKg != null ? { correctedStartKg } : {}
    const weightGoal = goals.find(g => g.metric === 'body_weight_kg')
    if (weightGoal) {
      const info = retarget.anchorKg == null ? null : describeGoalProximity(retarget.anchorKg, weightGoal)
      if (info && !isGoalProximityDismissed(info.goalId)) {
        setAdaptationMessages(prev => prev.some(m => m.goalId === info.goalId) ? prev : [...prev, { text: info.message, goalId: info.goalId }])
      }
    }
    return correctedStartKg != null ? { correctedStartKg } : {}
  }

  /**
   * A profile field saved by a screen (Profile, Exercise, the coach). A changed WEIGHT is the setup figure corrected (his
   * ruling 14 Nov 2026, "Correct it now"): the targets follow it at once. They had not: they follow the weigh-in anchor,
   * which the field never touched, so a correction on Profile was a silent no-op.
   */
  // THE PAUSE, MIRRORED WHERE EVERY READER ASKS (plan-pause.ts), during render so the first strip drawn already knows.
  // HER DUE DATE PAUSES THE PLAN TOO (his ruling 22 Nov 2026, "A"): from the due date, read off the profile, so it holds
  // even before the saved pause below lands (or where the pause's database step has not run).
  const dueDatePause = profile?.id ? dueDatePauseSince(profile, getLocalDateString(getAppNow(profile.id))) : null
  if (profile?.id) { setPlanPausedSince(profile.id, profile.plan_paused_since ?? dueDatePause, !!dueDatePause); setDueDateRest(profile.id, restsFrom(profile)) }
  // ...and saved as a real pause, once, so the phone's workout reminders (the server reads only the saved pause) stop.
  useEffect(() => {
    if (!profile?.id || !dueDatePause || profile.plan_paused_since) return
    const id = profile.id
    savePlanPause(id, dueDatePause)
      .then(outcome => { if (outcome === 'saved') setProfile(prev => prev && prev.id === id ? { ...prev, plan_paused_since: dueDatePause } : prev) })
      .catch(err => console.error('Saving the due-date pause failed:', err))
  }, [profile?.id, dueDatePause, profile?.plan_paused_since])

  /**
   * PAUSE OR RESUME THE PLAN (his ruling 14 Nov 2026, "Add a pause"). Null when done, else the sentence to show. One
   * function for Profile, today's card and the coach, so every route pauses the same way.
   */
  const handlePlanPause = async (pause: boolean): Promise<string | null> => {
    if (!profile?.id) return "That can't be changed until your profile has loaded."
    const id = profile.id
    // RESUMING AFTER HER DUE DATE ENDS THE PREGNANCY SETTINGS (his ruling 22 Nov 2026, "A"): she starts again after her
    // postnatal check, so "Pregnant" and the due date come off (or the due date would pause it again at once), and the
    // postnatal RESTART is offered (the lead's ruling P), never the pregnancy-era plan back.
    const endsPregnancy = !pause && !!dueDatePause
    const pregnancyOff: Partial<UserProfile> = { health_conditions: (profile.health_conditions ?? []).filter(c => c !== 'pregnancy'), due_date: null }
    // In order: the pause first, then the pregnancy settings, put back if the second fails (plan-pause.ts runPlanPause).
    const result = await runPlanPause({
      pause, endsPregnancy, planLoaded: mesocycle.length > 0, previousSince: profile.plan_paused_since ?? null,
      today: getLocalDateString(getAppNow(id)),
      savePause: next => savePlanPause(id, next, getLocalDateString(getAppNow(id))),
      takePregnancyOff: () => updateProfileField(id, pregnancyOff),
    })
    if (result.said) return result.said
    patchProfileFor(id, { ...(result.patch?.pregnancyOff ? pregnancyOff : {}), ...('plan_paused_since' in (result.patch ?? {}) ? { plan_paused_since: result.patch!.plan_paused_since } : {}) })
    if (result.restart) setPlanInvalidation({ field: 'health_conditions', title: PAUSE_WORDS.restartTitle, detail: PAUSE_WORDS.restartDetail, restart: true })
    return null
  }
  if (profile?.id) setPlanPauseHandler(profile.id, handlePlanPause)

  /**
   * A DUE DATE IS CHECKED BEFORE THE APP TAKES IT (the lead's #13, 12 Dec 2026): Profile's save goes through the chat's
   * own reader (due-date-ask.ts dueDateSaid), so the range is the chat's: after today, within 42 weeks. The sentence to
   * say when it is refused, else null. Clearing it (null) is always allowed. Loaded on demand (the reader stays out of
   * the first download).
   */
  const dueDateRefusal = async (due: string | null | undefined, id: string): Promise<string | null> => {
    if (due == null) return null
    const { dueDateSaid } = await import('@/lib/due-date-ask')
    return dueDateSaid(`due ${due}`, getLocalDateString(getAppNow(id))) === due ? null : DUE_DATE_REBUILD_WORDS.refused
  }
  /** A refused due date is written back to what it was (Profile's own write was sent first), and said. */
  const refuseDueDate = (id: string, previousDue: string | null, refusal: string) => {
    setProfile(prev => (prev && prev.id === id ? { ...prev, due_date: previousDue } : prev))
    updateProfileField(id, { due_date: previousDue }).catch(err => console.error('Putting the due date back after a refused one failed:', err))
    if (stillShown(id)) setWriteError(refusal)
  }

  const handleProfilePatched = (patch: Partial<UserProfile>) => {
    const previousKg = profile?.weight_kg ?? null
    // #13: a new due date is mirrored only once the reader takes it; the rest of the patch goes on at once.
    if (profile?.id && 'due_date' in patch && patch.due_date != null) {
      const { due_date: due, ...rest } = patch
      const id = profile.id
      const previousDue = profile.due_date ?? null
      patch = rest
      void dueDateRefusal(due, id).then(refusal => {
        if (refusal) refuseDueDate(id, previousDue, refusal)
        else setProfile(prev => (prev && prev.id === id ? { ...prev, due_date: due } : prev))
      })
    }
    // His walks ended on another phone while this one was behind: its plan is taken with the answer.
    if (profile?.id && 'gp_walks_since' in patch && onEasyWalks(profile) && !onEasyWalks(withHealthAnswers(profile, patch))) { void takePlanBuiltElsewhere(profile.id, patch); return }
    setProfile(prev => prev ? ('health_symptoms' in patch || 'current_training' in patch ? withHealthAnswers(prev, patch) : { ...prev, ...patch }) : prev)
    if (patch.weight_kg != null && patch.weight_kg !== previousKg) void handleWeightLogged({ kg: patch.weight_kg, previousKg })
  }

  // THE HANDLERS A SCREEN HOLDS ARE FOR THE PERSON ON SCREEN WHEN IT GOT THEM (B8, 14 Dec 2026): a save still running
  // when a sign-in switch puts somebody else on screen calls its own render's handler, bound to the old id, and is
  // refused (forShownProfile). Kept stable per person so a tab's callbacks do not churn on every render.
  const profilePatchedNow = useRef(handleProfilePatched)
  profilePatchedNow.current = handleProfilePatched
  const shownId = storedProfile?.id ?? null
  const mesocycleUpdatedForShown = useMemo(() => forShownProfile(shownId, () => shownProfileId.current, (weeks: MesocycleWeek[]) => setMesocycle(planInHand(shownId, weeks))), [shownId])
  const profilePatchedForShown = useMemo(() => forShownProfile(shownId, () => shownProfileId.current, (patch: Partial<UserProfile>) => profilePatchedNow.current(patch)), [shownId])
  // B8b: the same for a rebuild offer and a ceiling re-price a screen raises after its save lands.
  const planInvalidatedNow = useRef(handlePlanInvalidated)
  planInvalidatedNow.current = handlePlanInvalidated
  const ceilingsCorrectedNow = useRef(handleCeilingsCorrected)
  ceilingsCorrectedNow.current = handleCeilingsCorrected
  const planInvalidatedForShown = useMemo(() => forShownProfile(shownId, () => shownProfileId.current, (inv: PlanInvalidation) => planInvalidatedNow.current(inv)), [shownId])
  const ceilingsCorrectedForShown = useMemo(() => forShownProfile(shownId, () => shownProfileId.current, (patch: Partial<UserProfile>) => { void ceilingsCorrectedNow.current(patch) }), [shownId])

  if (recoveryOpen) {
    // "Not now" leaves the link behind and starts as usual, at the app's own address.
    return <SetNewPasswordScreen onCancel={() => { setRecoveryOpen(false); reloadApp() }} />
  }

  if (isRestoring) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Loader2 className="size-5 animate-spin" />
          <span>Loading your plan...</span>
        </div>
      </div>
    )
  }

  // Signing in failed. This has to be its own screen rather than a banner:
  // with row-level security on, a client without a session reads zero rows,
  // so the alternative is a fully-populated-looking app that is empty
  // everywhere and never says why. Nothing has been lost — the data is in the
  // database, this browser just could not prove who it is.
  if (startError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-4 text-center">
          <p className="text-sm text-muted-foreground break-words" data-testid="start-error">{startError}</p>
          <Button className="w-full" onClick={() => { setStartError(null); setIsRestoring(true); void restoreSession() }}>
            Try again
          </Button>
        </div>
      </div>
    )
  }

  if (authError) {
    const signInFailure = describeSignInFailure(authError)
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <div className="max-w-md w-full space-y-4 text-center">
          <h2 className="text-lg font-semibold">I couldn't sign you in</h2>
          {/* The message depends on WHAT failed. Blaming the connection for a
              server setting sends someone to check their wifi over something
              only a dashboard toggle can fix — and offers a Try again button
              that cannot work however many times it is pressed. */}
          <p className="text-sm text-muted-foreground break-words">{signInFailure.message}</p>
          <p className="text-xs text-muted-foreground break-words">{authError}</p>
          {signInFailure.retryable && (
            <Button className="w-full" onClick={() => { setAuthError(null); setIsRestoring(true); void restoreSession() }}>
              Try again
            </Button>
          )}
        </div>
      </div>
    )
  }

  // Dev-test route: accessible even before profile is loaded
  if (hash === '#/dev-test') {
    const canAccess = !profile || isDevAccount(profile)
    if (canAccess) {
      return (
        <Suspense fallback={<ScreenLoading />}>
          <DevTestPage
            profile={profile}
            exercisePlan={exercisePlan}
            mealPlan={mealPlan}
            onBack={() => { window.location.hash = '' }}
          />
        </Suspense>
      )
    }
  }

  // NOT `|| !macros` — that was the refusal trap's other half. macros is
  // null (not undefined-while-loading; isRestoring already returned above)
  // whenever computeTargets found a missing body metric, which is a
  // deliberate, valid state for an otherwise-complete profile. Gating whole-
  // app entry on it meant declining a weight bounced a fully onboarded user
  // straight back into onboarding, forever — the exact trap the absence
  // work exists to remove. Every consumer below already accepts
  // MacroTargets | null (macros has always been typed that way), so no
  // downstream change was needed once this line stopped requiring it.
  if (!profile) {
    if (isGenerating) {
      return (
        <div className="ob-canvas relative isolate min-h-[100dvh] flex flex-col px-6 pt-[calc(env(safe-area-inset-top,0px)+3rem)]" data-building-plan>
          <div className="relative min-h-[11rem] flex-1"><BodyPair building /></div>
          <div className="relative flex flex-col gap-3 pb-[calc(env(safe-area-inset-bottom,0px)+8rem)]" role="status">
            <Loader2 className="size-7 animate-spin text-primary-text" />
            <p className="text-[1.75rem] font-bold leading-[1.12] tracking-[-.03em]">{generatingStatus || 'Building your plan...'}</p>
            <p className="text-sm text-muted-foreground">This may take a moment while we optimize your portions</p>
          </div>
        </div>
      )
    }

    // If setup failed we land here with no profile. Showing the reason and a
    // way to retry is the difference between a recoverable hiccup and a dead
    // end the user cannot get past.
    if (setupError) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center p-4">
          <div className="max-w-md w-full space-y-4 text-center">
            <h2 className="text-lg font-semibold">I couldn't finish setting up your plan</h2>
            <p className="text-sm text-muted-foreground break-words">{setupError}</p>
            <Button className="w-full" onClick={() => setSetupError(null)}>
              Try again
            </Button>
          </div>
        </div>
      )
    }
    // One way in: the conversation. The step-by-step questionnaire and the
    // chooser that offered it were removed — see ConversationalOnboarding's
    // header note for what that means when the coach is unreachable.
    // The email prompt lets somebody attach an account; without this there was
    // nowhere to USE it. Clear the browser and the app signed you in
    // anonymously as somebody new, with the email stored and unreachable —
    // promising a recovery it could not perform.
    if (signInOpen) {
      return (
        <SignInScreen
          onCancel={() => setSignInOpen(false)}
          cancelLabel={signInFromWelcome ? 'Back' : undefined}
          onSignedIn={() => { setSignInOpen(false); setIsRestoring(true); void restoreSession() }}
        />
      )
    }
    if (welcomeOpen) {
      return (
        <WelcomeScreen
          onStart={() => setWelcomeOpen(false)}
          onSignIn={() => { setSignInFromWelcome(true); setSignInOpen(true) }}
        />
      )
    }
    // Ashley's ruling was that nobody is walled behind a login, so sign-in is
    // OFFERED beside onboarding rather than placed in front of it. It used to
    // be rendered right here, as a second fixed layer at the bottom of the
    // screen, specifically to avoid touching ConversationalOnboarding and the
    // gates that pin it — and on a real phone it landed squarely on top of
    // the name box, so the first control of the first screen could not be
    // tapped at all. Onboarding now takes it as a prop and lays it out inside
    // its own composer, where the browser guarantees they cannot overlap.
    // Keeping a component untouched is not worth covering its only input.
    return (
      <Suspense fallback={<ScreenLoading />}>
        <ConversationalOnboarding
          onComplete={handleOnboardingComplete}
          onSignIn={() => { setSignInFromWelcome(false); setSignInOpen(true) }}
        />
      </Suspense>
    )
  }

  const totalWeeks = mesocycle.length > 0 ? mesocycle.length : 4
  const handleTabChange = (tab: string) => {
    if (!isTab(tab)) return
    // The tab he is already on goes back to its top.
    if (route.kind === 'tab' && route.tab === tab) scrollTabToTop()
    else window.location.hash = tabHash(tab)
  }

  return (
    <ActiveSessionProvider
      profileId={profile.id}
      planCreatedAt={mesocycleCreatedAt ?? profile.created_at}
      totalWeeks={totalWeeks}
      devOverrideWeek={devOverrideWeek}
      devOverrideDay={devOverrideDay}
      refreshToken={logsVersion}
      gpHeld={waitsForGp(profile)}
    >
    <TimersProvider profileId={profile.id} gpHeld={waitsForGp(profile)}>
    {/* Lets the chat composer sit above the rest-timer dock instead of
        underneath it — the dock measures itself into here. */}
    <BottomDockHeightProvider>
    <div className="min-h-screen bg-background" data-app-shell>
      {/* The plan exists in memory but not in the database. Says so once, in
          plain terms, and stays dismissible — the user can carry on, but
          they are never left believing it was saved. */}
      {/* NOT WHILE THE TOUR IS ON SCREEN. Both are armed by finishing
          onboarding — the prompt when the app found no account to restore at
          launch, the tour when the plan was committed — and both are
          full-screen overlays at z-50, so the email form landed squarely on
          top of the tour's first stop (Ashley, 8 Sep 2026).
          THE TOUR WINS, and the prompt waits: the tour is the one-time
          arrival and cannot be deferred, while this prompt is explicitly
          deferrable by design — "Not now" snoozes it for a week, so a few
          minutes is nothing to it. It appears the moment the tour finishes or
          is skipped, with no reload needed. */}
      {askForEmail && !tourRunning && <EmailPrompt onClose={() => setAskForEmail(false)} />}

      {unsavedProfileWarning && (
        <div
          role="alert"
          className="fixed inset-x-0 z-50 px-3"
          style={{ top: 'calc(0.625rem + env(safe-area-inset-top))' }}
        >
          <div className="mx-auto max-w-md rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 backdrop-blur">
            <p className="text-xs text-foreground break-words">{unsavedProfileWarning}</p>
            <button
              className="mt-1 text-[0.6875rem] font-medium underline text-muted-foreground min-h-[32px]"
              onClick={() => setUnsavedProfileWarning(null)}
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
      {/* The old full-width header duplicated what the bottom tab bar
          already communicates (which screen you're on). These two floating
          icons replace it — no shared bar, no vertical strip, each reachable
          in one tap. Positioned above <main> so they never depend on which
          tab is mounted. */}
      <div
        data-tour="settings"
        // Hidden while the chat is open: the chat is a full page with its own
        // header, and that header carries this same menu (design 2a), so the
        // gear would otherwise show twice.
        // Hidden on the grocery screen for the same reason (design 3a): its
        // top bar carries the menu too.
        // ABSOLUTE, NOT FIXED (30 Oct 2026, "less is more"): it sits at the top of the page and scrolls
        // away with it. Fixed, it floated over whatever scrolled under it (a weight, a set's numbers).
        className={`absolute right-3 z-40 ${activeTab === 'chat' || groceryFullScreen ? 'hidden' : ''}`}
        style={{ top: 'calc(0.625rem + env(safe-area-inset-top))' }}
      >
        {/* NEW PLAN LEFT THIS MENU on 6 Sep 2026 — it is Profile's
            destructive footer now (design_handoff_app_polish). It was a
            dropdown row of the same weight as "Profile", for the one action
            here that abandons a profile. Replay the tour stays: the tour's
            own welcome step promises it is in the settings menu. */}
        <div className="flex items-center gap-1">
          {/* THE CORNER HEART (his question, 25 Nov 2026): "♥ 148" beside the gear while a paired strap is sending,
              nothing otherwise, so it doubles as "the strap is connected". A tap opens the strap's row on Profile. */}
          <LiveHeart
            className="min-h-[44px] px-2 text-[0.8125rem] text-muted-foreground"
            label="Heart rate strap"
            onOpen={() => { setProfileInfoSection('health'); setProfileInfoOpen(true) }}
          />
          <ProfileMenu
            onOpenProfile={() => { setProfileInfoSection(undefined); setProfileInfoOpen(true) }}
            onReplayTour={replayAppTour}
            tourOpen={tourStage === TOUR_OPENS.settingsMenu}
          />
        </div>
      </div>
      <div
        className="fixed left-3 right-14 z-40 flex justify-start"
        style={{ top: 'calc(0.625rem + env(safe-area-inset-top))' }}
      >
        {/* The chat and the shopping list fill this corner with their own bars, so there the badge sits in theirs. */}
        {activeTab !== 'chat' && !groceryFullScreen && <OfflineStatusIndicator />}
      </div>

      <DockPaddedMain className="max-w-6xl mx-auto px-4 space-y-6">
        {/* In the page's flow, above the tabs (his ask 23 Nov 2026): pinned over the top it covered the greeting. */}
        {accountNotice && (
          <div role="status" className="rounded-lg border bg-background p-3 flex items-start gap-3" data-testid="account-notice">
            <p className="text-sm flex-1">{accountNotice}</p>
            <Button size="sm" variant="outline" className="min-h-[44px]" onClick={() => setAccountNotice(null)}>OK</Button>
          </div>
        )}
        {/* SETS FROM HIS WATCH FROM AN EARLIER DAY, saved to that day and said (23 Dec 2026), at the top of whichever page he is on. */}
        {isPhoneApp() && profile?.id && (
          <Suspense fallback={null}>
            <WatchLate ready={planReady} bar={activeTab === 'chat' ? 'chat-header' : groceryFullScreen ? 'grocery-topbar' : null} profileId={profile.id} profile={poolProfile ?? profile} mesocycle={mesocycle} planCreatedAt={mesocycleCreatedAt ?? profile.created_at} onSaved={() => { setLogsVersion(v => v + 1); bumpCoachData() }} />
          </Suspense>
        )}
        {/* M29, 9 Oct 2026. This sat in the page's flow ABOVE the tabs, so a
            failed swap mid-session printed its sentence a screen and a half
            above the tap and the person saw nothing happen; it then followed
            them from tab to tab until dismissed. It is now pinned to the top of
            the VIEWPORT, under the offline pill, so it is on screen wherever
            the page is scrolled, and it is cleared when the tab changes (the
            effect beside `writeError`). Still one slot, still not a queue. */}
        {writeError && (
          // Opaque underneath: the warning tint is translucent, and a
          // message floating over a set grid has to be readable against it.
          <div
            role="alert"
            data-testid="write-error"
            className="fixed left-3 right-3 z-40 rounded-2xl bg-background shadow-lg"
            style={{ top: 'calc(3.25rem + env(safe-area-inset-top))' }}
          >
          <InsightBanner tone="warning" className="items-start justify-between">
            <span>{writeError}</span>
            <button
              type="button"
              onClick={() => setWriteError(null)}
              className="shrink-0 text-xs font-semibold underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </InsightBanner>
          </div>
        )}
        {/* HER DUE DATE REBUILT THE PLAN (his ruling 11 Dec 2026): one line, over every screen (Profile's sheet too, where
            the change is usually made), with Undo, or Try again when it failed. */}
        {dueDateNotice && (
          <div role="status" data-testid="due-date-rebuild" data-state={dueDateNotice.kind}
            className="fixed left-3 right-3 z-[70] rounded-2xl bg-background shadow-lg"
            // pointer-events: an open sheet (Profile, where the date is usually changed) turns taps off outside itself;
            // the line's Undo and Try again must still take them.
            style={{ top: 'calc(3.25rem + env(safe-area-inset-top))', pointerEvents: 'auto' }}>
            <InsightBanner tone={dueDateNotice.kind === 'failed' ? 'warning' : 'ai'} className="items-start justify-between gap-2">
              <span className="text-sm">
                {dueDateNotice.kind === 'working' ? 'Updating your plan to your weeks…'
                  : dueDateNotice.kind === 'done' ? DUE_DATE_REBUILD_WORDS.done
                  : dueDateNotice.kind === 'failed' ? (dueDateNotice.text ? `${DUE_DATE_REBUILD_WORDS.failed} ${dueDateNotice.text}` : DUE_DATE_REBUILD_WORDS.failed)
                  : dueDateNotice.kind === 'undone' ? DUE_DATE_REBUILD_WORDS.undone
                  : dueDateNotice.text ?? DUE_DATE_REBUILD_WORDS.undoLate}
              </span>
              <span className="flex shrink-0 gap-1">
                {dueDateNotice.kind === 'done' && <Button size="sm" variant="outline" className="min-h-11" data-testid="due-date-undo" onClick={() => void undoDueDateRebuild()}>{DUE_DATE_REBUILD_WORDS.undo}</Button>}
                {dueDateNotice.kind === 'failed' && <Button size="sm" variant="outline" className="min-h-11" data-testid="due-date-retry" onClick={() => { const inv = dueDateNotice.inv; void runAutomaticRebuild(inv) }}>{DUE_DATE_REBUILD_WORDS.retry}</Button>}
                {dueDateNotice.kind !== 'working' && <Button size="sm" variant="ghost" className="min-h-11" data-testid="due-date-dismiss" onClick={() => setDueDateNotice(null)}>OK</Button>}
              </span>
            </InsightBanner>
          </div>
        )}
        {/* THE STARTER TIER (his 13 Nov 2026 strategy, slice 4b): one switch every nutrition number reads. */}
        <ShowNumbersContext.Provider value={profile?.show_numbers !== false}>
        <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-6">
          <TabsContent value="dashboard">
            <Dashboard
              trainerNudge={homeNudge}
              stepsVersion={stepsVersion}
              onStepsLogged={bumpCoachData}
              profile={profile}
              macros={macros}
              exercisePlan={exercisePlan}
              mesocycle={shownPlan}
              planCreatedAt={mesocycleCreatedAt ?? profile.created_at}
              cardProfile={poolProfile ?? profile}
              adaptationsKnown={adaptationsKnown}
              onWeightLogged={() => handleWeightLogged().then(() => undefined)}
              logsVersion={logsVersion}
              todaysMeals={chosenMeals}
              mealPools={mealPools}
            />
          </TabsContent>

          <TabsContent value="nutrition" className="space-y-6">
            {groceryFullScreen ? (
              <Suspense fallback={<ScreenLoading />}>
              <GroceryScreen
                profileId={profile.id}
                labelLines={allergyLabelLines(allergiesOf(profile), mealRestrictionsOf(profile))}
                mealPools={mealPools}
                targets={macros}
                targetsFor={macrosByDate}
                softLikedFoods={compiledSoftFoodPreferences}
                todaysPicks={chosenMeals}
                pinsByDate={mealDays.pinsByDate}
                onClose={() => { window.location.hash = tabHash('nutrition') }}
                mealShape={mealShape}
                headerAction={<ProfileMenu onOpenProfile={() => { setProfileInfoSection(undefined); setProfileInfoOpen(true) }} onReplayTour={replayAppTour} />}
                headerStatus={<OfflineStatusIndicator />}
              />
              </Suspense>
            ) : (
            <Suspense fallback={<ScreenLoading />}>
            <NutritionDisplay
              profile={profile}
              macros={macros}
              macrosFor={macrosByDate}
              latestWeightKg={latestWeightKg}
              targetWeightKg={targetWeightAnchorKg ?? profile?.weight_kg ?? null}
              onMacroSplitChange={handleMacroSplitChange}
              onProfileChanged={profilePatchedForShown}
              profileId={profile.id}
              date={getSessionDateContext(profile.id).date}
              planCreatedAt={mesocycleCreatedAt ?? profile.created_at}
              pools={mealPools}
              chosen={chosenMeals}
              mealTotals={mealTotals}
              isGeneratingMeals={isGeneratingMeals || initialMealBuild}
              mealRegenerateError={mealRegenerateError}
              onDismissRegenerateError={() => setMealRegenerateError(null)}
              avoidFoods={effectiveDislikedFoods}
              unrecognisedDietaryRestrictions={unrecognisedDietaryRestrictions}
              onFixDietaryRestrictions={() => { setProfileInfoSection('dietary'); setProfileInfoOpen(true) }}
              // "Add a meal you already eat", on a meal's swap list: Profile opens at My meals.
              onOpenMyMeals={() => { setProfileInfoSection('myMeals'); setProfileInfoOpen(true) }}
              onSwapMealSlot={handleSwapMealSlot}
              onUndoMealSwap={mealActions.undoSwap}
              onMealPickApplied={handleMealPickApplied}
              onRegenerateMealSlot={handleRegenerateMealSlot}
              onMakeOneNewMeal={mealActions.makeOneNew}
              onFindMoreOptions={handleFindMoreMealOptions}
              onRegenerateAllMeals={handleRegenerateAllMeals}
              mealsRegeneratingAll={mealActions.regeneratingAll}
              fatLossTrend={fatLossOffer}
              fatLoss={fatLossController}
              onFatLossDecline={handleFatLossDecline}
              mealRefit={mealRefitOffer}
              mealRefitBusy={mealRefitBusy}
              mealRefitError={mealRefitError}
              onMealRefitConfirm={handleMealRefitConfirm}
              onMealRefitDecline={handleMealRefitDecline}
              mealTopUp={mealTopUpOffer}
              mealTopUpBusy={mealTopUpBusy}
              mealTopUpNote={mealTopUpNote}
              onMealTopUp={handleMealTopUp}
              mealTopUpStart={mealTopUpStart}
              onMealTopUpDecline={() => { if (profile?.id && mealTopUpOfferNow) dismissTopUp(profile.id, mealTopUpOfferNow.kind, macros ?? undefined); setMealTopUpDismissTick(t => t + 1) }}
              onDismissMealTopUpNote={() => setMealTopUpNote(null)}
              mealStrip={mealDays.strip}
              upcomingDay={mealDays.openDay}
              mealWeek={mealDays.week}
              dayMove={mealDays.dayMove}
              eatingOut={mealDays.eatingOut}
              freestyle={mealDays.freestyle}
              heldAround={mealDays.today?.day.heldAround}
              onKeepHeldSizes={mealDays.keepHeldSizes}
            />
            </Suspense>
            )}
          </TabsContent>

          <TabsContent value="exercise" {...(exerciseLive ? { forceMount: true as const, className: 'data-[state=inactive]:hidden' } : {})}>
            <ExerciseTab
              plan={exercisePlan}
              mesocycle={mesocycle}
              shownPlan={shownPlan}
              exclusions={effectiveExclusions}
              softExercisePreferences={compiledSoftExercisePreferences}
              profile={poolProfile ?? profile ?? undefined}
              storedProfile={profile ?? undefined}
              gpWalksAhead={gpWalksAhead}
              activeAdaptations={activeAdaptations}
              adaptationsKnown={adaptationsKnown}
              endingAdaptationId={endingAdaptationId}
              onEndAdaptation={handleEndAdaptation}
              onAdaptationsChanged={handleAdaptationsChanged}
              profileId={profile?.id}
              planCreatedAt={mesocycleCreatedAt ?? profile?.created_at}
              devOverrideWeek={devOverrideWeek}
              devOverrideDay={devOverrideDay}
              devBypassLocks={devBypassLocks}
              onSwapExercise={handleSwapExercise}
              onBanExercise={handleBanExercise}
              onMesocycleUpdated={mesocycleUpdatedForShown}
              onProfileChanged={profilePatchedForShown}
              onDevOverrideWeekChange={setDevOverrideWeek}
              onDevOverrideDayChange={setDevOverrideDay}
              onDevBypassLocksChange={setDevBypassLocks}
              onLogsSeeded={() => setLogsVersion(v => v + 1)}
              logsVersion={logsVersion}
              onLogsUpdated={() => { setLogsVersion(v => v + 1); bumpCoachData() }}
              onCalibrationSessionFinished={handleCalibrationSessionFinished}
              onRestartPlan={handleRestartPlan}
              onPlanPause={handlePlanPause}
              onFirstSessionLifts={handleFirstSessionLifts}
              kitController={kitController}
              planUpdate={planUpdate}
              reforecastLine={reforecast ? { text: reforecast.line, undoUntil: reforecast.undoUntil, said: reforecast.said } : null}
              onReforecastUndo={handleReforecastUndo}
              smartBlocks={smartBlocks}
              readiness={readiness}
            />
          </TabsContent>

          <TabsContent value="tools">
            <ToolsTab profileId={profile.id} cardProfile={poolProfile ?? profile} adaptationsKnown={adaptationsKnown} equipmentAccess={profile.equipment_access} exercisePlan={exercisePlan} mesocycle={shownPlan} liveWeek={getActiveMesocycleWeek(mesocycleCreatedAt ?? profile.created_at, getAppNow(profile.id), mesocycle.length || 4)} planCreatedAt={mesocycleCreatedAt ?? profile.created_at} logsVersion={logsVersion} onLogsUpdated={() => setLogsVersion(v => v + 1)} />
          </TabsContent>

          <TabsContent value="chat" forceMount className="data-[state=inactive]:hidden">
            {/* The fallback is the app's one loading state, and on an inactive
                tab it is hidden anyway — so the only person who ever sees it is
                someone who opens the chat in the first instant after launch. */}
            <Suspense fallback={<ScreenLoading />}>
            <ChatAssistant
              profile={profile}
              poolProfile={poolProfile ?? profile}
              activeAdaptations={activeAdaptations}
              adaptationsKnown={adaptationsKnown}
              onAdaptationsChanged={handleAdaptationsChanged}
              onEndAdaptation={handleEndAdaptation}
              onPlanInvalidated={planInvalidatedForShown}
              onProfileAnswerUndone={handleProfileAnswerUndone}
              kitController={kitController}
              planUpdate={planUpdate}
              smartBlocks={smartBlocks}
              readiness={readiness}
              macros={macros}
              exercisePlan={exercisePlan}
              mesocycle={mesocycle}
              shownPlan={shownPlan}
              planCreatedAt={mesocycleCreatedAt ?? profile?.created_at}
              mealPlan={mealPlan}
              mealsElsewhere={mealsElsewhereController}
              freestyle={mealDays.freestyle}
              onMacroSplitChange={handleMacroSplitChange}
              chosenMeals={chosenMeals}
              exerciseExclusions={effectiveExclusions}
              latestWeightKg={latestWeightKg}
              targetWeightKg={targetWeightAnchorKg ?? profile?.weight_kg ?? null}
              onPlanUpdate={handlePlanUpdate}
              onLogsUpdated={() => { setLogsVersion(v => v + 1); bumpCoachData() }}
              onWeightLogged={handleWeightLogged}
              onMesocycleUpdated={mesocycleUpdatedForShown}
              onProfileChanged={profilePatchedForShown}
              onGoalMealsNeedRebuild={handleRegenerateAllMeals}
              mealRefit={mealRefitOffer}
              onMealRefitConfirm={handleMealRefitConfirm}
              fatLossTrend={fatLossOffer}
              fatLoss={fatLossController}
              onMealSwapApplied={handleMealPickApplied}
              upcomingMeals={mealDays.upcoming}
              onUpcomingMealPickApplied={mealDays.applyPick}
              onMealOptionsChanged={async () => { if (profile?.id) await rereadMealPools(profile.id) }}
              onAddMealDayToGrocery={mealDays.addToGrocery}
              onRemoveMealDayFromGrocery={mealDays.removeFromGrocery}
              onFindMoreMealOptions={handleFindMoreMealOptions}
              onMealDayMovePlan={mealDays.dayMove.plan}
              onMealDayMoveConfirm={mealDays.dayMove.confirm}
              onMealDayMoveUndo={mealDays.dayMove.undo}
              onMealRebalance={mealDays.dayMove.rebalance}
              onEatingOut={mealDays.eatingOut}
              onMealKnockOn={mealDays.dayMove.knockOn}
              onMealKnockOnMove={mealDays.dayMove.knockOnMove}
              mealTopUp={mealTopUpPlan ? { ...mealTopUpPlan, building: initialMealBuild } : null}
              emptyMeals={!initialMealBuild && profile && macros ? emptyMealsOf(Object.keys(computeSlotBudgets(macros, profile.meals_per_day, profile.include_snacks, skipsBreakfast(profile))) as MealSlotName[], mealPools) : []}
              onMealTopUpStart={previewMealTopUpStart}
              onMealTopUpConfirm={handleMealTopUpFromChat}
              onRestartPlan={handleRestartPlan}
              onPlanPause={handlePlanPause}
              memoryFacts={memoryFacts}
              memoryGoals={memoryGoals}
              memoryContextFacts={memoryContextFacts}
              onMemoryChanged={() => { if (profile?.id) return reloadMemory(profile.id) }}
              onOpenProfile={section => { setProfileInfoSection(section); setProfileInfoOpen(true) }}
              groceryItems={groceryItems}
              onGroceryChanged={() => { if (profile?.id) return reloadGrocery(profile.id) }}
              onOpenGrocery={() => { window.location.hash = groceryHash() }}
              onOpenDashboard={() => { window.location.hash = tabHash('dashboard') }}
              onStepsChanged={() => { setStepsVersion(v => v + 1); bumpCoachData() }}
              // WIRED, not merely declared. This prop existed, was awaited in
              // two places, and was passed by nobody — so it did nothing at
              // all. Water is local-first, so the tabs that unmount re-read it
              // correctly on their next mount; what was actually stale is the
              // figure the COACH quotes, which comes from a dashboard read
              // that had no reason to run again.
              onWaterChanged={bumpCoachData}
              dataVersion={coachDataVersion}
              onOpenExercise={() => { window.location.hash = tabHash('exercise') }}
              revealSpeed={revealSpeed}
              pendingLoadSuggestions={adaptationMessages.filter(m => m.loadSuggestionId && !onEasyWalks(profile)).map(m => m.text)}
              onAttentionChange={setChatAttention}
              chatVisible={activeTab === 'chat'}
              headerStatus={activeTab === 'chat' ? <OfflineStatusIndicator /> : null}
              headerAction={
                <ProfileMenu
                  onOpenProfile={() => { setProfileInfoSection(undefined); setProfileInfoOpen(true) }}
                  onReplayTour={replayAppTour}
                />
              }
            />
            </Suspense>
          </TabsContent>
        </Tabs>
        </ShowNumbersContext.Provider>
      </DockPaddedMain>
      <BottomDock />
      <BottomTabBar activeTab={activeTab} onTabChange={handleTabChange} chatAttention={chatAttention && activeTab !== 'chat'} flatChatDisc={groceryFullScreen || activeTab === 'chat'} />
      {/* Sibling of <main>, like BottomDock, so it overlays every tab AND the
          tab bar — the tour's nav stops spotlight the real tab buttons, which
          it could not reach from inside a tab's own subtree. */}
      <Suspense fallback={null}><AppTour
        profileId={profile.id}
        armed={tourArmed}
        // Pending means a build is running AND there is nothing to show yet.
        // Not "the first build": a regenerate from an empty state leaves the
        // stop pointing at the same nothing, and the trainee cannot tell which
        // kind of build started it.
        mealsPending={(isGeneratingMeals || initialMealBuild) && Object.keys(mealPools).length === 0}
        onRunningChange={setTourRunning}
      /></Suspense>
      {/* THE TESTER'S REPORT SHEET (tester toolkit, 25 Nov 2026): one for the whole app, opened from anywhere. */}
      {testerOn && <Suspense fallback={null}><TesterReportHost profileId={profile?.id} /></Suspense>}
      <Suspense fallback={null}>
      <ProfileScreen
        planUpdate={planUpdate}
        gpWalksAhead={gpWalksAhead}
        exercisePlan={exercisePlan}
        planBan={{
          mesocycle,
          loadGuard: name => loadPlanEditContext(profile, mesocycle, mesocycleCreatedAt ?? profile.created_at).then(c => c.banGuard(name)),
          ban: handleBanExercise,
        }}
        // Open for the app tour's Profile stop too (22 Nov 2026, tour-stage.ts), and shut again when it moves on.
        open={profileInfoOpen || tourStage === TOUR_OPENS.profile || tourStage === TOUR_OPENS.reminders || tourStage === TOUR_OPENS.phoneWatch}
        onOpenChange={setProfileInfoOpen}
        profile={profile}
        latestWeightKg={latestWeightKg}
        onProfileChanged={profilePatchedForShown}
        onPlanInvalidated={planInvalidatedForShown}
        activeAdaptations={activeAdaptations}
        endingAdaptationId={endingAdaptationId}
        onEndAdaptation={handleEndAdaptation}
        onCeilingsCorrected={ceilingsCorrectedForShown}
        kit={kitController}
        myMeals={myMealsSource}
        onEquipmentChoiceChanged={handleEquipmentChoiceChanged}
        onMemoryChanged={() => { if (profile.id) return reloadMemory(profile.id) }}
        initialSection={profileInfoSection}
        revealSpeed={revealSpeed}
        onRevealSpeedChange={handleRevealSpeedChange}
        // The tab's NAME, as the tab bar says it: 'dashboard' is Home there (1 Nov 2026, whole-app test: "‹ Dashboard").
        backLabel={activeTab === 'chat' ? 'Chat' : activeTab === 'dashboard' ? 'Home' : activeTab[0].toUpperCase() + activeTab.slice(1)}
        calorieTarget={macros?.calories ?? null}
        onPlanPause={handlePlanPause}
        onReplayTour={replayAppTour}
        onNewPlan={() => {
          setActiveAdaptationsForReset([])
          if (profile?.id) getActiveAdaptations(profile.id).then(setActiveAdaptationsForReset).catch(console.error)
          setNewPlanConfirmOpen(true)
        }}
      />
      </Suspense>
      {/* ASK, NEVER SILENTLY (audit §2.1). A rebuild rewrites the weeks
          ahead, so it happens on an explicit yes and nowhere else. Declining
          leaves the plan exactly as it was — the profile change itself has
          already been saved either way, so nothing is lost by saying no. */}
      <Dialog open={planInvalidation !== null} onOpenChange={open => { if (!open && !rebuilding) closeRebuildDialog() }}>
        <DialogContent className="max-w-sm">
          {rebuildDoneShown.current ? (
            <>
              <DialogHeader>
                <DialogTitle>{planInvalidation?.field === 'health_symptoms' ? 'Your plan is built' : 'Your plan is rebuilt'}</DialogTitle>
                <DialogDescription data-testid="rebuild-done">
                  It changes from today. Days you have already trained are left as they were.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button onClick={closeRebuildDialog} data-testid="rebuild-done-close">Close</Button>
              </DialogFooter>
            </>
          ) : (<>
          <DialogHeader>
            <DialogTitle>{planInvalidation?.title}</DialogTitle>
            <DialogDescription>{planInvalidation?.detail}</DialogDescription>
          </DialogHeader>
          {rebuildPreview && rebuildPreview.lines.length > 0 && (
            <ul className="space-y-1.5 text-[0.8125rem] leading-snug text-muted-foreground" data-testid="rebuild-preview">
              {rebuildPreview.lines.map(line => <li key={line}>{line}</li>)}
            </ul>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => void leaveAsItIs()} disabled={rebuilding} data-testid="rebuild-leave">
              Leave it as it is
            </Button>
            <Button onClick={handleConfirmRebuild} disabled={rebuilding}>
              {planInvalidation?.field === 'health_symptoms' ? (rebuilding ? 'Building...' : 'Build my plan') : rebuilding ? 'Rebuilding...' : 'Rebuild my plan'}
            </Button>
          </DialogFooter>
          </>)}
        </DialogContent>
      </Dialog>
      <Dialog open={newPlanConfirmOpen} onOpenChange={open => { if (!newPlanResetting) setNewPlanConfirmOpen(open) }}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Start a new plan?</DialogTitle>
            <DialogDescription>
              This creates a brand-new profile and plan. Your current training plan, logged
              workout history, weigh-ins, PRs, goals, and saved facts will no longer be
              reachable in the app — they aren't deleted, but there's no way back to them
              from here.
            </DialogDescription>
          </DialogHeader>
          {activeAdaptationsForReset.length > 0 && (
            <div className="space-y-1.5 rounded-lg bg-[color:var(--role-warn-bg)] px-3 py-2.5 text-[0.8125rem] text-[color:var(--role-warn-text)]">
              {activeAdaptationsForReset.map(a => (
                <p key={a.id}>
                  You have an active {a.kind === 'injury' ? `${a.injury_code?.replace('_', ' ')} adaptation` : 'equipment adaptation'} running
                  until {shortDateOf(new Date(a.expires_at), { weekday: false })} — starting a new plan won't carry this over.
                </p>
              ))}
            </div>
          )}
          {isPhoneApp() && <Suspense fallback={null}><WatchSetsAtRisk /></Suspense>}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={() => setNewPlanConfirmOpen(false)} disabled={newPlanResetting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void handleReset()} disabled={newPlanResetting}>
              {newPlanResetting ? 'Starting…' : 'Start new plan'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
    </BottomDockHeightProvider>
    </TimersProvider>
    </ActiveSessionProvider>
  )
}

export default App

/**
 * THE PAGE LEAVES ROOM FOR THE FLOATING BARS (QA, 14 Nov 2026: at 375px the "Rest complete" bar covered Home's last row).
 * The dock measures itself (useBottomDockHeight); the page's bottom padding grows by that height, so nothing a floating
 * bar sits over is out of reach. Inside the provider, which App renders, so it reads the height App itself cannot.
 */
function DockPaddedMain({ className, children }: { className: string; children: React.ReactNode }) {
  const { dockHeightPx } = useBottomDockHeight()
  // THE TOP CLEARS THE STATUS BAR AS THE GEAR DOES (device test, 29 Nov 2026, B12 / B8). The gear and the Offline
  // badge sit at 0.625rem BELOW the status bar (env(safe-area-inset-top)); the page started 3rem from the top of the
  // screen, so on the phone app the gear landed on Full Program's "Calendar" and the badge on Home's date line.
  return <main className={className} style={{ paddingTop: 'calc(3rem + env(safe-area-inset-top))', paddingBottom: `calc(7rem + ${dockHeightPx}px)` }} data-dock-pad={dockHeightPx}>{children}</main>
}
