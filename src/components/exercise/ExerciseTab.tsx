import { GpHoldCard } from '@/components/GpHold'
import { onEasyWalks } from '@/lib/gp-hold'
import { FailedCardioNotice } from '@/components/exercise/FailedCardioNotice'
import { forWeek } from '@/lib/edit-week'
import { banLoses } from '@/lib/screen-ban'
import { TOUR_ABOUT_TABS, useTourExercise, useTourStage } from '@/lib/tour-stage'
import { blockSwapEnd, blockSwapEndsOn, lastDayOfBlock } from '@/lib/block-swap-until'
import { getAppNow, getLocalDateString } from '@/lib/dev-clock'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { whyInYourPlan } from '@/lib/why-in-plan'
import { getExerciseEntry, dayLiftPatterns } from '@/lib/exercise-db'
import { lazyWithReload } from '@/lib/chunk-reload'
import { useAppRoute, programHash } from '@/lib/app-route'
import { useActiveSession } from '@/hooks/useActiveSession'
import { PlateCalculator } from '@/components/PlateCalculator'
import { isDevAccount } from '@/lib/dev-clock'
import { TodayPanel } from './TodayPanel'
// LAZY, like the remove sheet beside it. A dialog nobody has opened has no
// business in the bundle that renders the first screen — and with its reason
// step it had grown enough for test:bundle to say so (915 -> 922 kB). Measured
// rather than assumed: this is what took it back under.
import { lazy, Suspense } from 'react'
// Session history is fetched when first opened (29 Nov 2026: the app chunk was at its budget).
const SessionHistoryDialog = lazyWithReload(() => import('@/components/exercise/SessionHistoryDialog').then(m => ({ default: m.SessionHistoryDialog })))
import type { SwapTarget } from './SwapDialog'
// THE FULL PROGRAM LOADS WHEN IT IS OPENED (3 Dec 2026, the bundle budget): it is one tap from today, never the first paint.
const ProgramBrowse = lazyWithReload(() => import('./ProgramBrowse').then(m => ({ default: m.ProgramBrowse })))
// The testing tools: drawn for a developer's own account alone, so nobody else fetches them (25 Dec 2026, 14 kB off the app chunk).
const DevTestPanel = lazyWithReload(() => import('@/components/DevTestPanel').then(m => ({ default: m.DevTestPanel })))
const SwapDialog = lazyWithReload(() => import('./SwapDialog').then(m => ({ default: m.SwapDialog })))
const RemoveExerciseSheet = lazyWithReload(() => import('./RemoveExerciseSheet').then(m => ({ default: m.RemoveExerciseSheet })))
const BanExerciseSheet = lazyWithReload(() => import('./BanExerciseSheet').then(m => ({ default: m.BanExerciseSheet })))
const SmartBlockOffer = lazyWithReload(() => import('./SmartBlockOffer').then(m => ({ default: m.SmartBlockOffer })))
const DesignerSwapNotice = lazyWithReload(() => import('./DesignerSwapNotice').then(m => ({ default: m.DesignerSwapNotice })))
import { hasDesignerSwapNotice, DESIGNER_SWAP_NOTICE_EVENT } from '@/lib/designer-swap-notice-key'
const PlanUpdateLine = lazyWithReload(() => import('./PlanUpdateLine').then(m => ({ default: m.PlanUpdateLine })))
const ReforecastLine = lazyWithReload(() => import('./ReforecastLine').then(m => ({ default: m.ReforecastLine })))
import { ExerciseDetailDialog, type ExerciseDetailTab } from './ExerciseDetailDialog'
import type { ExerciseEntry } from '@/lib/exercise-db'
import { readsOnce, startsAtAfter } from '@/lib/start-weight'
import type { CardWeightsReads } from '@/lib/todays-card-weights'
import { swapExerciseInMesocycle, type SwapScope } from '@/lib/mesocycle-edit'
import { removeExerciseFromSession, moveExerciseInSession, warmUpNowAfterWork, type SessionEditResult } from '@/lib/session-edit'
import { sayDayIn } from '@/lib/session-ref'
import { saveScreenSessionEdit } from '@/lib/screen-session-save'
import { rowNow } from '@/lib/plan-live'
import { screenEditText } from '@/lib/screen-edit-undo'
import { describeEditImpact } from '@/lib/session-balance-cost'
import type { ReasonAnswer } from './EditReasonStep'
import type { WorkoutDay, MesocycleWeek, UserProfile } from '@/lib/types'
import { loadPlanEditContext } from '@/lib/plan-edit-context'
import type { PlanAdaptationRow } from '@/lib/plan-adaptations-store'
import type { RampFinishFacts } from '@/lib/calibration-anchor'
import { ActiveAdaptationLines } from './ActiveAdaptationLines'
import { ScreenEditUndoLine } from './ScreenEditUndoLine'
import { TAB_BAR_HEIGHT_PX } from '@/components/BottomTabBar'

// ---------------------------------------------------------------------------
// LAYOUT-DESIGN.md §5.1 — the view switcher: 'today' (TodayPanel, the
// headline change) vs 'program' (the legacy ExercisePlan, now a read-only
// browse stand-in — §2.4/§7.3). Owns the one swap dialog and the plate
// calculator, shared across today/peek so neither view duplicates them.
// ---------------------------------------------------------------------------

interface ExerciseTabProps {
  plan: WorkoutDay[]
  /** The plan as stored: what every edit here is made to. */
  mesocycle?: MesocycleWeek[]
  /** The plan as it is drawn, where that differs (rest from her due date, due-date-rest.ts): looked at, never edited or saved. */
  shownPlan?: MesocycleWeek[]
  exclusions: string[]
  /** Soft likes/dislikes — reorders the swap list, removes nothing. */
  softExercisePreferences?: { liked: string[]; disliked: string[] }
  /**
   * The profile a POOL is built from — the saved one plus anything temporarily
   * being eased off (effective-constraints.ts). Read by the swap list, add,
   * the session rebuild and the warm-up. Never saved.
   */
  profile?: UserProfile
  /** The profile as SAVED. Anything here that writes the profile uses this one. */
  storedProfile?: UserProfile
  /** Temporary changes running now — drawn as a line above today's session. */
  activeAdaptations?: PlanAdaptationRow[]
  /** The ease-off read behind `profile` landed (the lead's re-review of f88f3f0, item 2). Absent or false: not known, so a
   *  calibration ramp stands down and Finish re-anchors no block. */
  adaptationsKnown?: boolean
  endingAdaptationId?: string | null
  onEndAdaptation?: (id: string) => Promise<string | null>
  /** Fired when a row here starts a temporary change, so App re-reads them. */
  onAdaptationsChanged?: (added?: PlanAdaptationRow) => void
  profileId?: string
  /** Fired when steps are logged HERE, so the chat tab (which never unmounts) re-reads them. */
  planCreatedAt?: string
  devOverrideWeek?: number | null
  devOverrideDay?: string | null
  devBypassLocks?: boolean
  onSwapExercise: (weekNumber: number, dayName: string, exIndex: number, newExercise: ExerciseEntry, scope: SwapScope) => void | Promise<void>
  /** The WRITE behind a ban. Called only from the confirm sheet this tab owns — never straight from a menu item (M10). */
  onBanExercise: (exerciseName: string) => Promise<import('@/lib/screen-ban').BanOutcome | void> | void
  /** The second-sport volume toggle on the workout card rewrites the plan from the live week; these carry the result into App state. */
  onMesocycleUpdated?: (mesocycle: MesocycleWeek[]) => void
  onProfileChanged?: (patch: Partial<UserProfile>) => void
  onDevOverrideWeekChange: (week: number | null) => void
  onDevOverrideDayChange: (day: string | null) => void
  onDevBypassLocksChange: (bypass: boolean) => void
  onLogsSeeded: () => void
  /** App's logsVersion — the week strip and today's panel re-read when the chat writes a move, a swap or a rest day. */
  logsVersion?: number
  /** Fired when THIS tab changes a day (clearing a move from the moved-day card), so Home and the chat re-read. */
  onLogsUpdated?: () => void
  /** Fired when a session with logged sets closes — App re-anchors the printed program from a calibration week. */
  onCalibrationSessionFinished?: (args: { date: string; dayName: string; day: RampFinishFacts }) => void
  /** Start the plan again from week 1 after a very long break (layoff.ts). Resolves to a sentence on failure, null on success. */
  onRestartPlan?: () => Promise<string | null>
  /** Pause or resume the plan (his "Add a pause"); null when done. */
  onPlanPause?: (pause: boolean) => Promise<string | null>
  onFirstSessionLifts?: (patch: Partial<UserProfile>) => Promise<string | null>
  /** The one kit controller (kit-change.ts), so "I haven't got the kit" can change the kit for good (H34). */
  kitController?: import('@/lib/kit-change').KitController | null
  /** "Update my plan to the latest version" (plan-update.ts): App's one controller, shared with Profile and the coach. */
  planUpdate?: import('@/lib/plan-version').PlanUpdateController | null
  /** The weeks ahead re-forecast from his log (reforecast.ts): its one line, and its Undo. */
  reforecastLine?: import('./ReforecastLine').ReforecastLineState | null
  onReforecastUndo?: () => Promise<{ ok: boolean; text: string }>
  /** Smarter blocks (smart-blocks-controller.ts): the one offer, if any; the same controller the coach is given. */
  smartBlocks?: import('@/lib/smart-blocks-controller').SmartBlockController | null
  /** Walks he was given while waiting for a GP are still ahead (gp-walks.ts). */
  gpWalksAhead?: boolean
  /** The readiness check-in (readiness-controller.ts): the same controller the coach is given. */
  readiness?: import('@/lib/readiness-controller').ReadinessController | null
}

export function ExerciseTab({
  plan,
  mesocycle,
  shownPlan = mesocycle,
  exclusions,
  softExercisePreferences,
  profile,
  storedProfile,
  activeAdaptations,
  adaptationsKnown = false,
  endingAdaptationId,
  onEndAdaptation,
  onAdaptationsChanged,
  profileId,
  planCreatedAt,
  devOverrideWeek,
  devOverrideDay,
  devBypassLocks,
  onSwapExercise,
  onBanExercise,
  onMesocycleUpdated,
  onProfileChanged,
  onDevOverrideWeekChange,
  onDevOverrideDayChange,
  onDevBypassLocksChange,
  onLogsSeeded,
  logsVersion,
  onLogsUpdated,
  onCalibrationSessionFinished,
  onRestartPlan,
  onPlanPause,
  onFirstSessionLifts,
  kitController = null,
  planUpdate = null,
  reforecastLine = null,
  onReforecastUndo,
  smartBlocks = null,
  gpWalksAhead = false,
  readiness = null,
}: ExerciseTabProps) {
  const { route } = useAppRoute()
  const { liveWeek } = useActiveSession()
  const isProgramView = route.kind === 'program'

  const [swapTarget, setSwapTarget] = useState<SwapTarget | null>(null)
  // A weekly workout's day given back to the plan (H6, 3b): the notice loads only when there is one to say.
  const [swapNotice, setSwapNotice] = useState(() => hasDesignerSwapNotice(profileId))
  useEffect(() => {
    setSwapNotice(hasDesignerSwapNotice(profileId))
    const on = () => setSwapNotice(hasDesignerSwapNotice(profileId))
    window.addEventListener(DESIGNER_SWAP_NOTICE_EVENT, on)
    return () => window.removeEventListener(DESIGNER_SWAP_NOTICE_EVENT, on)
  }, [profileId])
  // The day the swap is on, read off the plan: its lifts' patterns decide which warm-ups suit it (dayLiftPatterns).
  const swapDayPatterns = useMemo(() => {
    if (!swapTarget || !mesocycle) return undefined
    const week = mesocycle.find(w => w.week_number === (swapTarget.weekNumber ?? liveWeek))
    const day = week?.days.find(d => d.day === swapTarget.dayName)
    return day ? dayLiftPatterns(day.exercises.map(e => e.name)) : undefined
  }, [swapTarget, mesocycle, liveWeek])
  // The swap list reads the week the swap is in: the versions he does by now, and what her weeks rule out (edit-week.ts).
  const swapProfile = useMemo(() => profile && forWeek(profile, mesocycle?.find(w => w.week_number === (swapTarget?.weekNumber ?? liveWeek)), planCreatedAt),
    [profile, mesocycle, swapTarget, liveWeek, planCreatedAt])
  // THE KIT, FOR GOOD (H34): the SAVED profile's kit, through the one controller Profile's ticks use.
  const kit = kitController && storedProfile ? { profile: storedProfile, controller: kitController } : null
  // WHEN "REST OF BLOCK" ENDS, said on the swap (runs 3-4, M40b; her 10 Oct
  // ruling "Keep to the block, say it").
  const todayStr = getLocalDateString(getAppNow(profile?.id))
  // ...and the day IT stops, which is earlier when the plan rotates this slot's exercise inside the block (QA walk,
  // 10 Nov 2026): the same weeks the swap writes (blockSwapWeeks).
  const swapBlockEnd = swapTarget
    ? blockSwapEnd(mesocycle ?? [], swapTarget.weekNumber ?? liveWeek, planCreatedAt, swapTarget.dayName, swapTarget.exIndex)
    : null
  const swapBlockEndsOn = swapBlockEnd?.date ?? blockSwapEndsOn(mesocycle ?? [], swapTarget?.weekNumber ?? liveWeek, planCreatedAt)
  // EVERY BAN ON THIS TAB GOES THROUGH ONE QUESTION (M10, 9 Oct 2026). Today's
  // card, a peeked day and the programme view each called the write directly
  // from a menu item; they now all hand a NAME to this, which opens the
  // confirm sheet. The write is reachable from the sheet's own button only.
  // "I don't like it" on the swap dialog and the take-out sheet lands here
  // too (M27) — the design has always said that answer keeps the exercise out
  // for good, and until now no screen did.
  const [banTarget, setBanTarget] = useState<string | null>(null)
  const requestBan = (exerciseName: string) => { setBanTarget(exerciseName) }
  // TAKE OUT AND MOVE FROM THE FULL PROGRAM (device test, 29 Nov 2026, W6), through the same edits and the same save
  // today's card uses (session-edit, screen-session-save), with the program view's own Undo line.
  const [programRemove, setProgramRemove] = useState<{ weekNumber: number; dayName: string; sayDay: string; exIndex: number; exerciseName: string; past: boolean } | null>(null)
  const [programEditError, setProgramEditError] = useState<string | null>(null)
  // Said as the day the program LISTS it under (a session moved there is another weekday's row): sayDayIn.
  const saveProgramEdit = async (edit: (plan: MesocycleWeek[]) => SessionEditResult, weekNumber: number, scope: SwapScope, undoText: string, day: { planDayName: string; sayDay: string }, undoNote?: string | null): Promise<string | null> => {
    if (!profileId || !mesocycle) return 'No plan to edit.'
    const said = await saveScreenSessionEdit({ profileId, before: mesocycle, edit, weekNumber, scope, undoText: sayDayIn(undoText, day) ?? undoText, undoNote: sayDayIn(undoNote ?? null, day), onMesocycleUpdated })
    if (!said) onLogsUpdated?.()
    return sayDayIn(said, day)
  }
  const programExerciseName = (weekNumber: number, dayName: string, exIndex: number) =>
    mesocycle?.find(w => w.week_number === weekNumber)?.days.find(d => d.day === dayName)?.exercises[exIndex]?.name ?? 'that exercise'
  const moveProgramExercise = async (t: { weekNumber: number; dayName: string; sayDay: string; exIndex: number; direction: -1 | 1 }) => {
    if (!profile || !mesocycle) return
    const move = (plan: MesocycleWeek[]) => { const at = rowNow(mesocycle, plan, t.weekNumber, t.dayName, t.exIndex); return moveExerciseInSession({ mesocycle: plan, profile, weekNumber: t.weekNumber, dayName: t.dayName, fromIndex: at, toIndex: at + t.direction, scope: 'today' }) }
    const moved = move(mesocycle)
    // A MOVE THAT LEAVES THE WARM-UP MOVE BEHIND THE WORK SAYS SO, as on today's card (session-edit warmUpNowAfterWork).
    const dayIn = (m: MesocycleWeek[]) => m.find(w => w.week_number === t.weekNumber)?.days.find(d => d.day === t.dayName)?.exercises ?? []
    const late = moved.changed ? warmUpNowAfterWork(dayIn(mesocycle), dayIn(moved.mesocycle)) : null
    setProgramEditError(await saveProgramEdit(move, t.weekNumber, 'today', screenEditText('reorder', programExerciseName(t.weekNumber, t.dayName, t.exIndex), t.direction < 0 ? 'earlier' : 'later'), { planDayName: t.dayName, sayDay: t.sayDay }, late))
  }
  const dropProgramExercise = async (scope: SwapScope): Promise<string | null> => {
    if (!profile || !mesocycle || !programRemove) return 'No plan to edit.'
    const { weekNumber, dayName, exIndex } = programRemove
    return saveProgramEdit(plan => removeExerciseFromSession({ mesocycle: plan, profile, weekNumber, dayName, exIndex: rowNow(mesocycle, plan, weekNumber, dayName, exIndex), scope }), weekNumber, scope, screenEditText('remove', programExerciseName(weekNumber, dayName, exIndex)), { planDayName: dayName, sayDay: programRemove.sayDay })
  }
  const programRemoveCost = (scope: SwapScope): { cost: string | null; balancing: string | null } => {
    if (!profile || !mesocycle || !programRemove) return { cost: null, balancing: null }
    const { weekNumber, dayName, exIndex } = programRemove
    const result = removeExerciseFromSession({ mesocycle, profile, weekNumber, dayName, exIndex, scope })
    if (!result.changed) return { cost: null, balancing: null }
    const impact = describeEditImpact(mesocycle.find(w => w.week_number === weekNumber), result.mesocycle.find(w => w.week_number === weekNumber), dayName)
    const day = { planDayName: dayName, sayDay: programRemove.sayDay }
    return { cost: sayDayIn([result.note ?? null, impact.cost].filter(Boolean).join(' ') || null, day), balancing: sayDayIn(impact.balancing, day) }
  }
  const [plateCalcOpen, setPlateCalcOpen] = useState(false)
  const [plateCalcWeight, setPlateCalcWeight] = useState(0)
  // ONE TARGET, ONE DIALOG, THREE TABS. There were two dialogs about one
  // exercise until 5 Sep 2026 — technique in one, chart/PRs/sessions in
  // another — reached from two menu items that never knew about each other.
  // They are merged now, so both menu items set this and only the `tab`
  // differs: "How to do it" lands on How to, "History"/"Past sessions" on
  // History. Keeping two states would have kept the split alive underneath.
  const [detailTarget, setDetailTarget] = useState<
    { exerciseName: string; exerciseId?: string; tab: ExerciseDetailTab } | null
  >(null)
  const [sessionHistoryOpen, setSessionHistoryOpen] = useState(false)
  // Kept mounted once opened, so it closes with its own animation.
  const [historyMounted, setHistoryMounted] = useState(false)
  useEffect(() => { if (sessionHistoryOpen) setHistoryMounted(true) }, [sessionHistoryOpen])
  // THE TOUR'S ABOUT STOPS OPEN THE SHEET (his request 22 Nov 2026: "show the about exercise tab, and everything in
  // it"): the main lift's sheet, on the tab each stop describes (tour-stage.ts). A sheet he opened himself comes first.
  const tourStage = useTourStage()
  const tourExercise = useTourExercise()
  const tourTab = tourStage ? TOUR_ABOUT_TABS[tourStage] : undefined
  const detailShown = detailTarget ?? (tourTab && tourExercise ? { exerciseName: tourExercise, exerciseId: null, tab: tourTab } : null)
  // WHY IT'S IN HIS PLAN (why-in-plan.ts): read off the slot this week holds and his own profile, never the catalogue
  // note on its own. The same exercise all block (his 16 Nov ruling), so the live week's slot is the one he opened.
  const detailWhy = useMemo(() => {
    const name = detailShown?.exerciseName
    const entry = name ? getExerciseEntry(name) : undefined
    if (!entry) return null
    const weeks = mesocycle ?? []
    const slot = [weeks.find(w => w.week_number === liveWeek), ...weeks].flatMap(w => w?.days ?? []).flatMap(d => d.exercises).find(e => e.name === name)
    return whyInYourPlan(entry, slot, profile)
  }, [detailShown?.exerciseName, mesocycle, liveWeek, profile])

  // THIS WEEK'S CLIPS ON THE PHONE BEFORE THE GYM (2 Jan 2027): today's first, then the rest of the week, fetched quietly a
  // few seconds after the tab opens and again when a signal comes back. What is held is never fetched twice
  // (exercise-demos.ts), and a phone saving data is left alone.
  const onThisTab = isProgramView || (route.kind === 'tab' && route.tab === 'exercise')
  const weekNames = useMemo(() => {
    const days = (shownPlan ?? []).find(w => w.week_number === liveWeek)?.days ?? plan
    const today = new Date(`${todayStr}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' }).toLowerCase()
    const first = days.filter(d => d.day.toLowerCase() === today)
    return [...first, ...days.filter(d => !first.includes(d))].flatMap(d => d.exercises.map(e => e.name)).join('|')
  }, [shownPlan, plan, liveWeek, todayStr])
  useEffect(() => {
    if (!onThisTab || !profileId || !weekNames) return
    // The code for it comes at once, so a clip already held opens even if the signal goes in the next few seconds.
    const code = import('@/lib/exercise-demos').catch(() => null)
    const fetchThem = () => { void code.then(m => m?.keepDemos(weekNames.split('|'))) }
    const t = setTimeout(fetchThem, 4000)
    window.addEventListener('online', fetchThem)
    return () => { clearTimeout(t); window.removeEventListener('online', fetchThem) }
  }, [onThisTab, profileId, weekNames])

  const [plateCalcBar, setPlateCalcBar] = useState(20)
  const handleOpenPlateCalc = (weightKg: number, barKg = 20) => {
    setPlateCalcWeight(weightKg)
    setPlateCalcBar(barKg)
    setPlateCalcOpen(true)
  }

  // A swap opened from the program view carries the BROWSED week on its
  // target; today's rows set no week and land on the live one.
  const handleConfirmSwap = async (exIndex: number, dayName: string, newExercise: ExerciseEntry, scope: SwapScope) => {
    await onSwapExercise(swapTarget?.weekNumber ?? liveWeek, dayName, exIndex, newExercise, scope)
  }

  /**
   * WHAT A SWAP WOULD DO TO THE WEEK — run as a real trial, never modelled.
   *
   * swapExerciseInMesocycle carries the shared settling tail from 13 Sep 2026,
   * so trialling the actual call is the only honest way to know what the
   * balancing will change on other days. The same reason TodayPanel trials the
   * real removal rather than predicting it.
   *
   * TWO TRIALS, ONE PER CHOICE (gym dry run, 28 Nov 2026): a just-today swap
   * moves no other day, so the evening-out sentence ("I'll also trim...") is
   * the whole-block swap's alone, read off a whole-block trial and drawn under
   * that choice. The cost line is the just-today trial's: what one session
   * does to the week with nothing evened out. Both read the week in front of
   * the person; the block-wide scope does the same thing to each of its weeks.
   */
  const swapImpact = useCallback(async (candidate: ExerciseEntry) => {
    const nothing = { cost: null, balancing: null }
    if (!swapTarget || !profile || !mesocycle) return nothing
    const weekNumber = swapTarget.weekNumber ?? liveWeek
    const trial = (scope: SwapScope) => swapExerciseInMesocycle({
      mesocycle, profile, currentWeekNumber: weekNumber,
      dayName: swapTarget.dayName, exIndex: swapTarget.exIndex,
      newExercise: candidate, scope, planCreatedAt: planCreatedAt ?? profile.created_at,
    })
    const [today, block] = await Promise.all([trial('today'), trial('permanent')])
    const before = mesocycle.find(w => w.week_number === weekNumber)
    const impactOf = (after: MesocycleWeek[]) => describeEditImpact(before, after.find(w => w.week_number === weekNumber), swapTarget.dayName)
    return { cost: impactOf(today).cost, balancing: impactOf(block).balancing }
  }, [swapTarget, profile, mesocycle, liveWeek])

  /** THE WEIGHT HE WOULD START AT on an option in the list: the just-today swap itself, tried, and its row read back as the
   *  page will show it (start-weight.ts: today's through the card's own reader). */
  const swapReads = useRef({ key: '', reads: undefined as CardWeightsReads | undefined })
  const swapStartsAt = useCallback(async (candidate: ExerciseEntry): Promise<string | null> => {
    if (!swapTarget || !profile || !mesocycle) return null
    const weekNumber = swapTarget.weekNumber ?? liveWeek
    const after = await swapExerciseInMesocycle({
      mesocycle, profile, currentWeekNumber: weekNumber, dayName: swapTarget.dayName, exIndex: swapTarget.exIndex,
      newExercise: candidate, scope: 'today', planCreatedAt: planCreatedAt ?? profile.created_at,
    })
    const key = `${weekNumber}|${swapTarget.dayName}|${swapTarget.exIndex}|${swapTarget.exerciseName}`
    if (swapReads.current.key !== key) swapReads.current = { key, reads: readsOnce() }
    return startsAtAfter({
      after, weekNumber, dayName: swapTarget.dayName, sayDay: swapTarget.sayDay, exerciseName: candidate.name, profileId, profile,
      today: todayStr, liveWeek, planCreatedAt: planCreatedAt ?? profile.created_at, adaptationsKnown, reads: swapReads.current.reads,
    })
  }, [swapTarget, profile, profileId, mesocycle, liveWeek, planCreatedAt, todayStr, adaptationsKnown])

  // THE TWO APPLIERS LIVE IN A MODULE OF THEIR OWN, loaded on the tap.
  //
  // They need plan-adaptations, the adaptation executors and the adaptation
  // store. ChatAssistant needs the same code and is already its own chunk, so
  // reaching for it from HERE — a component in the main chunk — made Vite
  // hoist all of it into the bundle every person downloads before they see
  // anything: 915 -> 925 kB, and test:bundle caught it. Same shape as the
  // nutrition sheet a day earlier. Importing the module lazily keeps it in a
  // chunk of its own, fetched when somebody actually says something hurts.
  const applyInjury = useCallback(async (
    answer: Extract<ReasonAnswer, { type: 'injury' }>,
  ): Promise<string | null> => {
    // THE SAVED PROFILE, not the pool one: a lasting injury is written to the
    // profile from here, and a temporary one must never ride along with it.
    const saved = storedProfile ?? profile
    if (!saved || !mesocycle) return 'No plan to edit.'
    const { applyInjuryFromRow } = await import('@/lib/screen-adaptations')
    const r = await applyInjuryFromRow(saved, mesocycle, planCreatedAt, answer.hurt, answer.area, exclusions)
    if (r.mesocycle) onMesocycleUpdated?.(r.mesocycle)
    // Never listed twice (B8b): the noted save skips an area already on the list, and so does the mirror.
    if (r.addInjuryCode && !(saved.injuries ?? []).includes(r.addInjuryCode)) onProfileChanged?.({ injuries: [...(saved.injuries ?? []), r.addInjuryCode] })
    if (r.mesocycle) onAdaptationsChanged?.(r.adaptation)
    return r.message
  }, [storedProfile, profile, mesocycle, planCreatedAt, exclusions, onMesocycleUpdated, onProfileChanged, onAdaptationsChanged])

  const applyEquipment = useCallback(async (tier: string): Promise<string | null> => {
    const saved = storedProfile ?? profile
    if (!saved || !mesocycle) return 'No plan to edit.'
    const { applyEquipmentFromRow } = await import('@/lib/screen-adaptations')
    const r = await applyEquipmentFromRow(saved, mesocycle, planCreatedAt, tier, exclusions)
    if (r.mesocycle) { onMesocycleUpdated?.(r.mesocycle); onAdaptationsChanged?.(r.adaptation) }
    return r.message
  }, [storedProfile, profile, mesocycle, planCreatedAt, exclusions, onMesocycleUpdated, onAdaptationsChanged])

  /**
   * THE SWAP'S FOUR ANSWERS. Two of them are not swaps: "it hurts" is the
   * injury triage and "I haven't got the kit" rebuilds the week around what
   * they have. The other two — busy, don't like it — fall through to the
   * swap list the dialog already shows, because that IS the right answer to
   * both; what differs is the scope, which the list's own step asks next.
   */
  const handleSwapReason = useCallback(async (answer: ReasonAnswer): Promise<string | null> => {
    if (answer.type === 'injury') return applyInjury(answer)
    if (answer.type === 'equipment') return applyEquipment(answer.tier)
    return null
  }, [applyInjury, applyEquipment])

  // One sheet, rendered by whichever of the two views below is showing.
  const banSheet = banTarget ? (
    <Suspense fallback={null}>
      <BanExerciseSheet
        exerciseName={banTarget}
        mesocycle={mesocycle ?? []}
        loadGuard={name => loadPlanEditContext(profile ?? { id: profileId, injuries: [] }, mesocycle ?? [], planCreatedAt).then(c => c.banGuard(name))}
        loses={(name, guard) => (profile ? banLoses(mesocycle ?? [], name, profile, exclusions, guard, planCreatedAt) : null)}
        onConfirm={onBanExercise}
        onClose={() => setBanTarget(null)}
      />
    </Suspense>
  ) : null

  if (isProgramView) {
    // DevTestPanel mounts here — program surface, dev-gated — never above
    // the today hero (LAYOUT-DESIGN.md §2.4).
    return (
      <>
        {isDevAccount(profile ?? null) && (
          <Suspense fallback={null}><DevTestPanel
            profileId={profileId}
            mesocycle={mesocycle ?? []}
            exercisePlan={plan}
            overrideWeek={devOverrideWeek ?? null}
            overrideDay={devOverrideDay ?? null}
            devBypassLocks={!!devBypassLocks}
            onOverrideWeekChange={onDevOverrideWeekChange}
            onOverrideDayChange={onDevOverrideDayChange}
            onBypassLocksChange={onDevBypassLocksChange}
            onLogsSeeded={onLogsSeeded}
          /></Suspense>
        )}
        <Suspense fallback={null}><ProgramBrowse
          plan={plan}
          mesocycle={shownPlan}
          profileId={profileId}
          injuries={storedProfile?.injuries ?? profile?.injuries}
          poolProfile={profile}
          adaptationsKnown={adaptationsKnown}
          initialWeek={route.kind === 'program' ? route.week : undefined}
          planCreatedAt={planCreatedAt}
          // WIRED, not merely available. ExerciseTab has had logsVersion since
          // the week strip needed it and never passed it down, so the program
          // view could not learn about a move confirmed in chat while it was on
          // screen. Same prop, same signal, one more reader.
          refreshToken={logsVersion}
          onOpenSwap={setSwapTarget}
          onBanExercise={requestBan}
          onRemoveExercise={profileId && mesocycle ? t => { setProgramEditError(null); setProgramRemove(t) } : undefined}
          onMoveExercise={profileId && mesocycle ? t => void moveProgramExercise(t) : undefined}
          onOpenHistory={(id, name) => setDetailTarget({ exerciseName: name, exerciseId: id, tab: 'history' })}
          onOpenDetail={(name: string) => setDetailTarget({ exerciseName: name, tab: 'howto' })}
        /></Suspense>
        {programEditError && <p className="px-1 text-xs text-destructive" role="alert" data-testid="program-edit-error">{programEditError}</p>}
        <Suspense fallback={null}>
          <RemoveExerciseSheet
            target={programRemove ? { dayName: programRemove.sayDay, exIndex: programRemove.exIndex, exerciseName: programRemove.exerciseName, weekNumber: programRemove.weekNumber, noBlock: programRemove.past } : null}
            onClose={() => setProgramRemove(null)}
            onDrop={dropProgramExercise}
            onSwapInstead={() => { if (programRemove) setSwapTarget({ weekNumber: programRemove.weekNumber, dayName: programRemove.dayName, sayDay: programRemove.sayDay, exIndex: programRemove.exIndex, exerciseName: programRemove.exerciseName }); setProgramRemove(null) }}
            balanceCost={programRemoveCost}
            onDislike={() => { if (programRemove) requestBan(programRemove.exerciseName) }}
            kit={kit ?? undefined}
          />
        </Suspense>
        {/* A swap made from the program view gets the same Undo line as one made on today's card (QA walk T7). */}
        <ScreenEditUndoLine
          mesocycle={mesocycle}
          profileId={profileId}
          onMesocycleUpdated={onMesocycleUpdated}
          onPutBack={onLogsUpdated}
          bottom={`calc(${TAB_BAR_HEIGHT_PX}px + env(safe-area-inset-bottom) + 12px)`}
        />
        <Suspense fallback={null}><SwapDialog
          target={swapTarget}
          onClose={() => setSwapTarget(null)}
          profile={swapProfile}
          exclusions={exclusions}
          latestDate={lastDayOfBlock(mesocycle ?? [], swapTarget?.weekNumber ?? liveWeek, planCreatedAt)}
          softExercisePreferences={softExercisePreferences}
          onConfirm={handleConfirmSwap}
          impactFor={swapImpact}
          startsAt={swapStartsAt}
          dayPatterns={swapDayPatterns}
            onReason={handleSwapReason}
          onDislike={requestBan}
          blockEndsOn={swapBlockEndsOn}
          blockEndsWhy={swapBlockEnd?.why}
          today={todayStr}
          kit={kit}
        /></Suspense>
        {banSheet}
        <ExerciseDetailDialog
          open={!!detailShown}
          onOpenChange={open => { if (!open) setDetailTarget(null) }}
          exerciseName={detailShown?.exerciseName ?? null}
          exerciseId={detailShown?.exerciseId ?? null}
          profileId={profileId}
          initialTab={detailShown?.tab ?? 'summary'}
          why={detailWhy}
        />
      </>
    )
  }

  return (
    <>
      <TodayPanel
        // WHAT THE APP HAS TO SAY SITS UNDER THE PAGE'S TITLE (22 Dec 2026): above it, "You've missed 2 sessions" was an
        // unlabelled card before the screen had said what it was.
        gpCard={profile ? <GpHoldCard profile={profile} profileId={profileId} walksAhead={gpWalksAhead} /> : null}
        notices={(
          <>
          {/* A cardio log that failed to sync used to be invisible and
              unrecoverable — the store's retry/discard functions had no caller. */}
          <FailedCardioNotice />
          {/* A temporary change to the plan says so here for as long as it runs,
              with the way to end it (M25). The same component as Profile's. */}
          <ActiveAdaptationLines
            adaptations={activeAdaptations ?? []}
            profileId={profileId}
            endingId={endingAdaptationId}
            onEnd={onEndAdaptation}
            className="space-y-2"
          />
          {/* A quiet offer, only when the plan ahead was built by an older engine AND the trial shows a change. */}
          {/* Loaded only when there is something to show: an older plan, or an update still in its Undo window. */}
          {/* A weekly workout's day given back to the plan after a plan change, said once (H6, 3b; designer-swaps.ts). */}
          {swapNotice && (
            <Suspense fallback={null}>
              <DesignerSwapNotice profileId={profileId} />
            </Suspense>
          )}
          {/* SMARTER BLOCKS (his 15 Dec 2026 "Offer, one tap"): what the app saw and the one change, never applied unasked. */}
          {smartBlocks && !(profile && onEasyWalks(profile)) && (
            <Suspense fallback={null}>
              <SmartBlockOffer smartBlocks={smartBlocks} mesocycle={mesocycle} />
            </Suspense>
          )}
          {reforecastLine && onReforecastUndo && !(profile && onEasyWalks(profile)) && (
            <Suspense fallback={null}>
              <ReforecastLine line={reforecastLine} onUndo={onReforecastUndo} />
            </Suspense>
          )}
          {planUpdate && !(profile && onEasyWalks(profile)) && (planUpdate.outdated || planUpdate.canUndo()) && (
            <Suspense fallback={null}>
              <PlanUpdateLine planUpdate={planUpdate} mesocycle={mesocycle} profileId={profileId} />
            </Suspense>
          )}
          </>
        )}
        readiness={readiness}
        plan={plan}
        mesocycle={mesocycle}
        shownPlan={shownPlan}
        exclusions={exclusions}
        profile={profile}
        adaptationsKnown={adaptationsKnown}
        storedProfile={storedProfile}
        profileId={profileId}
        planCreatedAt={planCreatedAt}
        logsVersion={logsVersion}
        onLogsUpdated={onLogsUpdated}
        devOverrideDay={devOverrideDay}
        onOpenProgram={() => { window.location.hash = programHash(liveWeek) }}
        onOpenSwap={(dayName, exIndex, exerciseName, sayDay, weekNumber) => setSwapTarget({ dayName, sayDay, exIndex, exerciseName, ...(weekNumber != null ? { weekNumber } : {}) })}
          onInjury={applyInjury}
          onEquipment={applyEquipment}
        onBanExercise={requestBan}
        onMesocycleUpdated={onMesocycleUpdated}
        onProfileChanged={onProfileChanged}
        onOpenPlateCalc={handleOpenPlateCalc}
        onOpenHistory={(id, name) => setDetailTarget({ exerciseName: name, exerciseId: id, tab: 'history' })}
        onOpenDetail={(name: string) => setDetailTarget({ exerciseName: name, tab: 'howto' })}
        onOpenSessionHistory={() => setSessionHistoryOpen(true)}
        onCalibrationSessionFinished={onCalibrationSessionFinished}
        onRestartPlan={onRestartPlan}
        onPlanPause={onPlanPause}
        onFirstSessionLifts={onFirstSessionLifts}
        kit={kit}
      />
      <Suspense fallback={null}><SwapDialog
        target={swapTarget}
        onClose={() => setSwapTarget(null)}
        profile={swapProfile}
        exclusions={exclusions}
        latestDate={lastDayOfBlock(mesocycle ?? [], swapTarget?.weekNumber ?? liveWeek, planCreatedAt)}
        softExercisePreferences={softExercisePreferences}
        onConfirm={handleConfirmSwap}
        impactFor={swapImpact}
        startsAt={swapStartsAt}
        dayPatterns={swapDayPatterns}
            onReason={handleSwapReason}
        onDislike={requestBan}
        blockEndsOn={swapBlockEndsOn}
          blockEndsWhy={swapBlockEnd?.why}
        today={todayStr}
        kit={kit}
      /></Suspense>
      {banSheet}
      <PlateCalculator
        open={plateCalcOpen}
        onOpenChange={setPlateCalcOpen}
        initialWeight={plateCalcWeight}
        initialBarKg={plateCalcBar}
      />
      {/* MUST BE RENDERED IN THIS BRANCH TOO. It used to live only in the
          Full Program branch above, while this branch still passed
          onOpenDetail to TodayPanel — so on the session screen the "How to do
          it" menu item appeared, set detailTarget, and nothing was listening.
          A dead control, reported by Ashley from her phone on 3 Sep 2026.
          The two branches already duplicate SwapDialog; this follows that
          shape rather than restructuring the file. test:exercise-detail pins
          that BOTH branches render it. Now that one dialog serves technique
          AND history, forgetting it here would take out both at once. */}
      <ExerciseDetailDialog
        open={!!detailShown}
        onOpenChange={open => { if (!open) setDetailTarget(null) }}
        exerciseName={detailShown?.exerciseName ?? null}
        exerciseId={detailShown?.exerciseId ?? null}
        profileId={profileId}
        initialTab={detailShown?.tab ?? 'summary'}
        why={detailWhy}
      />
      {(sessionHistoryOpen || historyMounted) && <Suspense fallback={null}><SessionHistoryDialog
        open={sessionHistoryOpen}
        onOpenChange={setSessionHistoryOpen}
        profileId={profileId}
        mesocycle={shownPlan}
        planCreatedAt={planCreatedAt}
      /></Suspense>}
    </>
  )
}
