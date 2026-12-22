import type { FreestyleController } from '@/lib/freestyle'
import { mealRestrictionsOf, isPregnant, PREGNANCY_CALORIE_LINE } from '@/lib/health-conditions'
import { pregnancyFishLines } from '@/lib/pregnancy-food'
import { Suspense, useEffect, useRef, useState } from 'react'
import type { HeldAround } from '@/lib/meal-generation'
import { Button } from '@/components/ui/button'
import { ShoppingCart, SlidersHorizontal, ChevronRight, ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { groceryHash, openGroceryForDays, takeWaterRequest } from '@/lib/app-route'
import { MealPlan, SLOT_ORDER, SLOT_LABEL, type UpcomingMealDay } from '@/components/MealPlan'
import { MealDayStrip } from '@/components/nutrition/MealDayStrip'
import { MacroSplitCard } from '@/components/MacroSplitCard'
import { TrainerNudge } from '@/components/TrainerNudge'
import { mealsDrifted, MORE_MEALS, referenceWeightLine, targetFloorLine } from "@/lib/coach-voice"
import { useActiveSession } from '@/hooks/useActiveSession'
import { getTodayLedger, getLedgerSnapshot, subscribeMealStore, loggedEventsBySlot, getEatenByDate } from '@/lib/meal-store'
import { weeklyAverage, finishedDaysThisWeek, weeklyAverageLine, weeklyLoggedLine, type WeeklyAverage } from '@/lib/weekly-average'
import { useShowNumbers, starterDayLine, holdsNutritionFigure, MEALS_DRIFTED_PLAIN } from '@/lib/show-numbers'
import { quickWaterChips, waterAmountIn } from '@/lib/water-units'
import { useWaterUnit } from '@/lib/water-unit-store'
import { getLogsForDate as getWaterLogsForDate, setWaterTargetMl, logWater, deleteLog as deleteWaterLog, subscribeWaterStore, waterTargetInRange, WATER_TARGET_RANGE_LINE, WATER_TARGET_TYPE_LINE, type WaterLogRow } from '@/lib/water-store'
import { lazyWithReload } from '@/lib/chunk-reload'
import { getFoodLogLine, setFoodLogLine, subscribeFoodLogLine } from '@/lib/food-log-line'
import { TODAY_RINGS, TODAY_RING_SIZE, ringShares, leftOrOverLabel, litres, weekRangeLabel, type RingKey } from '@/lib/nutrition-week'
import { NestedRings, RING_COLOR, RING_LABEL } from '@/components/nutrition/NutritionRings'
import { NutritionWeekView, PlannedDayCard, type WeekViewDay } from '@/components/nutrition/NutritionWeek'
import type { MacroTargets, UserProfile } from '@/lib/types'
import type { MealSlotName } from '@/lib/meal-store'
import type { PoolOption } from '@/lib/meal-generation'
import { skipsBreakfast } from '@/lib/meal-generation'
import type { MealDayMoveController } from '@/lib/meal-day-move'
import type { EatingOutController } from '@/lib/eating-out'
import { getMacroDerivation, sportFuelNote, nutritionReferenceWeightKg } from '@/lib/macro-calculator'
import { fatLossLine, fatLossPlainLine, optionLabel, type FatLossReading, type FatLossOption, type FatLossController, type FatLossUndoRecord } from '@/lib/fat-loss-trend'
import { macroShortfallLine } from '@/lib/macro-shortfall'
import { paceClock } from '@/lib/pace'
import { getAppNow } from '@/lib/dev-clock'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { MissingBodyMetricsNotice } from '@/components/MissingBodyMetricsNotice'
import { InsightBanner } from '@/components/ui/insight-banner'
// LOGGING IT YOURSELF (batch 1, 4 Dec 2026): the food sheet and the water sheet load when first opened.
const FoodLogSheet = lazyWithReload(() => import('@/components/nutrition/FoodLogSheet').then(m => ({ default: m.FoodLogSheet })))
const WaterSheet = lazyWithReload(() => import('@/components/nutrition/WaterSheet').then(m => ({ default: m.WaterSheet })))

// ---------------------------------------------------------------------------
// Water-target sparkle
// ---------------------------------------------------------------------------
// THREE STARS AROUND THE WATER CELL'S BAR when the day's water target is crossed. They sat on the water
// ring until the one-page layout (17 Oct 2026) took the rings off this screen; the moment still marks the
// crossing and never the state. The stagger is deliberately long (~1.45s between plays, ~4s total): three
// quick pops read as a loading state, three slow ones as a small celebration that then stops.
const SPARKLES = [
  { x: 10, y: 8, size: 9, delayMs: 0 },
  { x: 26, y: 4, size: 6.5, delayMs: 1450 },
  { x: 38, y: 11, size: 7.5, delayMs: 2900 },
] as const
/** How long after the crossing the nodes are torn out — last delay + one play + a frame of slack. */
const SPARKLE_TEARDOWN_MS = 4100

/** Four-point star as a path, centred on (cx, cy). Concave control points at 38% give the pinched arms a "sparkle" reads as; a plain rotated square does not. */
function starPath(cx: number, cy: number, size: number): string {
  const o = size / 2
  const i = o * 0.38
  return [
    `M ${cx} ${cy - o}`,
    `Q ${cx + i} ${cy - i} ${cx + o} ${cy}`,
    `Q ${cx + i} ${cy + i} ${cx} ${cy + o}`,
    `Q ${cx - i} ${cy + i} ${cx - o} ${cy}`,
    `Q ${cx - i} ${cy - i} ${cx} ${cy - o}`,
    'Z',
  ].join(' ')
}

export interface NutritionDisplayProps {
  profile: UserProfile
  /** Null when a body metric is missing — see MissingBodyMetricsNotice, which this component renders in that case instead of a ring meter reading 0/0. */
  macros: MacroTargets | null
  /** Each date's own target where a maintenance break covers some of the week (nutrition-targets.ts targetsByDate). */
  macrosFor?: (date: string) => MacroTargets | null | undefined
  /** Latest daily_metrics weigh-in — overrides the immutable onboarding weight in every displayed number (living targets, M0). */
  latestWeightKg?: number | null
  /**
   * THE WEIGHT THE TARGETS ARE WORKED OUT FROM (runs 7-10, M58): App's anchored 7-day weight, the same input
   * `macros` was computed from. The "how it's set" row and sheet read it, so the target they print is the one at the
   * top of the screen. The raw latest weigh-in stays a display fact; it never feeds a second target.
   */
  targetWeightKg?: number | null
  /** Macro-accuracy round, Part 2 — fired on any macro-split edit (preset tap or a Custom-mode slider). */
  onMacroSplitChange?: (patch: Partial<UserProfile>) => void
  /**
   * A profile field this screen saved itself (the water target). App's profile follows, so every other reader of it
   * (the coach's water-target card and its Undo) sees the target as saved, never the one from when the app opened.
   */
  onProfileChanged?: (patch: Partial<UserProfile>) => void
  // Turn 12 ("one owner per fact") — meals moved here from the retired
  // Meals tab: Nutrition answers "what am I eating and where do my numbers
  // come from", so the meal list belongs beside its own targets, not on a
  // separate tab. Props below are MealPlan's own, threaded through
  // unchanged from App.tsx (same values it passed to <MealPlan> before).
  profileId: string | undefined
  date: string
  /** When the current plan was made. With the account's own date it decides "is this their first day?", when no pace line is said (pace.ts). */
  planCreatedAt?: string
  pools: Partial<Record<MealSlotName, PoolOption[]>>
  chosen: Partial<Record<MealSlotName, PoolOption>>
  mealTotals: MacroTargets
  isGeneratingMeals: boolean
  /** "Regenerate all" is running: the meal list shows a working state over the whole list (MealPlan). */
  mealsRegeneratingAll?: boolean
  mealRegenerateError?: string | null
  onDismissRegenerateError?: () => void
  /** The compiled avoid-list — the same value generation is given, so the meals shown are judged by the rule that produced them. */
  avoidFoods?: string[]
  /** Makes a verified option the slot's meal and says whether it landed — the one pick path, shared with the coach. */
  onMealPickApplied?: (slot: MealSlotName, chosenName: string) => Promise<boolean>
  /** Surfacing round — a dietary_preferences value the app can't enforce. Distinct from mealRegenerateError: not dismissable, routes to Profile instead of offering a retry. */
  unrecognisedDietaryRestrictions?: string[] | null
  onFixDietaryRestrictions?: () => void
  /** Opens Profile at "My meals", from a meal's swap list. */
  onOpenMyMeals?: () => void
  onSwapMealSlot: (slot: MealSlotName, chooseName: string) => Promise<boolean>
  /** Puts the last swap of a meal back as it was (its earlier pick, or none). */
  onUndoMealSwap?: (slot: MealSlotName) => Promise<boolean>
  onRegenerateMealSlot: (slot: MealSlotName) => Promise<void>
  /** One new dish for today's meal, for the row to swap to (his ruling 10 Nov 2026, "Only that meal"). Absent: the row regenerates the old way. */
  onMakeOneNewMeal?: (slot: MealSlotName) => Promise<{ option: PoolOption } | { error: string }>
  /** "More options" in the swap panel — the same append-only generator the chat's pool-refresh offer uses. Ashley's depth ruling holds: it only ever runs when SHE taps it. */
  onFindMoreOptions?: (slot: MealSlotName) => Promise<{ added: string[]; error?: string }>
  onRegenerateAllMeals: () => Promise<void>
  /**
   * The drift offer, or null when the day fits / she already said no.
   * App owns the decision; this component only renders it, so the rule for
   * WHEN to offer stays in one place a gate can read (meal-refit.ts).
   */
  /** The fat-loss trend's one next step (fat-loss-trend.ts), the reading App hands the coach too; null when none. */
  fatLossTrend?: FatLossReading | null
  fatLoss?: FatLossController
  onFatLossDecline?: () => void
  mealRefit?: MealRefitOffer | null
  /**
   * The strip of days across the top (Ashley, 27 Sep 2026). Absent, the tab
   * is today only, exactly as it was.
   */
  mealStrip?: { dates: string[]; today: string; selected: string; onSelect: (date: string) => void }
  /**
   * Swapping a meal with another day's (Ashley, 29 Sep 2026: they swap
   * places). One controller from App, the same one the coach's card uses.
   * Absent, the Move control offers only the meal slots, as it did.
   */
  dayMove?: MealDayMoveController
  /** Marks a meal out, or puts it back (his 12 Nov 2026 "Ask: light/normal/big"); the coach's card calls the same. */
  eatingOut?: EatingOutController
  freestyle?: FreestyleController
  /** What a swap did to today's other meals (runs 3-4, M34), and its Undo. */
  heldAround?: HeldAround
  onKeepHeldSizes?: (date: string, keep: boolean) => void
  /**
   * The day open on the strip, when it is not today: that date's meals, its
   * swap, and putting it on the shopping list. Null means today is open.
   */
  /** All seven strip days, today first (W3, 11 Nov 2026): the week view reads them. Absent, no Week button. */
  mealWeek?: WeekViewDay[]
  upcomingDay?: {
    date: string
    chosen: Partial<Record<MealSlotName, PoolOption>>
    totals: MacroTargets
    heldAround?: HeldAround
    onSwap: (slot: MealSlotName, chooseName: string) => Promise<boolean>
  } & UpcomingMealDay | null
  mealRefitBusy?: boolean
  mealRefitError?: string | null
  onMealRefitConfirm?: () => void
  onMealRefitDecline?: () => void
  /**
   * MORE MEALS TO CHOOSE FROM (Ashley, 28 Sep 2026, "Button, keep today"):
   * the offer's sentence, or null when there is nothing to offer. WHEN to
   * offer lives in App and meal-top-up.ts; this only shows it.
   */
  mealTopUp?: string | null
  mealTopUpBusy?: boolean
  /** What happened after the tap, from the phrasebook; `failed` when nothing changed. */
  mealTopUpNote?: { text: string; failed: boolean } | null
  onMealTopUp?: (startTomorrow?: boolean) => void
  /** When the new meals would start, read before the tap (M62); `beyondStrip` adds the sooner button. */
  mealTopUpStart?: { label: string; beyondStrip: boolean } | null
  onMealTopUpDecline?: () => void
  onDismissMealTopUpNote?: () => void
}

/** Only the parts of a refit this screen shows. Narrower than MealRefit on purpose: a component that cannot see the resized pools cannot accidentally render one as if it were saved. */
export interface MealRefitOffer {
  before: { totals: MacroTargets }
  after: { totals: MacroTargets }
  resized: { slot: MealSlotName; name: string; before: MacroTargets; after: MacroTargets }[]
  couldNotFix: string | null
}

export function NutritionDisplay({
  profile, macros, macrosFor, latestWeightKg, targetWeightKg, onMacroSplitChange, onProfileChanged,
  profileId, date, planCreatedAt, pools, chosen, mealTotals, isGeneratingMeals, mealsRegeneratingAll = false, mealRegenerateError, onDismissRegenerateError, avoidFoods = [], onMealPickApplied,
  unrecognisedDietaryRestrictions, onFixDietaryRestrictions, onOpenMyMeals,
  onSwapMealSlot, onUndoMealSwap, onRegenerateMealSlot, onMakeOneNewMeal, onFindMoreOptions, onRegenerateAllMeals,
  fatLossTrend = null, fatLoss, onFatLossDecline,
  mealRefit = null, mealRefitBusy = false, mealRefitError = null, onMealRefitConfirm, onMealRefitDecline,
  mealTopUp = null, mealTopUpBusy = false, mealTopUpNote = null, onMealTopUp, onMealTopUpDecline, onDismissMealTopUpNote, mealTopUpStart = null,
  mealStrip, mealWeek, upcomingDay = null, dayMove, eatingOut, freestyle, heldAround, onKeepHeldSizes,
}: NutritionDisplayProps) {
  // Living targets (M0): BMR/TDEE were previously read from the frozen
  // fitness_profiles columns (computed once at onboarding); they're now
  // derived live from the same effective-weight profile the macros use, so
  // a new weigh-in updates every number on this tab together.
  // ONE TARGET ON THE SCREEN (M58): the derivation reads the weight `macros` was worked out from (targetWeightKg),
  // never the raw latest weigh-in, which once printed 1,684 at the bottom under 1,689 at the top.
  const derivationWeightKg = targetWeightKg != null && targetWeightKg > 0 ? targetWeightKg : latestWeightKg
  const effectiveProfile = derivationWeightKg != null && derivationWeightKg > 0
    ? { ...profile, weight_kg: derivationWeightKg }
    : profile
  // Turn 10: the derivation always explains the STATIC baseline (BMR → TDEE
  // → goal adjustment → target) regardless of which method is active below —
  // "where your numbers come from" is a fixed chain of math, not a
  // restatement of whichever schedule happens to be selected.
  const derivation = getMacroDerivation(effectiveProfile, { today: date })

  // Tab-restructure handoff — "one owner per fact": Nutrition now owns the
  // macro ring meter and water logging (moved off Dashboard.tsx). Both are
  // self-contained reads, mirroring how MealPlan.tsx already independently
  // fetches getTodayLedger for its own logged-state — not threaded through
  // App.tsx, since nothing else in the tree needs this data.
  const { dayName } = useActiveSession()
  const [eaten, setEaten] = useState({ kcal: 0, protein: 0, carbs: 0, fat: 0 })
  const [loggedSlots, setLoggedSlots] = useState<MealSlotName[]>([])
  const [waterLogs, setWaterLogs] = useState<WaterLogRow[]>([])
  const [waterTarget, setWaterTarget] = useState(profile.water_target_ml ?? 2000)
  const [editingWaterTarget, setEditingWaterTarget] = useState(false)
  /** A target outside the app's range, said beside the box he typed it in (the sheet covers the page's own error line). */
  const [waterTargetRangeError, setWaterTargetRangeError] = useState<string | null>(null)
  const [howItsSetOpen, setHowItsSetOpen] = useState(false)
  const [waterTargetInput, setWaterTargetInput] = useState(String(profile.water_target_ml ?? 2000))
  /**
   * Shared by the water-target editor below. It stayed when the steps row
   * moved to the Exercise tab (Ashley's ruling, 5 Sep 2026): the steps half
   * took its own copy, because one piece of state serving two unrelated
   * writes is how one failure comes to describe the other.
   */
  const [entryError, setEntryError] = useState<string | null>(null)
  // WATER IS LOGGED HERE AGAIN (one-page Nutrition, her 17 Oct ruling): the water cell opens the
  // quick-add Home used to carry. The store owns the number; its synchronous row is what moves the cell,
  // so a tap never waits on the network. Undo for six seconds, as before.
  const [waterOpen, setWaterOpen] = useState(false)
  // Home's "Add water" (22 Dec 2026): the quick-add, open, on today whichever day the strip was left on.
  useEffect(() => {
    if (!takeWaterRequest()) return
    setWaterOpen(true)
    if (mealStrip && mealStrip.selected !== mealStrip.today) mealStrip.onSelect(mealStrip.today)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // ONE TAP AGAIN (his live report, 5 Dec 2026): "+ Water" opens the chips in his unit, as before 4 Dec; one tap logs,
  // with the old six-second Undo. The full sheet (any amount, today's list, the target) is behind "More".
  const [waterSheetOpen, setWaterSheetOpen] = useState(false)
  const [waterUnit] = useWaterUnit()
  const [lastWaterLog, setLastWaterLog] = useState<WaterLogRow | null>(null)
  const [waterQuickError, setWaterQuickError] = useState<string | null>(null)
  const handleQuickWater = (amountMl: number) => {
    if (!profileId || !date) return
    try {
      const row = logWater({ profileId, date, amountMl, source: 'manual' })
      setWaterLogs(logs => [...logs, row])
      setLastWaterLog(row)
      setWaterQuickError(null)
      window.setTimeout(() => setLastWaterLog(cur => (cur === row ? null : cur)), 6000)
    } catch (err) {
      console.error('Logging water failed:', err)
      setWaterQuickError("That didn't save on this phone. Tap again.")
    }
  }
  const handleUndoQuickWater = () => {
    if (!lastWaterLog) return
    try {
      deleteWaterLog(lastWaterLog)
      setWaterLogs(logs => logs.filter(l => l.id !== lastWaterLog.id))
      setLastWaterLog(null)
    } catch (err) {
      console.error('Undoing water failed:', err)
      setWaterQuickError("That didn't undo. Try again.")
    }
  }
  /** Where the meal list draws its restriction warnings: the top of the page, so the rings card cannot push them out of sight. */
  const [noticeSlot, setNoticeSlot] = useState<HTMLElement | null>(null)
  /** W3: the week on one screen, opened and closed by the header's "Week" pill. */
  const [weekOpen, setWeekOpen] = useState(false)
  const showNumbers = useShowNumbers()
  // The fat-loss offer's own state: busy while it saves, the read-back with its Undo, or why nothing changed.
  const [fatLossBusy, setFatLossBusy] = useState(false)
  /** The option being saved: only its button says so (the line keys its buttons by label, so two alike would clash). */
  const [fatLossSaving, setFatLossSaving] = useState<string | null>(null)
  const [fatLossDone, setFatLossDone] = useState<{ line: string; record: FatLossUndoRecord | null } | null>(null)
  const [fatLossError, setFatLossError] = useState<string | null>(null)
  const applyFatLoss = async (o: FatLossOption) => {
    if (!fatLoss) return
    setFatLossBusy(true); setFatLossSaving(o.kind); setFatLossError(null)
    try {
      const r = await fatLoss.apply(o, fatLossTrend?.step)
      if (r.ok) setFatLossDone({ line: r.line, record: r.record })
      else setFatLossError(r.reason)
    } finally { setFatLossBusy(false); setFatLossSaving(null) }
  }
  const undoFatLoss = async () => {
    const record = fatLossDone?.record
    if (!record || !fatLoss) return
    setFatLossBusy(true)
    try {
      const r = await fatLoss.undo(record)
      if (r.ok) { setFatLossDone({ line: r.note ? `Put back: your calories are as they were. ${r.note}` : 'Put back: your targets are as they were.', record: null }); setFatLossError(null) }
      else setFatLossError(r.reason)
    } finally { setFatLossBusy(false) }
  }

  // THE WEEK'S AVERAGE (slice 4d): read when the Week view opens, from the same eaten-by-day reader the coach uses.
  const [weekAverage, setWeekAverage] = useState<WeeklyAverage | null>(null)
  useEffect(() => {
    if (!weekOpen || !profileId || !date || !macros) return
    let live = true
    void getEatenByDate(profileId, finishedDaysThisWeek(date)).then(eaten => {
      if (live) setWeekAverage(eaten ? weeklyAverage(eaten, date, macros) : null)
    })
    return () => { live = false }
  }, [weekOpen, profileId, date, macros])
  // THE + ON "TODAY'S MEALS" LOGS FOOD HERE (batch 1, 4 Dec 2026, his "Build as shown"): it opened the chat with
  // "I also ate " ready; now it opens the food sheet, and the sheet's "It's not listed" is where the coach comes in.
  const [foodOpen, setFoodOpen] = useState(false)
  const [foodDone, setFoodDone] = useState(getFoodLogLine)
  const [foodUndoFailed, setFoodUndoFailed] = useState(false)
  const [foodUndoBusy, setFoodUndoBusy] = useState(false)
  useEffect(() => subscribeFoodLogLine(() => { setFoodUndoFailed(false); setFoodDone(getFoodLogLine()) }), [])

  /**
   * THE RINGS FOLLOW THE MEAL LIST BELOW THEM.
   *
   * MealPlan renders inside this same tab and writes meal events through
   * meal-store. Until 5 Sep 2026 that store published nothing, so tapping Log
   * on a meal moved the row's own state and left the ring directly above it on
   * the same screen showing the day's totals from before the meal — the two
   * halves of one screen disagreeing about what had been eaten. `ledgerVersion`
   * is the re-read trigger. The effect also lifts the ledger's logged-by-slot
   * grouping out, so the shortfall nudge below names a meal off the same
   * read — one fetch, one truth about the day.
   */
  // TWO STEPS ON PURPOSE, and the first one is the fix Ashley asked for on
  // 8 Sep 2026. Bumping the version alone re-runs the effect below, which
  // begins by awaiting the network — so on a slow or hanging connection the
  // ring above the meal list stayed on its old figure for as long as that
  // took, which on her phone meant until she restarted the app. The snapshot
  // is the same arithmetic over what the store already holds, with no request
  // at all, so the number moves in the same tick as the tap. The re-read
  // still runs behind it and remains the authority.
  const [ledgerVersion, setLedgerVersion] = useState(0)
  useEffect(() => subscribeMealStore(() => {
    const snap = profileId && date ? getLedgerSnapshot(profileId, date) : null
    if (snap) {
      setEaten(snap.eaten)
      setLoggedSlots(Object.keys(loggedEventsBySlot(snap.events)) as MealSlotName[])
    }
    setLedgerVersion(v => v + 1)
  }), [profileId, date])

  useEffect(() => {
    if (!profileId || !date || !macros) return
    getTodayLedger(profileId, date, macros)
      .then(l => {
        setEaten(l.eaten)
        // Which slots are already eaten, read off the SAME ledger the rings
        // are drawn from rather than a second fetch — the shortfall nudge
        // below can then only ever name a meal the list underneath still
        // shows as unlogged. loggedEventsBySlot is MealPlan's own grouping,
        // reused so the two halves of this tab agree on what "logged" means.
        setLoggedSlots(Object.keys(loggedEventsBySlot(l.events)) as MealSlotName[])
      })
      .catch(console.error)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, date, macros, mealTotals, ledgerVersion])

  useEffect(() => {
    if (!profileId) return
    void getWaterLogsForDate(profileId, date).then(setWaterLogs)
    // A LOG FROM ANYWHERE MOVES THE RING (batch 1): the coach's log_water and its receipt Undo write the same store.
    return subscribeWaterStore(() => { void getWaterLogsForDate(profileId, date).then(setWaterLogs) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId, date])

  useEffect(() => { setWaterTarget(profile.water_target_ml ?? 2000) }, [profile.water_target_ml])

  // The day's water, from the logs read for `date` above plus anything logged here since.
  const todayWaterMl = waterLogs.reduce((s, l) => s + l.amount_ml, 0)
  // ONE SAVE FOR BOTH EDITORS: the water sheet's −/+ (batch 1) and the box in Targets & plan settings.
  // ONE SAVE AT A TIME, ALWAYS THE LATEST VALUE (the lead's re-review, 1E): two quick taps used to send two saves that
  // raced at the server. Now each tap sets the value wanted and queues behind the save in flight; when its turn comes it
  // sends whatever is wanted THEN (or nothing, when that is already saved), so the server ends on the value the screen
  // shows. A tap is answered by the send that carried its value or a later one: "saved" only when that send landed. A
  // failure puts back the last value the server took, and says so, only when nothing newer is still to be sent.
  const waterSaveChain = useRef<Promise<unknown>>(Promise.resolve())
  const waterTargetWanted = useRef(waterTarget)
  const waterTargetSaved = useRef(waterTarget)
  useEffect(() => { waterTargetSaved.current = profile.water_target_ml ?? 2000 }, [profile.water_target_ml])
  const saveWaterTarget = (n: number): Promise<boolean> => {
    if (!profileId || !Number.isFinite(n) || n <= 0) return Promise.resolve(false)
    waterTargetWanted.current = n
    setWaterTarget(n)
    const mine = waterSaveChain.current.then(async (): Promise<boolean | null> => {
      const want = waterTargetWanted.current
      if (want === waterTargetSaved.current) return true
      try {
        await setWaterTargetMl(profileId, want)
        waterTargetSaved.current = want
        // THE APP'S PROFILE FOLLOWS (the lead's review, 5 Dec 2026): the coach's water-target card and its Undo read it.
        onProfileChanged?.({ water_target_ml: want })
        setEntryError(null)
        return true
      } catch (err) {
        // Optimistic on screen, but put back and said out loud when the write doesn't land, rather than leaving a
        // target that looks set and is gone on the next load.
        console.error('Saving the water target failed:', err)
        if (waterTargetWanted.current === want) {
          const previous = waterTargetSaved.current
          waterTargetWanted.current = previous
          setWaterTarget(previous)
          setEntryError("Couldn't save that target — check your connection and try again.")
          return false
        }
        // A newer value is still to be sent: this tap is answered by how that one ends (below), never "saved" on its own.
        return null
      }
    })
    waterSaveChain.current = mine.catch(() => undefined)
    // Waited for OUTSIDE the chain, after this send has finished, so a newer send queued behind it can run.
    return mine.then(r => (r !== null ? r : waterSaveChain.current.then(() => waterTargetSaved.current === waterTargetWanted.current)))
  }
  const handleSaveWaterTarget = async () => {
    const n = Number(waterTargetInput)
    // NEVER A SILENT CLOSE (the lead's re-review): an empty or unreadable box says what it wants, and stays open.
    if (!waterTargetInput.trim() || !Number.isFinite(n) || n <= 0) { setWaterTargetRangeError(WATER_TARGET_TYPE_LINE); return }
    // ONE RANGE, the coach's too (water-store): outside it is said beside the box, never saved.
    if (!waterTargetInRange(n)) { setWaterTargetRangeError(WATER_TARGET_RANGE_LINE); return }
    setWaterTargetRangeError(null)
    setEditingWaterTarget(false)
    await saveWaterTarget(n)
  }

  // Fires on the CROSSING, not on the state. `wasComplete` starts as null and
  // is seeded on the first pass with whatever the day already is, so opening
  // the screen on an already-hit target is not a crossing and shows nothing —
  // the sparkle marks the moment it happened, and re-showing it on every
  // mount would turn a reward into wallpaper. Ref, not state: seeding it must
  // not itself cause a render.
  const wasWaterComplete = useRef<boolean | null>(null)
  const [waterJustCompleted, setWaterJustCompleted] = useState(false)
  const waterComplete = waterTarget > 0 && todayWaterMl >= waterTarget

  useEffect(() => {
    const previous = wasWaterComplete.current
    wasWaterComplete.current = waterComplete
    if (previous !== false || !waterComplete) return
    setWaterJustCompleted(true)
    const timer = setTimeout(() => setWaterJustCompleted(false), SPARKLE_TEARDOWN_MS)
    // Clearing on unmount matters: leaving the timer live would call
    // setState on a gone component if the trainee switches tabs mid-sparkle.
    return () => clearTimeout(timer)
  }, [waterComplete])

  // THE TRAINER'S ONE LINE about the macro furthest behind, derived from the
  // same eaten/target pairs the rings above are drawn from — no second
  // source, no extra call. The rule for when it stays silent lives in
  // macro-shortfall.ts so a gate can assert it; this only supplies today.
  const macroNudge = macroShortfallLine({
    targets: macros,
    eaten,
    waterTargetMl: waterTarget,
    waterMl: todayWaterMl,
    meals: SLOT_ORDER.filter(slot => chosen[slot]).map(slot => ({
      slot,
      label: SLOT_LABEL[slot],
      logged: loggedSlots.includes(slot),
      macros: chosen[slot]!.macros,
    })),
    // The APP's clock, never `new Date()`: the harness has one fixed today.
    clock: paceClock(getAppNow(profile.id), [profile.created_at, planCreatedAt]),
  })

  // "TODAY · 1 OF 4 MEALS" (3a): the meals on today's plan, and how many of them the ledger says were eaten — the
  // same logged-by-slot read the shortfall line uses, so the count and the list underneath agree.
  const plannedSlots = SLOT_ORDER.filter(slot => chosen[slot] || loggedSlots.includes(slot))
  const mealsPlanned = plannedSlots.length
  const mealsLogged = plannedSlots.filter(slot => loggedSlots.includes(slot)).length

  // The middle of the circle: the day's calories left, or over, in the phrasebook's words.
  const kcalLeft = macros ? leftOrOverLabel(macros.calories, eaten.kcal) : null

  return (
    <div className="space-y-[18px]">
      {/* HEADER (3a, and the Nutrition Week handoff of 11 Nov 2026): the day (or, in the week view, the week's dates)
          over "Nutrition", and a "Week" pill on the right that opens the week on one screen and closes it again. */}
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="ds-label" data-testid="meal-day-heading">{weekOpen && mealStrip ? weekRangeLabel(mealStrip.dates) : upcomingDay?.dayName ?? dayName}</p>
          <h2 className="mt-1 text-[1.75rem] font-bold leading-[1.1] tracking-[-.03em]">Nutrition</h2>
        </div>
        {mealStrip && mealWeek && mealWeek.length > 0 && (
          <button
            type="button"
            onClick={() => setWeekOpen(o => !o)}
            aria-expanded={weekOpen}
            aria-label={weekOpen ? 'Close the week' : 'Show the week'}
            className="hit-slop-44 mb-0.5 flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-[0.75rem] font-semibold"
            style={{ background: 'rgba(var(--glow-rgb), .12)', border: '1px solid rgba(var(--glow-rgb), .30)', color: 'var(--primary-text)' }}
            data-testid="nutrition-week-toggle"
          >
            Week {weekOpen ? <ChevronUp className="size-3.5" aria-hidden /> : <ChevronDown className="size-3.5" aria-hidden />}
          </button>
        )}
      </div>
      {/* PREGNANCY AS ONE SWITCH (his rulings 15 Nov 2026): the target is maintenance and says who to check it with, and
          the week's tuna and oily fish are counted against the NHS limits (a limit, never a ban). */}
      {isPregnant(profile) && (
        <div className="mt-2 space-y-1" data-testid="pregnancy-nutrition">
          <p className="text-[0.75rem] text-muted-foreground" data-testid="pregnancy-calorie-line">{PREGNANCY_CALORIE_LINE}</p>
          {mealStrip && mealWeek && pregnancyFishLines(mealWeek.map(d => d.date === mealStrip.today ? { ...d, chosen } : d)).map(line => (
            <p key={line} className="text-[0.75rem] text-foreground" data-testid="pregnancy-fish-line">{line}</p>
          ))}
        </div>
      )}
      {weekOpen && mealStrip && mealWeek ? (
        <NutritionWeekView
          days={mealWeek.map(d => d.date === mealStrip.today ? { ...d, chosen, totals: mealTotals } : d)}
          today={mealStrip.today}
          targets={macros}
          targetsFor={macrosFor}
          onOpenDay={d => { setWeekOpen(false); mealStrip.onSelect(d) }}
          onShopWeek={() => { setWeekOpen(false); openGroceryForDays(7) }}
          weekLine={weekAverage ? (showNumbers ? weeklyAverageLine(weekAverage) : weeklyLoggedLine(weekAverage)) : null}
        />
      ) : (<>
      {/* THE DAY STRIP STAYS ON TOP — her 17 Oct ruling, over the one-page design, which had none. */}
      {mealStrip && (
        <div data-tour="mealstrip"><MealDayStrip dates={mealStrip.dates} today={mealStrip.today} selected={mealStrip.selected} onSelect={mealStrip.onSelect} /></div>
      )}
      {/* THE DAY'S RESTRICTION WARNINGS (12 Nov 2026): a meal that breaks a food he avoids, or a diet the app cannot
          honour, is said HERE, above the rings card, so it is on screen when he arrives. The meal list draws into it. */}
      <div ref={setNoticeSlot} className="empty:hidden flex flex-col gap-2" data-testid="nutrition-top-notices" />
      {/* W1 (11 Nov 2026): A FUTURE DAY'S RINGS ARE ITS PLAN — planned over target, the engine's verdict, and the
          strip's add-to-list moved into the card. */}
      {upcomingDay && (
        <PlannedDayCard date={upcomingDay.date} totals={upcomingDay.totals} targets={macrosFor?.(upcomingDay.date) ?? macros} upcoming={upcomingDay} chosen={upcomingDay.chosen} />
      )}
      {/* TODAY'S PARTS ARE TODAY'S. The calories, the trainer's line and the
          resize offer are about what has been eaten today and today's meals,
          so with another day open they step aside rather than sit above a
          list they do not describe. */}
      {!upcomingDay && (<>
      {/* THE RINGS CARD (option 3d, his ruling 11 Nov 2026: "I want one circle with all the rings inside it like I used
          to have before, including water"). It REVERSES his 17 Oct "rings live on Home only" for Nutrition; Home keeps
          its own. One circle of five rings (water, calories, protein, carbs, fat), the calories left in the middle, a
          named row for each under it. "+ Water" opens the same quick-add the water cell did. The tour spotlights it. */}
      <div data-tour="rings" className="flex flex-col gap-[18px]">
        <div
          data-nutrition-hero
          className="rounded-[24px] p-5"
          style={{
            background: 'radial-gradient(120% 90% at 100% 0%, rgba(var(--glow-rgb), .20), rgba(var(--glow-rgb), 0) 55%), var(--surface-deep)',
            border: '1px solid rgba(var(--glow-rgb), .30)',
            boxShadow: '0 10px 30px rgba(0, 0, 0, .35)',
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="whitespace-nowrap text-[0.625rem] font-semibold uppercase tracking-[.12em] text-primary-text" data-testid="meals-count">
              Today{mealsPlanned > 0 ? ` · ${mealsLogged} of ${mealsPlanned} meal${mealsPlanned === 1 ? '' : 's'}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setWaterOpen(o => !o)}
              aria-expanded={waterOpen}
              aria-label={`Log water. ${litres(todayWaterMl)} of ${litres(waterTarget)} litres so far.`}
              className="hit-slop-44 flex h-8 shrink-0 items-center rounded-full px-3 text-[0.75rem] font-semibold"
              style={{ border: '1px solid color-mix(in srgb, var(--chart-3) 60%, transparent)', color: 'color-mix(in srgb, var(--chart-3) 60%, var(--foreground))' }}
              data-water-add
            >
              + Water
            </button>
          </div>
          {/* THE ONE-TAP ROW (5 Dec 2026, his "one-tap add like it was before"): chips in his unit, Undo for six seconds,
              and "More" for the sheet. */}
          {waterOpen && profileId && date && !waterSheetOpen && (
            <div className="mt-3 flex flex-wrap items-center gap-2" data-water-quick-add data-water-quick-unit={waterUnit}>
              {quickWaterChips(waterUnit).map(c => (
                <button key={c.label} type="button" onClick={() => handleQuickWater(c.ml)} data-water-chip={c.ml}
                  className="inline-flex h-11 items-center rounded-full px-4 text-[0.8125rem] font-semibold"
                  style={{ background: 'color-mix(in oklab, var(--chart-3) 15%, transparent)', color: 'var(--chart-3)' }}>
                  {c.label}
                </button>
              ))}
              <button type="button" onClick={() => setWaterSheetOpen(true)} data-water-more
                className="inline-flex h-11 items-center rounded-full px-3 text-[0.8125rem] text-muted-foreground">
                More
              </button>
              {lastWaterLog && (
                <span role="status" className="inline-flex items-center gap-2 text-[0.8125rem] text-muted-foreground" data-water-undo-line>
                  {waterAmountIn(lastWaterLog.amount_ml, waterUnit)} added
                  <button type="button" onClick={handleUndoQuickWater} className="inline-flex h-11 items-center rounded-full px-2 font-semibold text-primary-text" data-water-undo>Undo</button>
                </span>
              )}
              {waterQuickError && <span role="alert" className="text-[0.8125rem] text-destructive">{waterQuickError}</span>}
            </div>
          )}
          {/* THE WATER SHEET (batch 1, 4 Dec 2026): any amount and unit, today's list with a remove on each, an Undo
              for the last few, and the daily target. Behind "More" since 5 Dec 2026. */}
          {waterSheetOpen && profileId && date && (
            <Suspense fallback={null}>
              <WaterSheet open onOpenChange={o => { setWaterSheetOpen(o); if (!o) setWaterOpen(false) }} profileId={profileId} date={date} logs={waterLogs} onLogsChange={setWaterLogs}
                targetMl={waterTarget} onSaveTarget={saveWaterTarget} />
            </Suspense>
          )}
          {showNumbers ? (<div className="mt-4 flex justify-center">
            <NestedRings
              size={TODAY_RING_SIZE}
              rings={TODAY_RINGS}
              shares={ringShares({ calories: eaten.kcal, protein: eaten.protein, carbs: eaten.carbs, fat: eaten.fat }, macros, { ml: todayWaterMl, targetMl: waterTarget })}
              label={macros
                ? `Today so far: ${kcalLeft!.amount} kcal ${kcalLeft!.word}, protein ${Math.round(eaten.protein)} of ${Math.round(macros.protein)} g, carbs ${Math.round(eaten.carbs)} of ${Math.round(macros.carbs)} g, fat ${Math.round(eaten.fat)} of ${Math.round(macros.fat)} g, water ${litres(todayWaterMl)} of ${litres(waterTarget)} litres.`
                : `Today so far: ${Math.round(eaten.kcal)} kcal eaten, water ${litres(todayWaterMl)} litres.`}
              data-testid="today-rings"
            >
              {macros ? (
                <>
                  {/* THE PHRASEBOOK DECIDES left or over (and the rounding), so this and every other "left" in the app
                      say it one way. OVER IS SAID AS OVER (M33). */}
                  <span className="tabular-mono text-[1rem] font-bold leading-none text-primary-text glow-mint" data-testid="kcal-left-number">{kcalLeft!.amount}</span>
                  <span className="mt-1 text-[0.59375rem] text-text-tertiary" data-testid="kcal-left">kcal {kcalLeft!.word}</span>
                </>
              ) : (
                <>
                  <span className="tabular-mono text-[1rem] font-bold leading-none text-primary-text">{Math.round(eaten.kcal).toLocaleString('en-GB')}</span>
                  <span className="mt-1 text-[0.59375rem] text-text-tertiary">kcal eaten</span>
                </>
              )}
            </NestedRings>
          </div>) : (
            // THE STARTER TIER (slice 4b): meals, never numbers.
            <p className="mt-4 text-[1rem] font-semibold" data-testid="starter-day-line">{starterDayLine(mealsLogged, mealsPlanned)}</p>
          )}

          {/* ONE NAMED ROW PER RING, under the circle: swatch, name, eaten / target, and what is left (or over). */}
          <div className="mt-4 flex flex-col" data-ring-key>
            {showNumbers && (<>
            <RingRow k="calories" eaten={eaten.kcal} target={macros?.calories} unit="" testids={{ eaten: 'kcal-eaten', target: 'kcal-target' }} />
            <RingRow k="protein" eaten={eaten.protein} target={macros?.protein} unit="g" />
            <RingRow k="carbs" eaten={eaten.carbs} target={macros?.carbs} unit="g" />
            <RingRow k="fat" eaten={eaten.fat} target={macros?.fat} unit="g" />
            </>)}
            <RingRow k="water" eaten={todayWaterMl} target={waterTarget > 0 ? waterTarget : null} unit="L" litresOf celebrate={waterJustCompleted} />
          </div>
          {!macros && <p className="mt-2 text-[0.71875rem] text-text-tertiary">Add your weight on Profile for your targets.</p>}
        </div>

        {entryError && (
          <InsightBanner tone="warning" className="items-start justify-between">
            <span>{entryError}</span>
            <button
              type="button"
              onClick={() => setEntryError(null)}
              className="shrink-0 text-xs font-semibold underline opacity-80 hover:opacity-100"
            >
              Dismiss
            </button>
          </InsightBanner>
        )}
      </div>

      {/* THE TRAINER'S LINE. One sentence about the macro furthest behind,
          and only when something is. Derived here from the same eaten/target
          pairs the rings are drawn from — no second source, no new call. */}
      {macroNudge && (showNumbers || !holdsNutritionFigure(macroNudge)) && !mealRefit && !(fatLossTrend && !fatLossDone) && !(mealTopUp && !mealTopUpNote) && <TrainerNudge slim text={macroNudge} tag="Nutrition" openChat askPrefill={`Tell me more about this: "${macroNudge}"`} />}

      {/* THE FAT-LOSS TREND'S ONE NEXT STEP (11 Dec 2026, the coaching rulebook's rank 10). The app's own reading, the
          same one the coach is given: the log first (nothing to apply), else one change he picks, else a break; the
          read-back replaces it with an Undo. Never more than one line and its buttons. */}
      {fatLossTrend && !fatLossDone && (
        <div data-testid="fat-loss-offer" data-step={fatLossTrend.step}>
          <TrainerNudge
            text={showNumbers ? fatLossLine(fatLossTrend) : fatLossPlainLine(fatLossTrend)}
            actions={[
              ...fatLossTrend.options.map(o => ({ label: fatLossSaving === o.kind ? 'Saving…' : optionLabel(o, showNumbers, fatLossTrend), onClick: () => { void applyFatLoss(o) }, disabled: fatLossBusy })),
              { label: fatLossTrend.options.length ? 'Not now' : 'Got it', onClick: () => onFatLossDecline?.(), disabled: fatLossBusy, secondary: true },
            ]}
          />
        </div>
      )}
      {fatLossDone && (
        <InsightBanner tone="ai" data-testid="fat-loss-done">
          <span className="min-w-0 flex-1">{fatLossDone.line}</span>
          {fatLossDone.record && (
            <button type="button" className="min-h-11 shrink-0 px-2 text-[0.8125rem] font-semibold text-primary-text underline-offset-2 hover:underline" data-testid="fat-loss-undo" disabled={fatLossBusy} onClick={() => { void undoFatLoss() }}>Undo</button>
          )}
        </InsightBanner>
      )}
      {fatLossError && (
        <InsightBanner tone="warning" data-testid="fat-loss-error">
          <span className="min-w-0 flex-1">{fatLossError}</span>
        </InsightBanner>
      )}

      {/* THE DRIFT OFFER. Ashley's ruling, 17 Sep 2026: tell her, and offer to
          refit. It sits ABOVE the meal list because it is about that list, and
          it states every meal it would change before she taps anything — the
          same before/after discipline every other edit card in the app keeps.
          The lead comes from the phrasebook, so it is one voice with the rest. */}
      {mealRefit && (
        <div data-testid="meal-refit-offer">
          <TrainerNudge
            text={showNumbers ? mealsDrifted(mealRefit.before.totals.calories, macros?.calories ?? 0) : MEALS_DRIFTED_PLAIN}
            actions={[
              { label: mealRefitBusy ? 'Resizing…' : 'Resize them', onClick: () => onMealRefitConfirm?.(), disabled: mealRefitBusy },
              { label: 'Leave them', onClick: () => onMealRefitDecline?.(), disabled: mealRefitBusy, secondary: true },
            ]}
          />
          <ul className="mt-2 space-y-1 px-1" data-testid="meal-refit-rows">
            {/* A meal already eaten stays the size it was eaten, so it is not listed as changing (22 Dec 2026). */}
            {mealRefit.resized.filter(r => !loggedSlots.includes(r.slot)).map(r => (
              <li key={r.slot} className="flex items-baseline justify-between gap-3 text-[0.6875rem] text-muted-foreground">
                <span className="truncate">{SLOT_LABEL[r.slot]} · {r.name}</span>
                {showNumbers && <span className="shrink-0 tabular-nums">{Math.round(r.before.calories).toLocaleString('en-GB')} → {Math.round(r.after.calories).toLocaleString('en-GB')} kcal</span>}
              </li>
            ))}
          </ul>
          {/* THE HONEST HALF, and never suppressed. A resize has rails, so
              some days cannot be made to fit by portions alone; saying so is
              the difference between this and a card claiming a success it did
              not achieve. */}
          {mealRefit.couldNotFix && (
            <p className="mt-1.5 px-1 text-[0.6875rem] leading-[1.35] text-muted-foreground/80" data-testid="meal-refit-residue">
              {mealRefit.couldNotFix}
            </p>
          )}
        </div>
      )}
      {mealRefitError && (
        <InsightBanner tone="warning" data-testid="meal-refit-error">
          <span className="min-w-0 flex-1">{mealRefitError}</span>
        </InsightBanner>
      )}

      {/* MORE MEALS TO CHOOSE FROM. Offered, never done unasked, and it says
          before the tap what it will not touch: today and the days already on
          the shopping list. The receipt replaces it and says what changed. ONE OFFER ABOUT THE MEALS AT A TIME, the resize
          first (22 Dec 2026: both stood one under the other): this one comes back once that is answered. */}
      {mealTopUp && !mealTopUpNote && (!mealRefit || mealTopUpBusy) && (
        <div data-testid="meal-top-up-offer">
          <TrainerNudge
            text={mealTopUpStart
              ? `${mealTopUp} ${mealTopUpStart.beyondStrip ? MORE_MEALS.startsLate(mealTopUpStart.label) : MORE_MEALS.starts(mealTopUpStart.label)}`
              : mealTopUp}
            actions={[
              { label: mealTopUpBusy ? 'Finding meals…' : 'Get more options', onClick: () => onMealTopUp?.(false), disabled: mealTopUpBusy },
              ...(mealTopUpStart?.beyondStrip ? [{ label: MORE_MEALS.sooner, onClick: () => onMealTopUp?.(true), disabled: mealTopUpBusy, secondary: true }] : []),
              { label: 'Not now', onClick: () => onMealTopUpDecline?.(), disabled: mealTopUpBusy, secondary: true },
            ]}
          />
        </div>
      )}
      {mealTopUpNote && (
        <InsightBanner tone={mealTopUpNote.failed ? 'warning' : 'ai'} data-testid="meal-top-up-note" data-failed={mealTopUpNote.failed ? 'true' : 'false'}>
          <span className="min-w-0 flex-1">{mealTopUpNote.text}</span>
          <button
            type="button"
            onClick={() => onDismissMealTopUpNote?.()}
            className="shrink-0 text-xs font-semibold underline opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </InsightBanner>
      )}
      </>)}

      {/* "TODAY'S MEALS" (3a): the section label, the shopping list as a pill with a cart (the Nutrition door
          to it; Tools has the other), and a round + for something off the plan. The + is what "Log something
          else" was: off-plan food goes through the coach, which costs it and asks before a food it cannot count
          (her M51 rule). The screen has no free-text food log of its own. An upcoming day has nothing to log. */}
      <div className="-mb-1 flex min-h-[40px] flex-wrap items-center justify-between gap-x-2 gap-y-1 pb-1 px-1" data-meals-header>
        <span className="whitespace-nowrap text-[0.625rem] font-semibold uppercase tracking-[.12em] text-text-tertiary">
          {upcomingDay ? `${upcomingDay.dayName}'s meals` : "Today's meals"}
        </span>
        <span className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => { window.location.hash = groceryHash() }}
            className="hit-slop-44 inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[0.75rem] font-semibold"
            style={{ background: 'rgba(var(--glow-rgb), .12)', border: '1px solid rgba(var(--glow-rgb), .30)', color: 'var(--primary-text)' }}
            aria-label="Shopping list"
            data-grocery-pill
          >
            <ShoppingCart className="size-3.5" aria-hidden /> Shopping list
          </button>
          {!upcomingDay && (
            <button
              type="button"
              onClick={() => { setFoodLogLine(null); setFoodOpen(true) }}
              className="hit-slop-44 flex size-9 items-center justify-center rounded-full"
              style={{ background: 'rgba(var(--glow-rgb), .12)', border: '1px solid rgba(var(--glow-rgb), .30)', color: 'var(--primary-text)' }}
              aria-label="Log food or a drink"
              data-log-something-else
            >
              <Plus className="size-[18px]" aria-hidden />
            </button>
          )}
        </span>
      </div>

      {/* LOG FOOD OR A DRINK (batch 1, 4 Dec 2026). The read-back line says what went where, with an Undo. */}
      {foodDone && !upcomingDay && (
        <p className="-mt-2 flex min-h-[48px] items-center gap-2 rounded-2xl px-3 text-[0.8125rem]" role="status" data-testid="food-log-line"
          style={{ background: 'rgba(var(--glow-rgb), .10)', border: '1px solid rgba(var(--glow-rgb), .35)' }}>
          <span className="min-w-0 flex-1">{foodUndoFailed ? "Couldn't undo that: we couldn't reach the server. Try again in a moment." : foodDone.line}</span>
          <button type="button" className="hit-slop-44 shrink-0 font-semibold text-primary-text underline disabled:opacity-50" data-testid="food-log-undo" disabled={foodUndoBusy}
            onClick={async () => {
              // One tap at a time (batch 1 review: a double tap logged the entry twice); the Undo itself also runs once.
              if (foodUndoBusy) return
              setFoodUndoBusy(true)
              try { const ok = await foodDone.undo(); setFoodUndoFailed(!ok); if (ok) setFoodLogLine(null) } finally { setFoodUndoBusy(false) }
            }}>Undo</button>
        </p>
      )}
      {foodOpen && profileId && date && (
        <Suspense fallback={null}>
          <FoodLogSheet open onOpenChange={setFoodOpen} profileId={profileId} date={date}
            slots={plannedSlots.length > 0 ? plannedSlots : SLOT_ORDER}
            minutesIntoDay={(() => { const now = getAppNow(profile.id); return now.getHours() * 60 + now.getMinutes() })()}
            onDone={d => { setFoodUndoFailed(false); setFoodLogLine(d) }} />
        </Suspense>
      )}

      {upcomingDay ? (
        <MealPlan
          key={upcomingDay.date}
          fitnessGoal={profile.fitness_goal}
          profileId={profileId}
          noticeSlot={noticeSlot}
          date={upcomingDay.date}
          pools={pools}
          chosen={upcomingDay.chosen}
          totals={upcomingDay.totals}
          targets={macrosFor?.(upcomingDay.date) ?? macros}
          isGenerating={isGeneratingMeals}
          regenerateError={mealRegenerateError}
          onDismissRegenerateError={onDismissRegenerateError}
          unrecognisedDietaryRestrictions={unrecognisedDietaryRestrictions}
          onFixDietaryRestrictions={onFixDietaryRestrictions}
          onOpenMyMeals={onOpenMyMeals}
          dietaryPreferences={mealRestrictionsOf(profile)}
          avoidFoods={avoidFoods}
          mealsPerDay={profile.meals_per_day}
          skipBreakfast={skipsBreakfast(profile)}
          includeSnacks={profile.include_snacks}
          onSwapSlot={upcomingDay.onSwap}
          onRegenerateSlot={onRegenerateMealSlot}
          onRegenerateAll={onRegenerateAllMeals}
          upcoming={upcomingDay}
          dayMove={dayMove}
          eatingOut={eatingOut}
          freestyle={freestyle}
          heldAround={upcomingDay.heldAround}
          onKeepHeldSizes={onKeepHeldSizes}
          regeneratingAll={mealsRegeneratingAll}
        />
      ) : (
      <MealPlan
        fitnessGoal={profile.fitness_goal}
        profileId={profileId}
        noticeSlot={noticeSlot}
        date={date}
        pools={pools}
        chosen={chosen}
        totals={mealTotals}
        targets={macros}
        isGenerating={isGeneratingMeals}
        regenerateError={mealRegenerateError}
        onDismissRegenerateError={onDismissRegenerateError}
        unrecognisedDietaryRestrictions={unrecognisedDietaryRestrictions}
        onFixDietaryRestrictions={onFixDietaryRestrictions}
        onOpenMyMeals={onOpenMyMeals}
        dietaryPreferences={mealRestrictionsOf(profile)}
        avoidFoods={avoidFoods}
        mealsPerDay={profile.meals_per_day}
        skipBreakfast={skipsBreakfast(profile)}
        includeSnacks={profile.include_snacks}
        onMealPickApplied={onMealPickApplied}
        onSwapSlot={onSwapMealSlot}
        onUndoSwap={onUndoMealSwap}
        onRegenerateSlot={onRegenerateMealSlot}
        onMakeOneNew={onMakeOneNewMeal}
        onFindMoreOptions={onFindMoreOptions}
        onRegenerateAll={onRegenerateAllMeals}
        dayMove={dayMove}
        eatingOut={eatingOut}
        freestyle={freestyle}
        heldAround={heldAround}
        onKeepHeldSizes={onKeepHeldSizes}
        regeneratingAll={mealsRegeneratingAll}
        resizeOffered={!!mealRefit}
      />
      )}

      {/* THE TARGET, AS ONE ROW. Until 6 Sep 2026 this tab ended in four
          stacked Cards — the BMR/TDEE strip, the macro-split control, the
          weekly dynamic table and the method picker — roughly two screens of
          numbers that are set once and read rarely, sitting under the meals
          somebody opens this tab to check. They are all still here, behind
          "How it's set"; what stays in the scroll is the one line that
          answers "what am I aiming at, and why that number".
          (design_handoff_app_polish, Nutrition §5.) */}
      {derivation ? (
        // TARGETS & PLAN SETTINGS (5c·6): one raised row, the day's calorie target on it, and everything
        // that is set once and read rarely behind it — the derivation, the water target, the split, the
        // weekly table and the method.
        <button
          type="button"
          onClick={() => setHowItsSetOpen(true)}
          className="flex min-h-[52px] w-full items-center gap-3 border-y border-[color:var(--hairline)] text-left"
          data-targets-row
        >
          <SlidersHorizontal aria-hidden className="size-4 shrink-0 text-text-tertiary" />
          <span className="min-w-0 flex-1 text-[0.875rem]">Targets &amp; plan settings</span>
          {showNumbers && <span className="tabular-mono shrink-0 text-[0.75rem] text-muted-foreground" data-testid="target-kcal">{(macros?.calories ?? derivation.target.calories).toLocaleString('en-GB')} kcal</span>}
          <ChevronRight aria-hidden className="size-4 shrink-0" style={{ color: 'var(--text-dim)' }} />
        </button>
      ) : (
        // No body metrics means no target to explain — and a Target row with
        // a blank number reads as a loading bug, not as a deliberate absence.
        <MissingBodyMetricsNotice profile={profile} />
      )}
      </>)}

      {/* Everything that used to be in the scroll, unchanged in behaviour and
          moved bodily into one sheet: the derivation strip, the water target,
          the split control, the dynamic week table and the method picker. */}
      <Dialog open={howItsSetOpen} onOpenChange={setHowItsSetOpen}>
        <DialogContent className="max-h-[85vh] sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">How your targets are set</DialogTitle>
          </DialogHeader>

          {/* THE SHEET, REDRAWN (25 Nov 2026, his "doesn't fit the page ... doesn't fit the aesthetics"): the day's
              target first, how it is worked out under it in plain words, then the split and the water target, each a
              section under a label. The day-by-day "Dynamic CSCS" method and its weekly table are gone (his ruling the
              same day, "Take it out"): one set of numbers, every day. */}
          {derivation && (
            <section data-testid="targets-derivation">
              <p className="ds-label">Your daily target</p>
              <p className="mt-1.5 flex items-baseline gap-1.5">
                <span className="tabular-mono text-[2rem] font-bold leading-none tracking-[-.03em] text-primary-text glow-mint" data-testid="targets-kcal">{derivation.target.calories.toLocaleString('en-GB')}</span>
                <span className="text-[0.875rem] text-muted-foreground">kcal a day</span>
              </p>
              <div className="mt-3">
                {[
                  { label: 'Resting burn', value: derivation.bmr.toLocaleString('en-GB'), testid: 'targets-bmr' },
                  { label: 'With your activity', value: derivation.tdee.toLocaleString('en-GB'), testid: 'targets-tdee' },
                  { label: derivation.surplusLabel, value: `${derivation.surplusKcal > 0 ? '+' : derivation.surplusKcal < 0 ? '−' : ''}${Math.abs(derivation.surplusKcal).toLocaleString('en-GB')}`, testid: 'targets-adjust' },
                ].map(r => (
                  <div key={r.testid} className="flex min-h-[40px] items-center gap-2.5" style={{ borderTop: '1px solid var(--hairline)' }}>
                    <span className="flex-1 text-[0.875rem]">{r.label}</span>
                    <span className="tabular-mono text-[0.875rem] font-bold" data-testid={r.testid}>{r.value}</span>
                    <span className="w-9 text-[0.75rem] text-muted-foreground">kcal</span>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[0.75rem] leading-normal text-muted-foreground" data-testid="targets-from">
                {derivation.splitApplies
                  ? `From ${effectiveProfile.weight_kg} kg, ${effectiveProfile.height_cm} cm, ${effectiveProfile.age} years · protein ${derivation.split.proteinPerKg.toFixed(1)} g/kg · fat ${Math.round(derivation.split.fatPercent * 100)}% · carbs the rest.`
                  : `From ${effectiveProfile.weight_kg} kg, ${effectiveProfile.height_cm} cm, ${effectiveProfile.age} years · a fixed 20% protein / 25% fat / 55% carb split for conditioning goals.`}
              </p>
              {derivation.splitApplies && effectiveProfile.weight_kg != null && derivation.referenceWeightKg < effectiveProfile.weight_kg && (
                <p data-testid="reference-weight-note" className="mt-1.5 text-[0.75rem] leading-normal text-muted-foreground">{referenceWeightLine(derivation.referenceWeightKg)}</p>
              )}
              {/* WHERE A FAT-LOSS TARGET WAS HELD (11 Dec 2026, rulebook N1/N3): a floor said plainly, else the pace it aims at. */}
              {targetFloorLine(derivation.floor, effectiveProfile.gender as 'male' | 'female' | undefined, derivation.aimedRatePerWeek, effectiveProfile.weight_kg) && (
                <p data-testid="targets-floor" data-floor={derivation.floor?.kind ?? 'none'} className="mt-1.5 text-[0.75rem] leading-normal text-muted-foreground">{targetFloorLine(derivation.floor, effectiveProfile.gender as 'male' | 'female' | undefined, derivation.aimedRatePerWeek, effectiveProfile.weight_kg)}</p>
              )}
              {derivation.trimKcal !== 0 && !derivation.onBreak && (
                <p data-testid="targets-trim" className="mt-1.5 text-[0.75rem] leading-normal text-muted-foreground">{derivation.trimKcal > 0 ? `Includes a ${derivation.trimKcal} kcal trim you said yes to after your weight held steady.` : `Includes ${-derivation.trimKcal} kcal added back after your weight came off faster than 1% a week.`}</p>
              )}
              {/* ANOTHER SPORT'S FUEL, said where the number is explained (7 Nov 2026). */}
              {effectiveProfile.weight_kg && sportFuelNote(effectiveProfile, effectiveProfile.weight_kg) && (
                <p data-testid="sport-fuel-note" className="mt-1.5 text-[0.75rem] leading-normal text-muted-foreground">{sportFuelNote(effectiveProfile, effectiveProfile.weight_kg)}</p>
              )}
            </section>
          )}

          {/* The split control edits protein-per-KG and shows the resulting
              grams — both meaningless without a bodyweight, and a 0 here
              would render "0 g protein" all over again. Hidden entirely
              rather than shown with a stand-in; derivation is non-null
              exactly when the weight exists, so the assertion is safe. */}
          {derivation && (
            <MacroSplitCard
              profile={profile}
              effectiveWeightKg={nutritionReferenceWeightKg(effectiveProfile.weight_kg!, effectiveProfile.height_cm)}
              calorieTarget={derivation.target.calories}
              applies={profile.fitness_goal !== 'conditioning'}
              disabledReason="Not used for the conditioning goal, which has its own fixed 20% protein / 25% fat / 55% carb split."
              onChange={patch => onMacroSplitChange?.(patch)}
              isGeneratingMeals={isGeneratingMeals}
              onRegenerateAllMeals={onRegenerateAllMeals}
            />
          )}

          {/* THE WATER TARGET STAYS ON THIS TAB even though the quick-adds
              left it: Home logs the day, Nutrition sets what the day is
              measured against. Same editor, same optimistic-then-put-back
              failure handling it had in the scroll. */}
          <section className="border-t border-[color:var(--hairline)] pt-4">
            <div className="flex min-h-11 items-center justify-between gap-3">
              <p className="ds-label">Water target</p>
              {editingWaterTarget ? (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    value={waterTargetInput}
                    onChange={e => { setWaterTargetInput(e.target.value); setWaterTargetRangeError(null) }}
                    className="h-11 w-24 rounded-xl border border-border bg-[color:var(--surface-deep)] px-2 text-right tabular-mono text-[0.875rem]"
                    aria-label="Daily water target in millilitres"
                  />
                  <Button size="sm" className="min-h-11" onClick={() => void handleSaveWaterTarget()}>Save</Button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => { setWaterTargetInput(String(waterTarget)); setEditingWaterTarget(true) }}
                  className="hit-slop-44 text-[0.875rem]"
                >
                  <span className="tabular-mono font-bold">{waterTarget.toLocaleString('en-GB')}</span> ml <span className="ml-1 font-semibold text-primary-text">Edit</span>
                </button>
              )}
            </div>
            {waterTargetRangeError && (
              <p role="alert" ref={el => el?.scrollIntoView({ block: 'nearest' })} className="mt-2 text-[0.8125rem] text-text-secondary" data-testid="water-target-range">{waterTargetRangeError}</p>
            )}
          </section>
        </DialogContent>
      </Dialog>
    </div>
  )
}

// ---------------------------------------------------------------------------
// The one-page Nutrition blocks (design 5c·6, 17 Oct 2026).
// ---------------------------------------------------------------------------

/**
 * ONE ROW OF THE RINGS CARD (3d, 11 Nov 2026): 40px with a hairline above — a 10px swatch, the ring's name, eaten /
 * target in mono (eaten bold), and what is left or over on the right. Kcal has no unit (the name says it), the macros
 * grams, water litres. No target: a dash, and nothing left to say.
 */
function RingRow({ k, eaten, target, unit, litresOf, celebrate, testids }: {
  k: RingKey
  eaten: number
  target: number | null | undefined
  unit: '' | 'g' | 'L'
  /** The values are millilitres, shown as litres. */
  litresOf?: boolean
  celebrate?: boolean
  testids?: { eaten: string; target: string }
}) {
  const show = (v: number) => (litresOf ? litres(v) : Math.round(v).toLocaleString('en-GB'))
  const hasTarget = target != null && target > 0
  // Worked out from the numbers SHOWN, so the line adds up: "23 / 160g" and "138g left" did not (22 Dec 2026).
  const left = hasTarget ? (litresOf ? leftOrOverLitres(target, eaten) : leftOrOverLabel(target, eaten, unit).text) : null
  return (
    <div className="relative flex min-h-[40px] items-center gap-2.5" style={{ borderTop: '1px solid var(--hairline)' }} data-ring-key-row={k}>
      <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ background: RING_COLOR[k] }} />
      <span className="w-[4.25rem] shrink-0 text-[0.875rem] font-semibold">{RING_LABEL[k]}</span>
      <span className="tabular-mono flex-1 text-right text-[0.875rem]">
        <span className="font-bold" data-testid={testids?.eaten}>{show(eaten)}</span>
        <span className="text-muted-foreground"> / <span data-testid={testids?.target}>{hasTarget ? show(target) : '—'}</span>{hasTarget ? unit : ''}</span>
      </span>
      <span className="w-[4.75rem] shrink-0 text-right text-[0.75rem] text-text-tertiary" data-ring-left={k}>{left ?? ''}</span>
      {celebrate && (
        <svg aria-hidden width="48" height="16" viewBox="0 0 48 16" className="pointer-events-none absolute -top-1 right-0 overflow-visible">
          {SPARKLES.map(sp => (
            <path key={sp.delayMs} className="ds-sparkle" d={starPath(sp.x, sp.y, sp.size)} fill={RING_COLOR[k]}
              style={{ animationDelay: `${sp.delayMs}ms`, filter: `drop-shadow(0 0 3px ${RING_COLOR[k]})` }} />
          ))}
        </svg>
      )}
    </div>
  )
}

/** Water's "1.25L left" (or "0.25L over"): the phrasebook's left-or-over, in litres rather than whole numbers. */
function leftOrOverLitres(targetMl: number, ml: number): string {
  const d = Math.round(targetMl / 10) * 10 - Math.round(ml / 10) * 10
  return d < 0 ? `${litres(-d)}L over` : `${litres(d)}L left`
}
