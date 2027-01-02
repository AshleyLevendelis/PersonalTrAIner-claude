import { gpHoldSay, onEasyWalks, waitsForGp } from '@/lib/gp-hold'
import { noteGpHold } from '@/lib/gp-hold-now'
import { classDayLiftLine } from '@/lib/hard-days'
import { forWeek } from '@/lib/edit-week'
import { latePregnancyHold } from '@/lib/late-pregnancy-hold'
import { onSessionFinishRequest, takeSessionFinishRequest } from '@/lib/session-finish-channel'
import { PAUSE_WORDS, isPausedOn, planPausedSince, pausedForDueDateOf, pausedCardOn } from '@/lib/plan-pause'
import { noteForProfile, isPregnant, lateInPregnancy, zonesBarred } from '@/lib/health-conditions'
import { LiveHeart } from '@/components/LiveHeart'
import { isStartingOut } from '@/lib/starting-out'
import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from 'react'
import { takeRequestedExerciseDate, tabHash } from '@/lib/app-route'
import { prescribedRepsHigh } from '@/lib/set-plausibility'
import { lazyWithReload } from '@/lib/chunk-reload'
import { dayShortOfPlan, sessionSetCount } from '@/lib/session-count'
import { ChevronRight, Clock, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { deleteSessionQuestion } from '@/lib/session-delete-words'
import { takeDayDeleteRequest, subscribeDayDeleteRequest } from '@/lib/day-delete-request'
import type { DeletedSession } from '@/lib/session-delete'
import { useWakeLock } from '@/hooks/useWakeLock'
import { useActiveSession, SESSION_CLOSE_SYNCED_EVENT, type ActiveSessionValue } from '@/hooks/useActiveSession'
import { useTrainingWeek } from '@/hooks/useTrainingWeek'
import { useDeadlineTick } from '@/hooks/useDeadlineTick'
import { exerciseCoachLine } from '@/lib/exercise-coach-line'
import { carriedWeightFor } from '@/lib/set-row'
import { isExternallyLoaded, splitLoadDisplay, plateStepKg, loadingMode, shownLoadSource } from '@/lib/load-prescription'
import { todaysCardWeights, liveRowExercise, isBodyweightRepLift, bodyweightAllowanceOf, addedOfferKey, easyStepKey, withEasySteps, readEasySteps, nextSessionLines, blockHoldNoteToday, type CardNote } from '@/lib/todays-card-weights'
import { planCalibrationAnchors, type RampFinishFacts } from '@/lib/calibration-anchor'
import { rampTodayOf, RAMP_NOT_KNOWN_TODAY, keepCardAnswer, keptCardAnswerFor, type RampToday, type KeptCardAnswer } from '@/lib/ramp-today'
import { liveWeekPlanOf, baseWeekLine } from '@/lib/plan-week'
import { summaryRowsOf, resolveTodaysWorkout } from '@/lib/session-review'
import { withTypesStoodDown, typesCtxOf } from '@/lib/workout-types'
import { groupExercises, isConditioningDay, mainLiftGroupIndex, resolveCalibrationAnchorIndex, computeSessionSummary, summaryAsItStands, normalizeWarmup, plannedSetProgress, formatRampSets, warmupAsDrawn, type ExerciseGroup } from '@/lib/session-derive'
import { restAfterSupersetSet } from '@/lib/superset-turn'
import { sessionNudge } from '@/lib/session-nudge'
import { TrainerNudge } from '@/components/TrainerNudge'
import { reconnectingLine } from '@/lib/coach-voice'
import { readCardioLogsForDate } from '@/lib/cardio-log-store'
import { cardioLine, splitActivity } from '@/lib/cardio-lines'
import { calibrationCueText } from './CalibrationCue'
import { rampCueFor } from '@/lib/calibration-ramp'
import { planDaysForDate } from '@/lib/plan-week'
import { readBorrowedDay, writeBorrowedDay, nextTrainingDay, subscribeBorrowedDay } from '@/lib/borrowed-day'
import { trainAnywayChoices } from '@/lib/train-today'
import { TOUR_PRACTICE_STOPS, TOUR_OPENS, setTourPracticeDay, useTourStage } from '@/lib/tour-stage'
import { computeSessionPRs } from '@/lib/pr-engine'
import { getExerciseId, getExerciseEntry } from '@/lib/exercise-db'
import { layoffStatus, easesWeights, NO_LAYOFF, type LayoffStatus } from '@/lib/layoff'
import { isWarmupRestLabel, restLiftName } from '@/lib/warmup-rest'
import { lastLiftLogged, liftNow, nextAfterSet, pairMembers, workIsDone, type RestNext, type SessionRow } from '@/lib/session-next'
import { getLastWorkingSessionDate } from '@/lib/set-log-store'
import { addDays, dayNameOf, markedDay } from '@/lib/session-move'
import { lastDayOfBlock } from '@/lib/block-swap-until'
import { restartStillOffered } from '@/lib/plan-restart'
import { shortDateOf } from '@/lib/day-labels'
import { layoffCardLine, easingBackLine, FIRST_BACK_LINE, layoffLiftNote, layoffRestartOffer } from '@/lib/coach-voice'
import { estimateDaySeconds, getSessionMaximumSeconds, getSessionMinimumSeconds, dayLengthParts, formatDayLength, isMovementPrepRow } from '@/lib/session-duration'
import { describeSessionShortfall } from '@/lib/session-shortfall'
import { effectiveRecoveryCapacity, volumeNotice, activityCountsAsLoad, countWorkingSets } from '@/lib/concurrent-activity'
import { generateMesocycle, setRandomSource, resetRandomSource } from '@/lib/exercise-plan'
import { seededRngFromKey } from '@/lib/seeded-random'
import { executeSecondSportVolume } from '@/lib/pending-action-executor'
import { loadPlanEditContext } from '@/lib/plan-edit-context'
import { getAppNow, getLocalDateString } from '@/lib/dev-clock'
import { BodyStage } from '@/components/BodyStage'
import { bodyFor } from '@/hooks/useBodyShapes'
import { TAB_BAR_HEIGHT_PX } from '@/components/BottomTabBar'
import { useBottomDockHeight } from '@/hooks/useBottomDockHeight'
import { ceilingToAskFor, saveStatedCeiling, declineStatedCeilings } from '@/lib/load-ceiling-prompt'
import { LoadCeilingPrompt } from './LoadCeilingPrompt'
import { WeekContextRow } from './WeekContextRow'
import { ExerciseWeekView } from './ExerciseWeekView'
import { ReadOnlyDayList } from './ReadOnlyDayList'
import { weekPhaseLine } from '@/lib/exercise-week'
import { weekRangeLabel } from '@/lib/nutrition-week'
import { PRIMARY_CTA_CLASS, PRIMARY_CTA_STYLE } from '@/components/OnePage'
import { PeekPanel, PeekWhatYouDid, PlannedActivityPeek } from './PeekPanel'
import { SectionLabel, sectionLabelFor } from './ExerciseLine'
import { WarmupSection } from './WarmupSection'
import { NextSetButton } from './NextSetButton'
import { ScreenEditUndoLine } from './ScreenEditUndoLine'
// DEFERRED, the same trade the two nutrition sheets took on 14 Sep: a sheet
// nobody has opened yet has no business in the chunk that has to arrive before
// the first pixel. It costs one extra chunk header in the total and takes its
// whole weight off first paint.
const ReadinessCheckin = lazyWithReload(() => import('./ReadinessCheckin').then(m => ({ default: m.ReadinessCheckin })))
const TightnessSheet = lazyWithReload(() => import('./TightnessSheet').then(m => ({ default: m.TightnessSheet })))
import type { TightnessAnswer } from './TightnessSheet'
import { tightnessWarmup, uncoveredNote } from '@/lib/tightness'
import { ExerciseRow } from './ExerciseRow'
import { SupersetGroup } from './SupersetGroup'
import { FinishSection } from './FinisherRow'
import { coolDownFor } from '@/lib/cool-down'
import { isScheduledDay, dayDetail, prescriptionLine } from '@/lib/activity-day'
import { AdditionalWorkSection } from './AdditionalWorkSection'
import { AddUnplannedWork } from './AddUnplannedWork'
import { ActiveCardio, OwnWorkoutDay, OwnWorkoutNow } from './OwnWorkoutDay'
import { useRecording } from '@/lib/recording-store'
import { RestDayCard, ActiveRecoveryCard, MovedDayCard, PeekRecoveryDay } from './RestDayCard'
import type { WhatHappenedTarget } from './WhatHappenedSheet'
import type { RemoveTarget } from './RemoveExerciseSheet'
import type { ReasonAnswer } from './EditReasonStep'
// NOT LAZY, DELIBERATELY — tried and measured 11 Sep 2026. Loading these two
// on demand saved nothing: ChatAssistant imports the same module statically
// for the coach's side of the same two operations, so the bundler keeps it in
// the main chunk either way, and the dynamic form only added an await between
// the tap and the sheet's cost line. The 13 kB is recorded in test:bundle.
import { warmUpNowAfterWork, removeExerciseFromSession, removeVerbFor, isAddedSession, removeAddedSession, deleteAddedSessionQuestion, moveExerciseInSession, addExerciseToSession, peerProgrammingFor, restDayAdditionNote, type SessionEditResult } from '@/lib/session-edit'
import { describeEditImpact } from '@/lib/session-balance-cost'
import { shortenOrFloor, mapTier, daysDroppedForRecovery, restDayForSeven } from '@/lib/exercise-plan'
import { rebuildDayAroundMainLift } from '@/lib/session-rebuild'
// The builder is FETCHED WHEN USED: only the marker and its sentence are drawn on
// every render, and they live in an import-free module (test:bundle, 20 Oct 2026).
import { describeKindToday, sessionKindsFor, kindTodayOf, type SessionKind } from '@/lib/session-kind-marker'
import type { SessionKindOffer, SessionKindPlan } from '@/lib/session-kind'
import { settleWeek } from '@/lib/settle-week'
import { readsOnce, startsAtAfter } from '@/lib/start-weight'
import type { CardWeightsReads } from '@/lib/todays-card-weights'
import { sessionRefFromCell, sessionRefForPlanDay, editTarget, sayDayIn, type SessionRef } from '@/lib/session-ref'
import { planLighterToday, undoLighterToday, type LighterPlan } from '@/lib/lighter-today'
import { saveScopedEdit } from '@/lib/mesocycle-persistence'
import { onLatestPlan, rowNow } from '@/lib/plan-live'
import { publishScreenEdit, currentScreenEditId, forgetScreenEdit, recordScreenEdit, screenEditText, undoScreenEdit, dayWayBack, saveWeeksFor, SCREEN_UNDO_WINDOW_MS, type ScreenEditRecord } from '@/lib/screen-edit-undo'
import { executeCardioSession } from '@/lib/pending-action-executor'
import { priceAddedLift, type SwapScope } from '@/lib/mesocycle-edit'
import type { ExerciseEntry } from '@/lib/exercise-db'
// Split out of the app chunk, like onboarding and the dev page: a dialog
// opened from a menu item, by a person who has something to explain about a
// day — not a screen every load pays for. test:bundle holds the budget.
const WhatHappenedSheet = lazyWithReload(() => import('./WhatHappenedSheet').then(m => ({ default: m.WhatHappenedSheet })))
const DoseSheet = lazyWithReload(() => import('./DoseSheet').then(m => ({ default: m.DoseSheet })))
const RemoveExerciseSheet = lazyWithReload(() => import('./RemoveExerciseSheet').then(m => ({ default: m.RemoveExerciseSheet })))
// Same bargain as the two above: a sheet reached from one button at the foot
// of the list, carrying the whole exercise catalogue's search with it.
const AddExerciseSheet = lazyWithReload(() => import('./AddExerciseSheet').then(m => ({ default: m.AddExerciseSheet })))
// PART OF THE SCREEN, NOT A FILE FETCHED ON THE TAP (10 Nov 2026, a gym with no signal): this is the one sheet between
// the Finish button and a session finished short, and 1.3 kB. A finish must never wait on the network.
import { FinishCheckSheet } from './FinishCheckSheet'
import { getActiveMesocycleWeek } from '@/lib/calculations'
import { setSessionMove, setMarkedMissed, setDeliberateRest, undoDayChange, writeDayChange, type DayChangeRows } from '@/lib/daily-tracking'
import { missedDayView, runItLabel } from '@/lib/missed-day'
import { readSessionSummary, saveSessionSummary } from '@/lib/session-summary-store'
import { SessionSummaryDialog, type SessionSummaryData } from './SessionSummaryDialog'
import { InsightBanner } from '@/components/ui/insight-banner'
import { FirstSessionLiftsCard } from './FirstSessionLiftsCard'
import { CircuitOffer } from './CircuitOffer'
import { describeDayGap, dayGapCanAddPress } from '@/lib/day-gap-note'
import { swappedWords } from '@/lib/week-glyphs'
import type { Exercise, WorkoutDay, MesocycleWeek, UserProfile, PlannedActivity } from '@/lib/types'
import type { LoadSource } from './LoadChip'
import { isPhoneApp } from '@/lib/steps-store'
import { watchCardioOf, withTodayChange, readTodayChange, subscribeTodayChange } from '@/lib/planned-rounds'
import { pendingWatchFinish, noteWatchFinish, watchFinishStep, waitingWatchSets, subscribeWatchSets, type WatchRow, type WatchDay } from '@/lib/watch-session'
import { loadOwnWorkouts, subscribeOwnWorkouts } from '@/lib/own-workout'
import { isPlanSet } from '@/lib/own-day'
import { ownPlans, subscribeOwnPlans } from '@/lib/own-workout-plans'
import { getActiveSessionRecord } from '@/lib/active-session-store'
import { setDumbbellRack } from '@/lib/dumbbell-rack'
// THE WATCH'S PART OF THIS TAB, downloaded only in the phone app (watch-session.ts says what it does).
// Ambient: nobody tapped for it, so a missing file draws nothing (and reloads onto a new version, as every part does).
const WatchLink = lazyWithReload(() => import('./WatchLink'), { ambient: true })

const DAY_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

// ---------------------------------------------------------------------------
// LAYOUT-DESIGN.md §1 — what #/exercise opens to. One day, the session day,
// as the primary object. Assembles ContextLine + WeekStrip + (peek OR the
// day's content: rest/recovery card or the exercise list). progressedLoads
// is computed here, for today's workout only, and passed only to this
// surface — the peek and program browse never see it (§2.2, §7.4).
// ---------------------------------------------------------------------------

/** The way back from a day-wide change made on this screen ("I'm short of time", "a different session"). */
type DayEdit = { kind: 'shorten' | 'rebuild'; note: string | null; record: ScreenEditRecord; loggedAt: number; canUndo: boolean }
/**
 * Kept OUTSIDE the component, by person and day, so a trip to another tab (which unmounts this screen) does not lose
 * the way back. For this visit to the app only: the put-back lasts ten minutes, so there is nothing worth storing.
 */
const dayEditKept = new Map<string, DayEdit>()

/** What the Exercise tab says when the plan was built but never saved (no profile row to keep a set or a week against). */
const PLAN_NOT_SAVED_LINE = "It was built, but it couldn't be saved, so this screen can't track your week or keep your sets. Set up again when you're back online and it will save."

export function TodayPanel({
  readiness = null,
  notices = null,
  gpCard = null,
  plan,
  mesocycle,
  shownPlan = mesocycle,
  exclusions,
  profile,
  adaptationsKnown = false,
  storedProfile,
  profileId,
  planCreatedAt,
  logsVersion,
  onLogsUpdated,
  devOverrideDay,
  onOpenProgram,
  onOpenSwap,
  onBanExercise,
  onMesocycleUpdated,
  onInjury,
  onEquipment,
  onProfileChanged,
  onOpenPlateCalc,
  onOpenHistory,
  onOpenDetail,
  onOpenSessionHistory,
  onCalibrationSessionFinished,
  onRestartPlan,
  onPlanPause,
  onFirstSessionLifts,
  kit,
}: {
  plan: WorkoutDay[]
  /** The plan as stored: what every edit on this screen is made to. */
  mesocycle?: MesocycleWeek[]
  /** The plan as drawn, where that differs (rest from her due date, due-date-rest.ts): what this screen shows. Never edited, never saved. */
  shownPlan?: MesocycleWeek[]
  exclusions: string[]
  /** The profile a pool is built from: the saved one plus anything temporarily eased off. */
  profile?: UserProfile
  /** The ease-off read behind `profile` landed (the lead's re-review of f88f3f0, item 2). False: not known. */
  adaptationsKnown?: boolean
  /** The profile as saved — what a rebuild regenerates from. */
  storedProfile?: UserProfile
  profileId?: string
  /** When this plan came into being — days before it were never prescribed. */
  planCreatedAt?: string
  /** App's logsVersion — bumped when the chat writes a move, a swap or a rest day, so this panel re-reads the week instead of drawing a stale day. */
  logsVersion?: number
  /** Fired when THIS panel changes a day (clearing a move), so Home and the chat re-read. */
  onLogsUpdated?: () => void
  /** Fired when steps are logged here, so the always-mounted chat tab re-reads them. */
  devOverrideDay?: string | null
  onOpenProgram: () => void
  /** weekNumber: the plan week the day is in, for a day other than today (absent: this week). */
  onOpenSwap: (dayName: string, exIndex: number, exerciseName: string, sayDay?: string, weekNumber?: number) => void
  onBanExercise: (exerciseName: string) => void | Promise<void>
  onMesocycleUpdated?: (mesocycle: MesocycleWeek[]) => void
  /**
   * "It hurts" — owned a level up, because the swap dialog needs the same
   * triage and lives beside this panel rather than inside it. See
   * ExerciseTab.applyInjury.
   */
  onInjury?: (answer: Extract<ReasonAnswer, { type: 'injury' }>) => Promise<string | null>
  /** What the app has to say about the plan (an offer, a change that landed, a log that did not send), under the title. */
  notices?: React.ReactNode
  /** The GP message, before anything the week says about itself (the third review, 27 Dec 2026). */
  gpCard?: React.ReactNode
  /** The readiness check-in (readiness-controller.ts; his 15 Dec 2026 "When signs look off"): App's one controller. */
  readiness?: import('@/lib/readiness-controller').ReadinessController | null
  /** "I haven't got the kit" — rebuild this week around a different tier. Same owner, same reason. */
  onEquipment?: (tier: string) => Promise<string | null>
  onProfileChanged?: (patch: Partial<UserProfile>) => void
  onOpenPlateCalc: (weightKg: number, barKg?: number) => void
  onOpenHistory?: (exerciseId: string, exerciseName: string) => void
  /** Opens the technique panel — threaded to both ExerciseRow and PeekPanel. */
  onOpenDetail?: (exerciseName: string) => void
  onOpenSessionHistory?: () => void
  /**
   * Fired once a session with logged sets has closed. App uses it to write a
   * calibration week's heaviest set into the printed program (Ashley, 10 Sep
   * 2026: auto-apply from calibration week only). Fires for every closed
   * session; the callee decides whether the week was a calibration week.
   */
  onCalibrationSessionFinished?: (args: { date: string; dayName: string; day: RampFinishFacts }) => void
  /** Start the plan again from week 1 after a very long break (layoff.ts). Resolves to a sentence on failure, null on success. */
  onRestartPlan?: () => Promise<string | null>
  /** Pause or resume the plan (his "Add a pause"); null when done. */
  onPlanPause?: (pause: boolean) => Promise<string | null>
  /** The first-session lifts card's save and rebuild (App, first-session-lifts.ts); the failure sentence, or null. */
  onFirstSessionLifts?: (patch: Partial<UserProfile>) => Promise<string | null>
  /** The kit, for good, from the remove sheet's "I haven't got the kit" (H34). */
  kit?: import('./EditReasonStep').EditReasonKit
}) {
  const { date: today, dayName: todayName, liveWeek, startRest, setsFor, logs, status, startSession, finishSession, tightAreas, setTightAreas, loadState, setsKnown, startedAtIso, restLabel, extraSetsFor } = useActiveSession()

  // THE PLAN'S SESSION IS ITS OWN SETS (own-day.ts): a workout of his own on the same day never ticks or finishes it.
  const planLogs = useMemo(() => logs.filter(l => !l.own), [logs])

  // Audit §6.4 — hold the screen awake for as long as the session is
  // actually running, and no longer. Before this the phone dimmed and locked
  // on its normal schedule mid-set, so the user unlocked it between every
  // set. Best-effort: silently does nothing where the browser doesn't
  // support it (see useWakeLock).
  useWakeLock(status === 'running')
  // How tall BottomDock currently is, so the fixed CTA bar below rides above
  // it instead of under it — the same published height the chat composer uses.
  const { dockHeightPx } = useBottomDockHeight()
  // The list the running button reads its next set from (NextSetButton).
  const [listEl, setListEl] = useState<HTMLDivElement | null>(null)
  // The fixed button at the bottom is Finish now (NextSetButton).
  const [finishBelow, setFinishBelow] = useState(false)
  // The lifts whose cards are open, "|" between them (ExerciseList).
  const [openLifts, setOpenLifts] = useState('')
  // The week's phase-focus / note disclosure. Lifted out of WeekContextRow
  // because the clamped nudge below it opens the same thing — a "Do…" that
  // ends in an ellipsis has to lead somewhere, and chat is not where the rest
  // of that sentence is.
  const [weekNotesOpen, setWeekNotesOpen] = useState(false)

  const totalWeeks = mesocycle && mesocycle.length > 0 ? mesocycle.length : 4
  const hasMesocycle = mesocycle && mesocycle.length > 0
  // NOT SILENT ANY MORE (4 Dec 2026, his "week 3 and pull ups haven't gone up"): a week the saved plan does not hold
  // used to fall back to the base plan with no word, and the base plan's reps never climb. It still falls back (a card
  // is better than none), and now the card says so (plan-week.ts liveWeekPlanOf).
  const liveWeekResolved = liveWeekPlanOf(hasMesocycle ? shownPlan : null, liveWeek, plan)
  const liveWeekPlan = liveWeekResolved.days
  const currentMesoWeekObj = hasMesocycle ? shownPlan?.find(w => w.week_number === liveWeek) : undefined

  // THE DAY ON SCREEN IS A DATE, not a weekday (his ruling 15 Nov 2026: the strip runs from today and pages back and
  // forward, so "Sunday" can be today or next Sunday). peekDay, its weekday name, is derived below.
  const [peekDate, setPeekDate] = useState<string | null>(null)
  // How many days the strip has been paged from today: 0, -7, 7, 14...
  const [stripOffset, setStripOffset] = useState(0)
  // XW3 (his Exercise Week handoff, 12 Nov 2026): the week on one screen, only when "Week" is tapped.
  const [weekOpen, setWeekOpen] = useState(false)
  // "What happened?" — the day on screen (a peeked day, else today).
  const [whatHappened, setWhatHappened] = useState<WhatHappenedTarget | null>(null)
  // Taking one exercise out — the drop-or-swap sheet (her ruling, 11 Sep 2026).
  const [removeTarget, setRemoveTarget] = useState<RemoveTarget | null>(null)
  /** The exercise whose sets or reps are being changed, on today or a peeked day (advise, then allow, item 12). */
  const [doseTarget, setDoseTarget] = useState<{ ref: SessionRef; exIndex: number } | null>(null)
  // REMEMBERED FOR TODAY'S DATE (run 5, M45): the Exercise tab is not kept
  // mounted, so a borrow held only in state was gone the moment she looked
  // at Home, and the sets she had logged on it with it.
  setDumbbellRack(profile)
  const [borrowedDayName, setBorrowedDayState] = useState<string | null>(() => readBorrowedDay(profileId, today))
  const setBorrowedDayName = (dayName: string | null) => {
    writeBorrowedDay(profileId, today, dayName)
    setBorrowedDayState(dayName)
  }
  const [expandedWarmup, setExpandedWarmup] = useState(false)
  // Where the app tour is (tour-stage.ts): its practice stops need a set on screen, and some open things here.
  const tourStage = useTourStage()
  const [tightOpen, setTightOpen] = useState(false)
  // THE CHECK-IN'S "Something hurts" opens the same sheet at its pain step: one pain path in the app (15 Sep 2026).
  const [tightAtHurt, setTightAtHurt] = useState(false)

  const handleTightness = async (a: TightnessAnswer) => {
    // THE TWO THAT ARE NOT ABOUT TIGHTNESS go straight to the triage that owns
    // them — the same handler the exercise row uses, so there is one pain path
    // in the app and not two. Ashley's ruling, 15 Sep 2026.
    if (a.type === 'red_flag') return                     // advice only; nothing moves
    if (a.type === 'injury') { if (onInjury) await onInjury(a); return }
    setTightAreas(a.type === 'tight' ? a.areas : [])
    // Open it, so the answer is visibly an answer rather than a sheet closing.
    if (a.type === 'tight') setExpandedWarmup(true)
  }
  const [banBusy, setBanBusy] = useState<string | null>(null)
  // Turn 5: "Add unplanned work" moved from an always-visible bottom button
  // to the day-level "⋮" menu (WeekContextRow) — this is that controlled
  // open state.
  const [unplannedWorkOpen, setUnplannedWorkOpen] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [summaryData, setSummaryData] = useState<SessionSummaryData | null>(null)
  // THE CARD SURVIVES LEAVING THE TAB (2a): read back for the day, so "View
  // summary" works after a trip to Home or a reload, and a new day starts clean.
  useEffect(() => { setSummaryData(readSessionSummary(profileId, today)) }, [profileId, today])
  const [summaryNothingLogged, setSummaryNothingLogged] = useState(false)
  const [summaryCloseFailed, setSummaryCloseFailed] = useState(false)
  // The finish reached the server after all (the signal came back): the summary stops saying it has not.
  useEffect(() => {
    const synced = () => setSummaryCloseFailed(false)
    window.addEventListener(SESSION_CLOSE_SYNCED_EVENT, synced)
    return () => window.removeEventListener(SESSION_CLOSE_SYNCED_EVENT, synced)
  }, [])
  const [summarySavedCardio, setSummarySavedCardio] = useState<string[]>([])

  // THE QUESTION BEFORE FINISHING (M12). Finish ended the session on one tap,
  // whatever was left: the tester's stopped at 9 of 24 sets. Asked only when
  // planned sets remain AND something has been logged — with nothing logged
  // the line under the button already says what Finish will do, and with
  // everything done there is nothing to ask.
  const [finishCheck, setFinishCheck] = useState<{ done: number; planned: number; left: { name: string; sets: number }[] } | null>(null)
  // THE MOMENT A WATCH'S END NAMED (the lead's review S4): the same Finish, at the watch's start and end times.
  const finishAt = useRef<{ finishedAtIso?: string; startedAtIso?: string } | undefined>(undefined)
  const requestFinish = (at?: { finishedAtIso?: string; startedAtIso?: string }) => {
    finishAt.current = at
    if (!workout) { void handleFinish(); return }
    // Working sets only, as every count on the app reads them: movement prep is a warm-up (isMovementPrepRow).
    const plannedExercises = workout.exercises.filter(ex => !isMovementPrepRow(ex)).map(ex => ({ id: ex.id, name: ex.name, sets: ex.sets }))
    const progress = plannedSetProgress(logs, plannedExercises)
    const anyLogged = logs.some(isPlanSet)
    if (progress.remaining > 0 && anyLogged) {
      setFinishCheck({
        done: progress.done,
        planned: progress.planned,
        left: plannedExercises
          .map(ex => ({ name: ex.name, sets: plannedSetProgress(logs, [ex]).remaining }))
          .filter(l => l.sets > 0),
      })
      return
    }
    void handleFinish()
  }

  // ENDED ON THE WATCH (his live session 4 Dec 2026; the lead's review S4): THIS tab's own Finish, the one the button
  // runs, at the watch's times, once every set the watch sent for that day is saved: the "sets left?" question when some
  // remain (S5), the summary and its 1-10 question, the testing week. Read off the stored record, never a lagging copy
  // (S1). Answered once: if he keeps training on the phone, that is his call.
  const requestFinishRef = useRef(requestFinish)
  requestFinishRef.current = requestFinish
  const watchOwnInsteadRef = useRef(false)
  useEffect(() => {
    if (!profileId) return
    const step = () => {
      const f = pendingWatchFinish()
      // HIS OWN WORKOUT IS TODAY'S ON THE WATCH (WA1): its End is his workout's, finished by WatchLink, never this one.
      if (watchOwnInsteadRef.current && f?.date === today) return
      const what = watchFinishStep(f, today, (f && getActiveSessionRecord(profileId, f.date)?.status) || 'idle', waitingWatchSets())
      if (what === 'drop') noteWatchFinish(null)
      if (what !== 'finish' || !f) return
      // ONLY ON SCREEN (10 Dec 2026): this list is kept drawn on every tab while a watch is in use (App's exerciseLive),
      // so it saves the watch's sets anywhere; its Finish asks and shows a summary, so it waits for Exercise to be
      // open, and Home says "Your watch ended your workout · Finish it" meanwhile (WatchSetsWaiting).
      if (!location.hash.startsWith(tabHash('exercise'))) return
      noteWatchFinish(null)
      requestFinishRef.current({
        finishedAtIso: new Date(Math.min(f.endedAt, Date.now())).toISOString(),
        ...(f.startedAt ? { startedAtIso: new Date(f.startedAt).toISOString() } : {}),
      })
    }
    step()
    const unsub = subscribeWatchSets(step)
    window.addEventListener('hashchange', step)
    return () => { unsub(); window.removeEventListener('hashchange', step) }
  }, [profileId, today, status, logs.length])

  // FINISH, ASKED FROM THE CHAT (tidy-up item 13, his ruling 4 Dec 2026): the chat's finish button opens this tab
  // and asks THIS Finish, the one the button runs ("sets left?" first when some remain), never a silent finish.
  useEffect(() => {
    // Taken whatever the status, so an ask left over can never finish a LATER session.
    const step = () => { if (takeSessionFinishRequest() && status === 'running') requestFinishRef.current() }
    step()
    return onSessionFinishRequest(step)
  }, [status])

  const handleFinish = async () => {
    const result = await finishSession(finishAt.current)
    finishAt.current = undefined
    if (!result || !workout) return
    // THE WEEK RE-READS WHEN A SESSION CLOSES (runs 3-4, M39, found by
    // verify:finish-check): every other write on this panel refreshes it, and
    // Finish did not, so today's cell stayed "due" and its count read 0 sets
    // until the app reloaded.
    refreshWeeks()
    onLogsUpdated?.()
    setSummaryCloseFailed(!!result.serverCloseFailed)
    if (result.nothingLogged) {
      // No summary to compute — the point is to say the day did not close.
      // What WAS saved is said, though: finishing after a walk and no set read
      // "Nothing logged" over a walk the screen had just listed (H7's leftover).
      setSummaryData(null)
      setSummarySavedCardio((await readCardioLogsForDate(profileId!, today)).rows.map(l => splitActivity(l.activity_name).name))
      setSummaryNothingLogged(true)
      setSummaryOpen(true)
      return
    }
    setSummaryNothingLogged(false)
    onCalibrationSessionFinished?.({ date: today, dayName: workout.day, day: { liftEased: rampToday.liftEased, adaptationsKnown } })
    // The summary's count is the same working-set count (isMovementPrepRow), never one that adds the warm-up drills.
    const { planned: plannedExercises, prep: prepRows } = summaryRowsOf(workout)
    const summary = computeSessionSummary(logs, plannedExercises, result.startedAtIso, result.finishedAtIso, prepRows)
    const prs = computeSessionPRs(result.prBaseline, planLogs)
    // "NEXT SESSION" IS THE NEXT SESSION'S CARD (the lead's QA walker, 11 Dec 2026): asked of the card's own reader on the
    // date each lift next comes up, against the plan as the testing week has just rewritten it (the same pure decision
    // the Finish's anchor saves), and only for lifts with a working set logged today.
    const doneToday = new Set(logs.filter(l => !l.is_warmup && !l.circuit && (l.drop_index ?? 0) === 0 && l.date === today).map(l => l.exercise_name))
    const planNow = hasMesocycle && (currentMesoWeekObj?.isCalibrationWeek || workout.exercises.some(e => e.calibration_ramp === 'block')) && profile
      ? planCalibrationAnchors(shownPlan ?? mesocycle, profile, liveWeek, workout.day, logs.filter(l => l.date === today && !l.circuit), { liftEased: rampToday.liftEased, adaptationsKnown }).next
      : shownPlan
    const progressions = await nextSessionLines({ profileId, today, liveWeek, workout, liveWeekPlan, mesocycle: planNow, planCreatedAt, currentWeek: currentMesoWeekObj, profile, layoff, doneToday }).catch(() => [])
    // TODAY'S CARDIO, READ AT THE MOMENT OF FINISHING through the one reader
    // (H21) — the finisher, anything unplanned, and anything still waiting on
    // this phone. It never rejects, so a dead connection cannot stop the card.
    const cardio = (await readCardioLogsForDate(profileId!, today)).rows.map(cardioLine)
    // (Nothing about a next time while he is on easy walks: gp-hold.ts.)
    const card = { summary, prs, progressions: profile && onEasyWalks(profile) ? [] : progressions, cardio }
    setSummaryData(card)
    if (profileId) saveSessionSummary(profileId, today, card)
    setSummaryOpen(true)
  }

  // BottomDock's standalone-timer chip lives in a different subtree — same
  // cross-tree request pattern as useActiveSession's requestedSetFocus. Turn
  // 12 moved the Timers surface out of an Exercise-tab dialog and into the
  // Tools tab, so "reopen" now means navigating there instead of opening a
  // local dialog.
  // (Since 1 Nov 2026 the chip goes to Tools itself and Tools opens the timer: this screen no longer owns the request.)

  // Reset the warm-up collapse and any borrowed prescription whenever the
  // live day itself changes (a real day boundary, not a re-render).
  // The borrow is per DATE: a new day reads its own (none, unless she
  // borrowed on it), so yesterday's never carries over.
  useEffect(() => {
    setExpandedWarmup(false)
    setBorrowedDayState(readBorrowedDay(profileId, today))
  }, [todayName, today, profileId])
  // A borrow the coach made (propose_train_today) reaches this screen at once, by the same store.
  useEffect(() => subscribeBorrowedDay(() => setBorrowedDayState(readBorrowedDay(profileId, today))), [today, profileId])

  const weekTrain = useTrainingWeek(profileId, today, liveWeekPlan, planCreatedAt, logsVersion, shownPlan)
  // THE STRIP'S OWN WINDOW (his ruling 15 Nov 2026, "Next 7 days from today but arrow and swipe to see previous and
  // next days"): today and the six days after it, or wherever he has paged. Every count of "this week" stays on
  // weekTrain, Monday to Sunday (his 15 Oct ruling); this one is for the days drawn and the day opened.
  const stripStart = addDays(today, stripOffset)
  const stripWeek = useTrainingWeek(profileId, today, liveWeekPlan, planCreatedAt, logsVersion, shownPlan, stripStart)
  const peekDay = peekDate ? dayNameOf(peekDate) : null
  const refreshWeeks = () => { weekTrain.refresh(); stripWeek.refresh() }
  /** Open a date; today closes the peek. The strip pages to the week holding it, so the day opened is always drawn. */
  const openPeek = (date: string | null) => {
    if (!date || date === today) { setPeekDate(null); return }
    setPeekDate(date)
    const diff = Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000)
    if (diff < stripOffset || diff >= stripOffset + 7) setStripOffset(Math.floor(diff / 7) * 7)
  }
  /** A weekday named by a card ("tomorrow", "it's on Friday now"): the next date with that name, today included. */
  const peekByName = (name: string) => {
    for (let i = 0; i < 7; i++) { const d = addDays(today, i); if (dayNameOf(d) === name) { openPeek(d); return } }
  }
  /** Page the strip a week back or forward; the open day closes, so the strip and the card below never disagree. */
  const pageStrip = (step: number) => { setPeekDate(null); setStripOffset(o => o + step) }
  // A new day starts the strip at today again, unless Home asked for a day (its next session, 19 Nov 2026). The ask
  // is read once and kept for THIS today in a ref, so React's second run of the effect in development keeps it too.
  const askedDay = useRef<{ today: string; date: string } | null>(null)
  useEffect(() => {
    const asked = takeRequestedExerciseDate()
    if (asked) askedDay.current = { today, date: asked }
    const date = askedDay.current?.today === today && askedDay.current.date !== today ? askedDay.current.date : null
    const diff = date ? Math.round((new Date(`${date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) / 86_400_000) : 0
    setStripOffset(diff >= 0 && diff < 7 ? 0 : Math.floor(diff / 7) * 7)
    setPeekDate(date)
  }, [today])

  // A PRACTICE DAY FOR THE TOUR (his request 22 Nov 2026: "Even if it's trying to show how to log a set on a day that
  // there is no sets to log it should still show the user"). On a day with nothing left to log (no session, or one
  // already done, rested, swapped or marked missed), the tour's Exercise stops put up the next session the way "Train
  // anyway" would, NEVER saved: it lives only while the tour is on those stops, and the set logged on it is practice
  // (useActiveSession's beginPractice) and taken back off.
  const plainCell = weekTrain.days.find(d => d.date === today)
  const plainWorkout = plainCell?.movedTo ? undefined : (plainCell?.session ?? undefined) ?? liveWeekPlan.find(d => d.day === todayName)
  const plainHasSets = !!plainWorkout && plainWorkout.exercises.length > 0
    && !(plainCell && (plainCell.state === 'done' || plainCell.state === 'rest_chosen' || !!plainCell.swappedForActivity || !!plainCell.markedMissed))
  // EACH DATE IN ITS OWN PLAN WEEK (device test, 29 Nov 2026, B2): on a Sunday the next session is next week's.
  const planOn = (date: string) => planDaysForDate(date, today, liveWeekPlan, shownPlan, planCreatedAt).days
  // (On easy walks there is none to find: every day ahead in the plan is a walk; gp-walks.ts.)
  const tourPractice = !borrowedDayName && !!tourStage && TOUR_PRACTICE_STOPS.has(tourStage) && !plainHasSets
    ? nextTrainingDay(today, planOn)
    : null
  const tourPracticeDay = tourPractice?.dayName ?? null
  useEffect(() => { setTourPracticeDay(tourPracticeDay) }, [tourPracticeDay])
  useEffect(() => () => setTourPracticeDay(null), [])
  const effectiveDayName = borrowedDayName ?? tourPracticeDay ?? todayName
  // TODAY'S CELL, resolved by the hook that already holds the whole week.
  // Borrowing a day is a deliberate look at ANOTHER day's prescription, so it
  // stays a straight plan lookup — a move is a fact about a date, and there
  // is no date being borrowed.
  const todayCell = borrowedDayName || tourPracticeDay ? undefined : weekTrain.days.find(d => d.date === today)
  // The same count the strips and the coach use (session-count.ts).
  const finishedShort = dayShortOfPlan(todayCell?.session, todayCell?.workingLogs, todayCell?.cardioLogs)
  // `session` is the moved-in session on the receiving end of a move, the
  // plan's own row on an ordinary day, and null on the ORIGIN of a move — and
  // on the origin it stays null. The first version let the plan lookup put the
  // session back "in case she still wanted it today"; Ashley, 8 Sep 2026: "it
  // didnt move my workout." A moved session leaves this screen. Borrowing a
  // day still works: it blanks todayCell above, so the plan lookup answers.
  const storedWorkout = resolveTodaysWorkout(todayCell, borrowedDayName, tourPractice ? tourPractice.day : null, liveWeekPlan, effectiveDayName)
  // HIS FORMATS AND JUMP BLOCK, AS TODAY ALLOWS (P3b, the lead's review item 3; the calibration ramp's stand-down, mirrored):
  // a jump block his hard stops now hold back (pregnancy, a birthday past 65, a joint flagged since, his level) and a
  // station they rule out are stood down on the card whatever the stored plan holds.
  // His never-again list as a stable key, so the card and the rested days follow a ban or an unban (P3e item 3) without
  // re-running on every render's new array.
  const exclusionsKey = exclusions.join('\n')
  const workout = useMemo(() => withTypesStoodDown(storedWorkout, profile, {
    blockIndex: Math.max(0, (currentMesoWeekObj?.block_number ?? 1) - 1),
    isCalibrationWeek: currentMesoWeekObj?.isCalibrationWeek === true,
    isDeload: currentMesoWeekObj?.is_deload === true,
    exclusions,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [storedWorkout, profile, currentMesoWeekObj, exclusionsKey])
  // THE SUMMARY FOLLOWS A SET LOGGED AFTER FINISH (the Exercise walk, 19 Nov 2026; his 8 Nov "Add to it"). The card is
  // saved at the moment of finishing, so one more set left the day's bar on "2 of 18" beside a summary still reading
  // "1/18 planned sets". Its counts and volume are read again from the sets as they stand; only once the day's sets
  // are known, so a card opened before they load shows what was saved and never a zero.
  const shownSummary = useMemo(() => {
    if (profile && onEasyWalks(profile) && summaryData?.progressions.length) return { ...summaryData, progressions: [] }
    if (!summaryData || !workout || !setsKnown) return summaryData
    const { planned, prep } = summaryRowsOf(workout)
    return { ...summaryData, summary: summaryAsItStands(summaryData.summary, logs, planned, prep) }
  }, [summaryData, workout, logs, setsKnown, profile])
  // COMPUTED HERE, NEVER STORED (the tightness answer, see handleTightness). The
  // plan's warm-up is untouched; these exist for as long as today's answer does.
  // Injuries still veto a drill, and a drill the warm-up ALREADY holds is never
  // added twice: it counts as covering its area instead (user test #24, where
  // Scapular Push-Ups sat under Mobility and again under "For what feels tight").
  const warmupNames = useMemo(() => {
    const w = normalizeWarmup(workout?.warmup)
    return w ? [...w.general, ...w.mobility].map(i => i.name) : []
  }, [workout?.warmup])
  const tightness = useMemo(
    () => tightnessWarmup(tightAreas, profile?.injuries ?? [], warmupNames, !!profile && isPregnant(profile)),
    [tightAreas, profile, warmupNames],
  )
  // WHAT THEY DID INSTEAD, if they told the coach. The week strip has drawn
  // this correctly all along; this panel read nothing, so on 8 Sep 2026 it
  // went on offering "Start workout" for a session Ashley had already
  // replaced with Muay Thai — the app agreeing with itself on one screen and
  // not the other. Same source as the glyph (useTrainingWeek), never a second
  // read of the same row.
  // THE ONE REFERENCE EVERY EDIT ON THIS SCREEN TAKES (H19, 9 Oct 2026).
  // The card above is drawn from the resolver; until now every edit below it
  // was addressed by `effectiveDayName`, which is the weekday being LOOKED at.
  // On Monday's session moved to Friday that is Friday's own empty row, and
  // the screen answered "There's no session on Friday to shorten" about the
  // session it was showing. `todayRef.planDayName` is the row the session
  // lives in; `todayRef.sayDay` is the only name a sentence may use.
  // Borrowing a day is a straight look at another weekday's prescription, so
  // it is a plan-row reference with nothing to resolve.
  const todayRef: SessionRef = borrowedDayName || tourPracticeDay || !todayCell
    ? sessionRefForPlanDay({ date: today, planDayName: effectiveDayName, session: workout, weekNumber: liveWeek })
    : sessionRefFromCell(todayCell, liveWeek)
  /** Says the day on screen in whatever an edit wrote with the plan row's name. */
  // The day the edit is aimed at (fix 10: a peeked day, else today), so its sentences name the day on screen.
  const say = (text: string | null): string | null => sayDayIn(text, editRefOverride ?? todayRef)
  // A REST SHE CHOSE, OR A SESSION SHE SAID SHE MISSED, is the swapped day's case in other words (1 Nov 2026,
  // whole-app test #3): the strip drew the dash and this card went on saying "Start session" over the full
  // workout. Read off the reference, which already ranks logged work above a flag, so a day she trained after
  // all is a session again. The session stays reachable; the button just stops pretending.
  const setAsideToday = todayRef.kind === 'rest_chosen' || todayRef.kind === 'missed' ? todayRef.kind : null
  const swappedToday = weekTrain.days.find(d => d.date === today)?.state === 'swapped'
    ? (weekTrain.days.find(d => d.date === today)?.swappedForActivity || 'something else')
    : null
  // THE PLAN IS PAUSED (his ruling 14 Nov 2026, "Add a pause"): nothing is due, so the card stops offering the session.
  // (Asked before rest, recovery and moved: pausedCardOn.)
  const pausedToday = pausedCardOn(todayCell, profileId, today)
  const [resumeBusy, setResumeBusy] = useState(false)
  const [resumeError, setResumeError] = useState<string | null>(null)
  /** Start, and why it did not when it may not (gp-hold.ts): never a button that does nothing and says nothing. */
  const [startRefused, setStartRefused] = useState<string | null>(null)
  const start = () => setStartRefused(startSession())
  const notThisSession = !!swappedToday || !!setAsideToday || pausedToday

  // MOVED, the third thing that can have happened to today. Same source as the
  // glyph and the swap above — never a second read of the same row.
  const movedAwayTo = todayCell?.movedTo ?? null
  const movedInFrom = todayCell?.movedFrom ?? null
  const isMovedAway = movedAwayTo != null

  // "DO IT TODAY INSTEAD" — unmakes the move (MovedDayCard says why). The same
  // write the chat's Undo uses, then the same re-reads the chat triggers, so
  // the strip, Home and the coach all see an ordinary day again.
  /**
   * The two session edits that change the plan's SHAPE. Both run session-edit's
   * pure core, persist exactly the weeks the scope touched through the one
   * shared saver, and hand the result to App so every surface re-reads. A
   * refusal comes back as a sentence, not an exception — the sheet shows it and
   * nothing was written.
   */
  const applySessionEdit = async (
    /** As a function of the plan it is made on, it is worked out on the one in hand, and again if that moved meanwhile (plan-live.ts). */
    edit: SessionEditResult | ((plan: MesocycleWeek[]) => SessionEditResult),
    scope: SwapScope,
    /** The Undo line's words, for the four exercise edits (QA walk T7); the day-wide verbs have their own put-backs. */
    undoText?: string,
    /** Something the change costs, said after those words (ScreenEditRecord.note). */
    undoNote?: string | null,
    /** The plan week the change is in: a later day can be in the next one (fix 8's review). Defaults to today's. */
    weekNumber: number = liveWeek,
  ): Promise<string | null> => {
    if (!profileId || !mesocycle) return 'No plan to edit.'
    const save = async (mesocycle: MesocycleWeek[], next: SessionEditResult): Promise<string | null> => {
      if (!next.changed) return say(next.refusal ?? "That couldn't be changed.")
      onMesocycleUpdated?.(next.mesocycle)
      try {
        // Kept on the phone and sent later when there is no signal (mesocycle-persistence, 10 Nov 2026).
        await saveScopedEdit(profileId, next.mesocycle, weekNumber, scope, { keepOffline: true, from: mesocycle })
      } catch (err) {
        console.error('[session-edit] save failed', err)
        onMesocycleUpdated?.(mesocycle)
        return "That didn't save — try again in a moment."
      }
      if (undoText) publishScreenEdit(recordScreenEdit(mesocycle, next.mesocycle, weekNumber, scope, undoText, Date.now(), undoNote))
      refreshWeeks()
      onLogsUpdated?.()
      return null
    }
    return typeof edit === 'function' ? onLatestPlan(profileId, mesocycle, plan => save(plan, edit(plan))) : save(mesocycle, edit)
  }

  /**
   * "MAKE TODAY A CARDIO DAY" — the screen half of the coach's
   * propose_cardio_session, 15 Sep 2026.
   *
   * THE SAME EXECUTOR THE COACH'S CONFIRM CALLS, not a second implementation
   * of the same verb. That is what parity means here and it is also what stops
   * the two surfaces disagreeing about scope: executeCardioSession writes the
   * rest of the block from this week, both ways round.
   */
  const handleAddCardio = async (activity: string, minutes: number, targetRpe: number): Promise<string | null> => {
    if (!profileId || !profile || !mesocycle || mesocycle.length === 0) return 'No plan to add it to yet.'
    // Through the reference, so a day that has taken a session IN is never
    // mistaken for the free day its own plan row still describes.
    const target = editTarget(todayRef)
    if (!target.ok) return target.refusal
    const result = await onLatestPlan(profileId, mesocycle, plan => executeCardioSession(profile, plan, {
      weekNumber: liveWeek,
      dayName: target.planDayName,
      activity,
      minutes,
      targetRpe,
      scope: 'permanent',
    }))
    if (result.receipt.failed.length > 0) return say(result.receipt.failed[0].error)
    onMesocycleUpdated?.(result.mesocycle)
    refreshWeeks()
    onLogsUpdated?.()
    return null
  }

  /** The plan row's name for an exercise on this week's day, for the Undo line. */
  const planExerciseName = (planDayName: string, exIndex: number, weekNumber: number = liveWeek): string =>
    mesocycle?.find(w => w.week_number === weekNumber)?.days.find(d => d.day === planDayName)?.exercises[exIndex]?.name ?? 'that exercise'

  /**
   * THE DAY THE REMOVE AND ADD SHEETS ARE AIMED AT (advise, then allow, fix 10): today, or a past or future day opened
   * from its peek, in that day's own plan week. Null is today.
   */
  const [editRefOverride, setEditRefOverride] = useState<SessionRef | null>(null)
  const eref: SessionRef = editRefOverride ?? todayRef

  /** The plan row an edit reference points at, in its own plan week. */
  const planRowOf = (ref: SessionRef): WorkoutDay | undefined =>
    mesocycle?.find(w => w.week_number === ref.weekNumber)?.days.find(d => d.day === ref.planDayName)
  /** Working sets logged on a date (warm-ups out), the count a delete names. */
  const workingOn = (date: string): number => (date === today ? logs.filter(l => !l.is_warmup && !l.circuit).length : (weekTrain.days.find(d => d.date === date)?.workingLogs?.length ?? 0))

  /**
   * DELETE THIS SESSION, ON THE DAY ITSELF — his live report and his ruling of 5 Dec 2026: "You should be able to
   * delete. Even if it has been logged. Rather than undo." One action for the day menu and the ⋮ of a session he added:
   * - a session HE ADDED comes off the day, which goes back exactly as the plan had it (a plan rest day stays one, and a
   *   rest he declared over it is cleared: the plan never asked for anything that day);
   * - sets logged that day (his session or the plan's) are deleted through Session history's own delete (his 29 Nov
   *   ruling), after ONE question naming the count. Never steered to Undo or a rest day to get rid of it.
   * The Undo line after it is the safety net: the screen-edit line when only the plan changed, this one when sets went.
   */
  const [dayDeleteAsk, setDayDeleteAsk] = useState<{ ref: SessionRef; question: string } | null>(null)
  const [addedRemoveLine, setAddedRemoveLine] = useState<{ text: string; undo?: () => void; error?: boolean } | null>(null)
  const deleteDaySession = async (ref: SessionRef, confirmed = false): Promise<void> => {
    if (!profile || !mesocycle || !profileId) return
    const row = planRowOf(ref)
    const added = isAddedSession(row)
    const working = workingOn(ref.date)
    if (!added && working === 0) return
    const name = added ? row!.focus.replace(/^Extra session: /, '') : (row?.focus ?? 'that')
    if (working > 0 && !confirmed) {
      setAddedRemoveLine(null)
      setDayDeleteAsk({ ref, question: added ? deleteAddedSessionQuestion(ref.sayDay, name, working) : deleteSessionQuestion(ref.sayDay, working, false) })
      return
    }
    setDayDeleteAsk(null)
    setAddedRemoveLine(null)
    // An earlier "Added Face Pulls · Undo" no longer describes the day: it goes, and this action's own line follows.
    const stale = currentScreenEditId()
    if (stale != null) forgetScreenEdit(stale)
    publishScreenEdit(null)
    let deleted: DeletedSession | null = null
    if (working > 0) {
      const { findLoggedSessionOn, deleteLoggedSession } = await import('@/lib/session-delete')
      const found = await findLoggedSessionOn(profileId, ref.date).catch(() => 'unreadable' as const)
      if (found === 'unreadable') { setAddedRemoveLine({ text: "Couldn't reach the server. Nothing was deleted.", error: true }); return }
      if (found) {
        const r = await deleteLoggedSession(profileId, found.id).catch(() => ({ ok: false as const, reason: "Couldn't reach the server. Nothing was deleted." }))
        if (!r.ok) { setAddedRemoveLine({ text: r.reason, error: true }); onLogsUpdated?.(); return }
        deleted = r.deleted
      }
    }
    const before = mesocycle
    if (added) {
      const result = removeAddedSession({ mesocycle, weekNumber: ref.weekNumber, dayName: ref.planDayName, scope: 'today' })
      // With sets gone too, the one Undo below puts back both; the plan-only line would put back half.
      const failed = await applySessionEdit(result, 'today', deleted ? undefined : `Took off the ${name} session you added.`, say(result.note ?? null), ref.weekNumber)
      if (failed) {
        if (deleted) { const { restoreLoggedSession } = await import('@/lib/session-delete'); await restoreLoggedSession(deleted) }
        setAddedRemoveLine({ text: failed, error: true }); onLogsUpdated?.(); return
      }
      if (ref.kind === 'rest_chosen') await setDeliberateRest(profileId, ref.date, false)
    }
    refreshWeeks(); onLogsUpdated?.()
    if (!deleted) return
    const kept = deleted
    setAddedRemoveLine({
      text: `Deleted ${ref.sayDay}'s ${added ? `${name} ` : ''}session, ${working} set${working === 1 ? '' : 's'}.${added ? ` ${say(`${ref.planDayName} goes back to the rest day your plan had.`)}` : ''}`,
      undo: async () => {
        const { restoreLoggedSession } = await import('@/lib/session-delete')
        const back = await restoreLoggedSession(kept)
        if (added) await applySessionEdit({ mesocycle: before, changed: true }, 'today', undefined, undefined, ref.weekNumber)
        refreshWeeks(); onLogsUpdated?.()
        setAddedRemoveLine(back.ok ? null : { text: back.reason, error: true })
      },
    })
  }

  // HOME'S ⋮ "Delete this session" (5 Dec 2026) hands its request here (day-delete-request.ts), so Home and Exercise
  // run one delete and one dialog. Taken once the plan and today's sets are read, so the count it names is real.
  const [deleteAsked, setDeleteAsked] = useState<string | null>(() => takeDayDeleteRequest())
  useEffect(() => subscribeDayDeleteRequest(() => setDeleteAsked(takeDayDeleteRequest())), [])
  useEffect(() => {
    if (!deleteAsked || !mesocycle || !setsKnown || weekTrain.loading) return
    setDeleteAsked(null)
    if (deleteAsked === today) void deleteDaySession(todayRef)
  }, [deleteAsked, mesocycle, setsKnown, weekTrain.loading]) // eslint-disable-line react-hooks/exhaustive-deps

  /** The no-sets case, from "What happened?": a string back is a refusal for that sheet to show. */
  const removeAddedSessionAt = async (ref: SessionRef): Promise<string | null> => {
    if (workingOn(ref.date) > 0) { void deleteDaySession(ref); return null }
    await deleteDaySession(ref, true)
    return null
  }

  const dropExercise = async (exIndex: number, scope: SwapScope): Promise<string | null> => {
    if (!profile || !mesocycle) return 'No plan to edit.'
    const target = editTarget(eref)
    if (!target.ok) return target.refusal
    const name = planExerciseName(target.planDayName, exIndex, eref.weekNumber)
    // The last exercise of a session he added takes the session off whole (5 Dec 2026), asking first if sets are logged.
    const row = planRowOf(eref)
    if (isAddedSession(row) && row!.exercises.length === 1 && scope === 'today') { void deleteDaySession(eref); return null }
    return applySessionEdit(
      plan => removeExerciseFromSession({ mesocycle: plan, profile, weekNumber: eref.weekNumber, dayName: target.planDayName, exIndex: rowNow(mesocycle, plan, eref.weekNumber, target.planDayName, exIndex), scope }),
      scope,
      screenEditText('remove', name),
      undefined,
      eref.weekNumber,
    )
  }

  /**
   * "I'VE ONLY GOT 25 MINUTES TODAY" — 13 Sep 2026.
   *
   * Ashley's ruling: the main lift is protected and the accessory work at the
   * end comes out until it fits. shortenDayTo carries that; this is the route
   * from the day menu to it, through applySessionEdit like every other plan
   * edit on this screen, and with scope 'today' so the same day next week is
   * the full session again.
   *
   * settleWeek runs inside applySessionEdit's callee for the other edits; this
   * one goes through it explicitly, so a shortened day gets the same
   * hierarchy/coherence/warm-up/balance tail everything else does.
   */
  const shortenToday = async (minutes: number): Promise<string | null> => {
    if (!profile || !mesocycle) return 'No plan to edit.'
    const week = mesocycle.find(w => w.week_number === liveWeek)
    if (!week) return "I can't see this week on your plan just now."
    const target = editTarget(todayRef)
    if (!target.ok) return target.refusal
    const result = shortenOrFloor(week, target.planDayName, profile, minutes)
    if (!result.changed) return say(result.refusal ?? "I couldn't shorten that one.")
    const settled = settleWeek(result.week, target.planDayName, profile)
    const next = mesocycle.map(w => (w.week_number === liveWeek ? settled.week : w))
    const failed = await applySessionEdit({ mesocycle: next, changed: true }, 'today')
    if (failed) return failed
    // No words of its own, unless it went past the usual floor (28 Nov 2026): then the line says what it kept.
    keepWayBack('shorten', next, say(result.note ?? null))
    return null
  }

  /**
   * "GIVE ME A DIFFERENT SESSION TODAY" — 16 Sep 2026.
   *
   * Ashley's ruling, from three options: keep the main lift and rebuild around
   * it. You still do today's main lift at the weight and sets already
   * prescribed; everything else changes. It matches her 13 Sep ruling for
   * shortening (protect the main lift, drop accessories), so the two
   * change-today verbs treat it the same way.
   *
   * rebuildDayAroundMainLift runs settleWeek itself — unlike shortenToday
   * above, which has to. Scope 'today', so the same day next week is the
   * session that was always planned.
   */
  const rebuildToday = async (): Promise<string | null> => {
    if (!profile || !mesocycle) return 'No plan to edit.'
    const target = editTarget(todayRef)
    if (!target.ok) return target.refusal
    const result = await rebuildDayAroundMainLift({
      mesocycle, profile, weekNumber: liveWeek, dayName: target.planDayName, exclusions, planCreatedAt: planCreatedAt ?? profile.created_at,
    })
    if (!result.changed) return say(result.refusal ?? "I couldn't rebuild that one.")
    const saved = await applySessionEdit({ mesocycle: result.mesocycle, changed: true }, 'today')
    if (saved) return saved
    // WHAT IT COULD NOT DO IS SAID, NOT SWALLOWED. A rebuild that quietly left
    // three exercises alone and reported success is the defect this codebase
    // keeps finding — the app knowing something and the screen saying nothing.
    const kept = result.kept.length
    const main = result.mainLift ? ` ${result.mainLift} is untouched, as planned.` : ''
    keepWayBack('rebuild', result.mesocycle, kept === 0
      ? `Rebuilt today — ${result.replaced.length} exercise${result.replaced.length === 1 ? '' : 's'} changed.${main} Back to the planned session next week.`
      : `Rebuilt today — ${result.replaced.length} changed, ${kept} stayed because nothing else fits ${kept === 1 ? 'that slot' : 'those slots'} with your equipment and injuries.${main} Back to the planned session next week.`)
    return null
  }

  /**
   * THE WAY BACK FROM "I'M SHORT OF TIME" AND "GIVE ME A DIFFERENT SESSION" (the Exercise walk, 19 Nov 2026; his
   * "every change previews and can be undone"). "Make it easier" and "a different kind of session" each leave a
   * button that puts the planned session back; these two left nothing, so three exercises taken off on one tap could
   * only be got back by asking the coach. The note says what was done and the button puts the day back, by the rules
   * every put-back on this screen follows (screen-edit-undo.ts): only while the week still reads as the change left
   * it, never once a set has been logged since, and for ten minutes. Kept for this visit to the screen, not stored.
   */
  const keepWayBack = (kind: 'shorten' | 'rebuild', after: MesocycleWeek[], note: string | null) => {
    if (!mesocycle) return
    setDayEditError(null)
    // A second change while the first can still be put back goes back past it, to the plan (dayWayBack). The words
    // of the first stay when the second has none of its own (a rebuilt day that is then shortened is still rebuilt).
    const back = dayWayBack(dayEdit?.canUndo ? dayEdit : null, mesocycle, after, liveWeek, note ?? '', loggedWorkingToday, Date.now())
    setDayEdit({ kind, note: note ?? (back.chained ? dayEdit?.note ?? null : null), record: back.record, loggedAt: loggedWorkingToday, canUndo: true })
  }
  const dayEditUndo = async () => {
    if (!dayEdit || !profileId || !mesocycle || dayEditBusy) return
    setDayEditBusy(true); setDayEditError(null)
    const out = await undoScreenEdit(dayEdit.record, mesocycle, Date.now(), saveWeeksFor(profileId, mesocycle), loggedWorkingToday > dayEdit.loggedAt)
    setDayEditBusy(false)
    if (out.ok) {
      onMesocycleUpdated?.(out.mesocycle)
      refreshWeeks()
      onLogsUpdated?.()
      setDayEdit(null)
      return
    }
    // SAID, AND THE BUTTON STAYS ONLY WHILE A SECOND TAP COULD WORK (the Undo line's own rule).
    setDayEditError(out.refusal)
    if (!out.keep) setDayEdit(dayEdit.note ? { ...dayEdit, canUndo: false } : null)
  }

  /**
   * "A DIFFERENT KIND OF SESSION TODAY" — Ashley's live test, 19 Oct 2026, and
   * her ruling of 20 Oct: "Drop it, today only." Cardio, functional or another
   * style replaces the whole day, main lift included, and the main lift is
   * back next time it is due. The SAME three functions the coach's card uses
   * (session-kind.ts): the trial, the write, the put-back. Scope 'today'.
   */
  const loggedWorkingToday = logs.filter(isPlanSet).length
  /** The names with working sets logged today: an added block comes off while none of IT is logged (fix 8). */
  const loggedNamesToday = [...new Set(logs.filter(isPlanSet).map(l => l.exercise_name))]
  /**
   * THE DAY THE MENU WAS OPENED FOR (advise, then allow, fix 8): today, or a later day this week from its peek. A
   * later day's reference is read off its own week-strip cell, in its own plan week, so the edit lands in its row.
   */
  const kindRefFor = (date: string | null | undefined): SessionRef | null => {
    if (!date || date === today) return todayRef
    // NEVER TODAY BY DEFAULT: a day that cannot be found, or whose plan week is not known, is said, never silently
    // swapped for today's row or this week's (the lead's review).
    const cell = stripWeek.days.find(d => d.date === date) ?? weekTrain.days.find(d => d.date === date)
    return cell && cell.planWeek != null ? sessionRefFromCell(cell, cell.planWeek) : null
  }
  const kindPlan = async (kind: SessionKind, moves: string[]): Promise<SessionKindPlan> => {
    if (!profile || !mesocycle) return { ok: false, refusal: 'No plan to edit.' }
    const ref = kindRefFor((whatHappened ?? tourWhatHappened)?.date)
    if (!ref) return { ok: false, refusal: "I can't see that day just now. Close this and open it again." }
    const isToday = ref.date === today
    const target = editTarget(ref)
    if (!target.ok) return { ok: false, refusal: target.refusal }
    const { planSessionKindToday } = await import('@/lib/session-kind')
    const plan = await planSessionKindToday({
      mesocycle, profile, weekNumber: ref.weekNumber, dayName: target.planDayName, kind, moves, exclusions,
      loggedSets: isToday ? loggedWorkingToday : 0, sayDay: isToday ? 'today' : ref.sayDay, planCreatedAt: planCreatedAt ?? profile.created_at,
    })
    return plan.ok ? plan : { ok: false, refusal: sayDayIn(plan.refusal, ref) ?? plan.refusal }
  }
  const kindConfirm = async (offer: SessionKindOffer): Promise<string | null> => {
    if (!mesocycle || !profile) return 'No plan to edit.'
    const { confirmSessionKindToday } = await import('@/lib/session-kind')
    const done = confirmSessionKindToday(mesocycle, offer, profile)
    if (!done.ok) return done.refusal
    // Saved in the plan week the day is in, which for a later day can be next week's.
    return applySessionEdit({ mesocycle: done.mesocycle, changed: true }, 'today', undefined, undefined, offer.weekNumber)
  }
  const [kindBusy, setKindBusy] = useState(false)
  const [kindError, setKindError] = useState<string | null>(null)
  const kindUndo = async (ref: SessionRef = todayRef) => {
    if (!mesocycle) return
    const target = editTarget(ref)
    if (!target.ok) { setKindError(target.refusal); return }
    const { undoSessionKindToday } = await import('@/lib/session-kind')
    const isToday = ref.date === today
    const back = undoSessionKindToday(mesocycle, ref.weekNumber, target.planDayName, isToday ? loggedWorkingToday : 0, isToday ? loggedNamesToday : [])
    if (!back.ok) { setKindError(sayDayIn(back.refusal, ref)); return }
    setKindBusy(true); setKindError(null)
    const failed = await applySessionEdit({ mesocycle: back.mesocycle, changed: true }, 'today', undefined, undefined, ref.weekNumber)
    setKindBusy(false)
    if (failed) setKindError(failed)
  }

  /**
   * WHERE EACH ANSWER GOES. docs/how-the-app-talks-about-a-change.md §3's
   * table, and every destination already existed — this routes, it does not
   * build. The injury branch is the caller's because the swap dialog needs the
   * same one and lives a level up; see ExerciseTab.applyInjury.
   */
  const handleRemoveReason = async (a: ReasonAnswer): Promise<string | null> => {
    if (a.type === 'red_flag') return null       // advice only; the plan is untouched, deliberately
    if (a.type === 'injury') return onInjury ? onInjury(a) : 'I can\'t adjust for that just now.'
    if (a.type === 'equipment') return onEquipment ? onEquipment(a.tier) : 'I can\'t adjust for that just now.'
    switch (a.reason) {
      case 'no_time': return shortenToday(getSessionMinimumSeconds(profile?.session_duration_preference || '45-60') / 60)
      case 'tired': {
        // ADVICE FIRST (advise, then allow, fix 7): a step in a deload, a second step, or one under the plan's floor
        // has reasons to say, so the chip opens the day menu's preview with them instead of applying straight. An
        // ordinary step applies, as the chip's own card already said.
        const plan = lighterPlan()
        if (plan.ok && plan.advice.length > 0 && todayCell) { setWhatHappened({ date: todayCell.date, dayName: todayCell.dayName, open: 'lighter' }); return null }
        return lighterToday()
      }
      // 'dislike' never reaches here — the sheet keeps its own drop/swap step
      // for it, because "and never again" is a different question from "what
      // goes in its place", and Ashley ruled on that one separately (11 Sep).
      default: return null
    }
  }

  /**
   * ONE STEP LIGHTER, today's session only (lighter-today.ts). The sheet shows the trial's words first and taps
   * through to `lighterToday`; the reason chips' "I'm tired" applies it straight, as their own card already said.
   */
  const lighterPlan = (): LighterPlan => {
    if (!profile || !mesocycle) return { ok: false, refusal: 'No plan to edit.' }
    const target = editTarget(todayRef)
    if (!target.ok) return { ok: false, refusal: target.refusal }
    return planLighterToday({ mesocycle, profile, weekNumber: liveWeek, dayName: target.planDayName, sayDay: todayRef.sayDay })
  }
  const lighterToday = async (): Promise<string | null> => {
    const plan = lighterPlan()
    if (!plan.ok) return plan.refusal
    return applySessionEdit({ mesocycle: plan.mesocycle, changed: true }, 'today')
  }
  const [lighterBusy, setLighterBusy] = useState(false)
  const [lighterError, setLighterError] = useState<string | null>(null)
  const lighterUndo = async () => {
    if (!mesocycle) return
    const target = editTarget(todayRef)
    if (!target.ok) { setLighterError(target.refusal); return }
    const back = undoLighterToday(mesocycle, liveWeek, target.planDayName, loggedWorkingToday, profile ? { profile, exclusions } : undefined)
    if (!back.ok) { setLighterError(back.refusal); return }
    setLighterBusy(true); setLighterError(null)
    const failed = await applySessionEdit({ mesocycle: back.mesocycle, changed: true }, 'today')
    setLighterBusy(false)
    if (failed) setLighterError(failed)
  }

  const [moveError, setMoveError] = useState<string | null>(null)
  // A line about one day never follows him to another (fix 10).
  useEffect(() => { setMoveError(null) }, [peekDate])
  const moveExercise = async (exIndex: number, direction: -1 | 1, ref: SessionRef = todayRef) => {
    if (!profile || !mesocycle) return
    // Reordering is a today-shaped act: it is about how THIS session runs, not
    // about the block. The coach takes the wider scope when asked for it.
    // A REFUSAL HAS TO LAND SOMEWHERE. Removing has a sheet to show it in;
    // moving is one tap on a menu item and then the menu is gone, so without
    // this a failed save would look exactly like a move that happened and
    // then un-happened — the silent write the app is not allowed to have.
    const target = editTarget(ref)
    if (!target.ok) { setMoveError(sayDayIn(target.refusal, ref)); return }
    const move = (plan: MesocycleWeek[]) => { const at = rowNow(mesocycle, plan, ref.weekNumber, target.planDayName, exIndex); return moveExerciseInSession({ mesocycle: plan, profile, weekNumber: ref.weekNumber, dayName: target.planDayName, fromIndex: at, toIndex: at + direction, scope: 'today' }) }
    const moved = move(mesocycle)
    // A MOVE THAT LEAVES THE WARM-UP MOVE BEHIND THE WORK SAYS SO (session-edit warmUpNowAfterWork): the one-tap move
    // has no card to carry a cost line, so the sentence rides on the line that says what was moved, beside its Undo.
    const dayIn = (m: MesocycleWeek[]) => m.find(w => w.week_number === ref.weekNumber)?.days.find(d => d.day === target.planDayName)?.exercises ?? []
    const late = moved.changed ? warmUpNowAfterWork(dayIn(mesocycle), dayIn(moved.mesocycle)) : null
    setMoveError(await applySessionEdit(move, 'today', screenEditText('reorder', planExerciseName(target.planDayName, exIndex, ref.weekNumber), direction < 0 ? 'earlier' : 'later'), late, ref.weekNumber))
  }

  /**
   * PUT ONE EXERCISE INTO THE SESSION — the last operation in the exercise
   * grain, and the only one that makes the day longer.
   *
   * Pricing happens here rather than inside session-edit because
   * pricing is async and that module is not. `peerProgrammingFor`
   * gives BOTH sides the same peer, so the weight on the card is computed for
   * the sets and reps the plan actually receives.
   *
   * PRICED LIKE THE PLAN'S OWN (19 Nov 2026): `priceAddedLift`, the one
   * function the coach's confirm calls too. It was the new-main-lift branch,
   * which ignored his log and the plan's light start: about 1.75x the plan's
   * own number for the same lift.
   */
  const priceAddition = async (entry: ExerciseEntry) => {
    if (!profile || !mesocycle) return null
    const target = editTarget(eref)
    if (!target.ok) return null
    const planDay = target.planDayName
    const week = mesocycle.find(w => w.week_number === eref.weekNumber)
    if (!week) return null
    // A REST DAY (fix 9/11): no row, or an empty one; its numbers are the same week's own for that tier.
    const day = week.days.find(d => d.day === planDay) ?? { day: planDay, focus: 'Rest', exercises: [] }
    const tier = mapTier(entry.mechanics_tier)
    const programming = peerProgrammingFor(day.exercises.length > 0 ? day.exercises : week.days.flatMap(d => d.exercises), tier)
    if (!programming) return null
    const load = await priceAddedLift(entry, profile, programming, week, mesocycle, latePregnancyHold(profile, mesocycle, planCreatedAt ?? profile.created_at))
    return { load, day, planDay }
  }

  const addExercise = async (entry: ExerciseEntry, scope: SwapScope): Promise<string | null> => {
    if (!profile || !mesocycle) return 'No plan to edit.'
    const priced = await priceAddition(entry)
    if (!priced) return `I couldn't work out what to prescribe for ${entry.name} here.`
    return applySessionEdit(
      plan => addExerciseToSession({ mesocycle: plan, profile, weekNumber: eref.weekNumber, dayName: priced.planDay, entry, load: priced.load, scope }),
      scope,
      screenEditText('add', entry.name),
      undefined,
      eref.weekNumber,
    )
  }

  /**
   * What adding this one does to the week AND to the clock — read off a TRIAL
   * of the real edit, the same rule `removalBalanceCost` keeps below.
   *
   * ASHLEY'S RULING, 13 Sep 2026: the session gets longer and the app says so
   * rather than trimming something else to pay for it. The minutes come from
   * `estimateDaySeconds`, which is what the header prints, so the card and the
   * screen cannot disagree about one day's length.
   */
  const additionImpact = async (entry: ExerciseEntry) => {
    const nothing = { cost: null, balancing: null, minutes: null, overBy: null }
    if (!profile || !mesocycle) return nothing
    const priced = await priceAddition(entry)
    if (!priced) return nothing
    const result = addExerciseToSession({
      mesocycle, profile, weekNumber: eref.weekNumber, dayName: priced.planDay,
      entry, load: priced.load, scope: 'today',
    })
    if (!result.changed) return nothing
    const afterWeek = result.mesocycle.find(w => w.week_number === eref.weekNumber)
    const afterDay = afterWeek?.days.find(d => d.day === priced.planDay)
    // THE NUMBER THE HEADER WILL SHOW (18 Nov 2026): the session's work, not the day with its optional close-out in
    // it. On a day carrying optional mobility the card said "about 57 min" and the header then read "~49 min · + 8
    // optional". Over the cap means the WORK is over it; optional time is never counted against what he asked for.
    const minutes = afterDay ? dayLengthParts(afterDay).workMinutes : null
    const capMinutes = Math.round(getSessionMaximumSeconds(profile.session_duration_preference) / 60)
    const overBy = minutes != null && minutes > capMinutes ? minutes - capMinutes : null
    const impact = describeEditImpact(mesocycle.find(w => w.week_number === eref.weekNumber), afterWeek, priced.planDay)
    return {
      cost: say(impact.cost),
      balancing: say(impact.balancing),
      minutes,
      overBy,
    }
  }

  /** The weight an added lift's row will show, by the addition itself, tried (start-weight.ts, as the swap sheet's). */
  const addReads = useRef({ key: '', reads: undefined as CardWeightsReads | undefined })
  const additionStartsAt = async (entry: ExerciseEntry): Promise<string | null> => {
    const priced = profile && mesocycle ? await priceAddition(entry) : null
    if (!priced || !profile || !mesocycle) return null
    const after = addExerciseToSession({ mesocycle, profile, weekNumber: eref.weekNumber, dayName: priced.planDay, entry, load: priced.load, scope: 'today' })
    if (!after.changed) return null
    const key = `${eref.weekNumber}|${priced.planDay}`
    if (addReads.current.key !== key) addReads.current = { key, reads: readsOnce() }
    return startsAtAfter({
      after: after.mesocycle, weekNumber: eref.weekNumber, dayName: priced.planDay, sayDay: eref.sayDay, exerciseName: entry.name, profileId, profile,
      today, liveWeek, planCreatedAt, adaptationsKnown, reads: addReads.current.reads,
    })
  }

  /**
   * What dropping this one costs the week, and what the app will even out on
   * other days — both read off a TRIAL of the real edit, never a second
   * model of what the edit would do.
   */
  const removalBalanceCost = (exIndex: number, scope: SwapScope): { cost: string | null; balancing: string | null } => {
    const nothing = { cost: null, balancing: null }
    if (!profile || !mesocycle) return nothing
    const target = editTarget(eref)
    if (!target.ok) return nothing
    const result = removeExerciseFromSession({ mesocycle, profile, weekNumber: eref.weekNumber, dayName: target.planDayName, exIndex, scope })
    if (!result.changed) return nothing
    const impact = describeEditImpact(
      mesocycle.find(w => w.week_number === eref.weekNumber),
      result.mesocycle.find(w => w.week_number === eref.weekNumber),
      target.planDayName,
    )
    // Below three exercises, said first (28 Nov 2026, advise then allow).
    const cost = [say(result.note ?? null), say(impact.cost)].filter(Boolean).join(' ')
    return { cost: cost || null, balancing: say(impact.balancing) }
  }

  const tourWhatHappenedCell = tourStage === TOUR_OPENS.whatHappened
    ? (tourPractice ?? weekTrain.days.find(d => d.date === today))
    : undefined
  const tourWhatHappened: WhatHappenedTarget | null = tourWhatHappenedCell ? { date: tourWhatHappenedCell.date, dayName: tourWhatHappenedCell.dayName } : null

  const openWhatHappened = () => {
    const date = peekDate ?? today
    const cell = stripWeek.days.find(d => d.date === date) ?? weekTrain.days.find(d => d.date === date)
    if (cell) setWhatHappened({ date: cell.date, dayName: cell.dayName })
  }

  const handleDoItToday = async (): Promise<boolean> => {
    if (!profileId) return false
    const ok = await setSessionMove(profileId, today, null)
    if (ok) { refreshWeeks(); onLogsUpdated?.() }
    return ok
  }

  /** The week's note, about the training he is doing: none while the plan is paused ("more weight than last week" sat over a paused plan). */
  const weekNoteToday = pausedToday ? null : noteForProfile(currentMesoWeekObj?.coach_note, profile)
  /** The pause, said on the card (his "Add a pause", or her due date), with the way back. */
  const pauseCard = (
    <InsightBanner tone="ai" className="flex-col" data-testid="plan-paused-card">
      <span className="text-sm font-semibold">{pausedForDueDateOf(profileId) ? PAUSE_WORDS.dueDateCard : PAUSE_WORDS.card}</span>
      <span className="text-sm" data-testid="plan-paused-line">{pausedForDueDateOf(profileId) ? PAUSE_WORDS.dueDateLine : PAUSE_WORDS.cardLine}</span>
      {resumeError && <span className="mt-1 text-xs text-destructive" data-testid="plan-resume-error">{resumeError}</span>}
      {onPlanPause && (
        <div className="mt-2">
          <Button size="sm" disabled={resumeBusy} data-testid="plan-resume" className="min-h-11"
            onClick={async () => { setResumeBusy(true); setResumeError(await onPlanPause(false)); setResumeBusy(false) }}>
            {resumeBusy ? 'Resuming…' : pausedForDueDateOf(profileId) ? PAUSE_WORDS.dueDateResume : PAUSE_WORDS.resume}
          </Button>
        </div>
      )}
    </InsightBanner>
  )
  const isRestDay = !workout
  const isActiveRecovery = !!workout && workout.exercises.length === 0

  // Week 2+ double progression — computed for the LIVE workout only, never
  // passed to the peek or program browse (§2.2/§7.4: those show
  // plan-derived loads and honest provenance only).
  const [progressedLoadsFromLog, setProgressedLoads] = useState<Record<string, number>>({})
  // Its own map, never merged with progressedLoads: one is the weight of the
  // bar and the other is what you hang off yourself.
  const [progressedAddedLoads, setProgressedAddedLoads] = useState<Record<string, number>>({})
  const [progressionNotes, setProgressionNotes] = useState<Record<string, CardNote>>({})
  // AN ADDED LOAD HE TOOK TODAY on a bodyweight lift (bodyweight-progression.ts, 4 Dec 2026): offered, never applied
  // until he taps; kept for this date only, on the phone, so a reload keeps the box he is logging into.
  const offerKey = profileId ? addedOfferKey(profileId, today) : null
  const [takenOffers, setTakenOffers] = useState<Record<string, number>>({})
  useEffect(() => {
    let kept: Record<string, number> = {}
    try { kept = offerKey ? JSON.parse(localStorage.getItem(offerKey) ?? '{}') ?? {} : {} } catch { kept = {} }
    setTakenOffers(kept)
  }, [offerKey])
  const takeAddedOffer = (name: string, kg: number) => {
    setTakenOffers(prev => {
      const next = { ...prev, [name]: kg }
      try { if (offerKey) localStorage.setItem(offerKey, JSON.stringify(next)) } catch { /* storage blocked: today's screen only */ }
      return next
    })
  }
  const addedForRows = useMemo(() => ({ ...progressedAddedLoads, ...takenOffers }), [progressedAddedLoads, takenOffers])
  // THE STEP HE PICKED where the card asked "That looked easy last time. Go up X or Y today?" (his playbook, 19 Dec 2026):
  // kept for this date on this phone, like the added-load offer; the row, the boxes and the tick read the picked weight.
  const easyKey = profileId ? easyStepKey(profileId, today) : null
  const [easySteps, setEasySteps] = useState<Record<string, number>>({})
  useEffect(() => {
    setEasySteps(easyKey ? readEasySteps(profileId, today) : {})
  }, [easyKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const pickEasyStep = (name: string, kg: number) => {
    setEasySteps(prev => {
      const next = { ...prev, [name]: kg }
      try { if (easyKey) localStorage.setItem(easyKey, JSON.stringify(next)) } catch { /* storage blocked: today's screen only */ }
      return next
    })
  }
  const progressedLoads = useMemo(() => withEasySteps(progressedLoadsFromLog, progressionNotes, easySteps), [progressedLoadsFromLog, progressionNotes, easySteps])
  // Answered or dismissed THIS session. The durable record is on the profile;
  // this only stops the card lingering after a tap, since `profile` is a prop
  // and does not refetch mid-session.
  const [ceilingHandled, setCeilingHandled] = useState(false)
  // COMING BACK AFTER A BREAK (layoff.ts). Measured from the last working session
  // BEFORE today, so it stays on through today's own sets and is gone tomorrow. A
  // read that fails changes nothing: easing on a guess would be as wrong as not easing.
  const [layoff, setLayoff] = useState<LayoffStatus>(NO_LAYOFF)
  // WHETHER THAT READ LANDED (the lead's re-review of f88f3f0, item 2): NO_LAYOFF keeps its meaning for every other
  // reader (the card's easing never changes because a read is pending); only the calibration ramp asks this, and a read
  // not landed or failed is NOT KNOWN there: the ramp stands down and Finish re-anchors no block.
  const [layoffKnown, setLayoffKnown] = useState(false)
  useEffect(() => {
    setLayoffKnown(false)
    if (!profileId) { setLayoff(NO_LAYOFF); return }
    let cancelled = false
    getLastWorkingSessionDate(profileId, today)
      .then(last => { if (!cancelled) { setLayoff(layoffStatus(last, today)); setLayoffKnown(true) } })
      .catch(() => { if (!cancelled) setLayoff(NO_LAYOFF) })
    return () => { cancelled = true }
  }, [profileId, today])
  const layoffLine = layoffCardLine(layoff)
  // PER RAMP LIFT, WHETHER THE CARD EASES IT TODAY (item 1: the whole break or the lift's own gap), from the card's own
  // weights; null until they land. With the two reads' known-flags, ONE fact for the rows, Finish, the preview and today's
  // day in peek and the week view (ramp-today.ts rampTodayOf).
  // AN ANSWER COUNTS ONLY FOR THE BREAK IT WAS WORKED OUT ON (the lead's third review, E): the render after the break
  // read lands never uses an answer from the old one, and a recompute keeps the last landed answer until the new one lands.
  // THE ANSWER COUNTS ONLY FOR THE SESSION, DATE AND BREAK IT WAS WORKED OUT FOR (the lead's review of 158d55b, item 3;
  // useTodaysCardRows keeps its weights the same way): another day's or another break's answer is not known.
  // MATCHED ON THE SESSION'S KEY, NOT ITS OBJECT (13 Dec 2026, item 2): a week re-read or an in-place edit rebuilds the
  // workout object for the same session, and the ramp must not stand down and come back mid-session (cardSessionKey).
  const [cardRamp, setCardRamp] = useState<KeptCardAnswer<Record<string, boolean>> | null>(null)
  const rampToday = useMemo(() => rampTodayOf(
    keptCardAnswerFor(cardRamp, workout, today, layoff),
    layoffKnown, profile, adaptationsKnown), [cardRamp, layoff, workout, today, layoffKnown, profile, adaptationsKnown])
  // THE BUILD-UP EACH ROW DRAWS (L3): what a grid reports (a typed set 1 re-works it), else the row as the card shows it
  // (a ramp stood down, a rung rounded away). The warm-up chip's minutes are counted from these.
  const [reportedBuildUp, setReportedBuildUp] = useState<Record<string, number>>({})
  const reportBuildUp = useCallback((name: string, rows: number) => setReportedBuildUp(prev => (prev[name] === rows ? prev : { ...prev, [name]: rows })), [])
  const buildUpDrawn = useMemo(() => {
    const out = new Map<string, number>()
    for (const ex of workout?.exercises ?? []) {
      const r = formatRampSets(liveRowExercise(ex, { progressedLoads, progressedAddedLoads: addedForRows, layoff, profile, notes: progressionNotes, ramp: rampToday }).rowEx)
      out.set(ex.name, reportedBuildUp[ex.name] ?? (r && r.kind !== 'stale' ? r.sets.length : 0))
    }
    return out
  }, [workout, progressedLoads, addedForRows, layoff, profile, progressionNotes, reportedBuildUp, rampToday])
  // The number each lift stood at when he began it: a better price that lands after that waits for next time (keepBegun).
  useEffect(() => {
    if (!profileId || !workout || logs.length === 0) return
    const shown = Object.fromEntries(workout.exercises.flatMap(ex => {
      const kg = progressedLoads[ex.name] ?? ex.suggested_load_kg
      return kg != null && logs.some(l => l.exercise_name === ex.name) ? [[ex.name, kg]] : []
    }))
    void import('@/lib/card-hold').then(m => m.keepBegun(profileId, today, shown), () => {})
  }, [logs, workout, profileId, today]) // eslint-disable-line react-hooks/exhaustive-deps
  const breakStartDate = layoff.band !== 'none' ? addDays(today, -layoff.daysAway) : null
  const restartOffered = restartStillOffered(layoff.band, breakStartDate, planCreatedAt ? getLocalDateString(new Date(planCreatedAt)) : null)
  // "Not now" on the restart offer is remembered against THIS break (the date the last
  // session was on), so it never nags again for the same break and comes back for the next.
  const breakKey = profileId && restartOffered ? `fitplan_restart_offer_${profileId}_${breakStartDate}` : null
  const [restartDismissed, setRestartDismissed] = useState(false)
  const [restartBusy, setRestartBusy] = useState(false)
  const [restartError, setRestartError] = useState<string | null>(null)
  useEffect(() => {
    let dismissed = false
    try { dismissed = !!breakKey && localStorage.getItem(breakKey) === '1' } catch { /* storage blocked: offer again */ }
    setRestartDismissed(dismissed)
    setRestartError(null)
  }, [breakKey])
  const dismissRestart = () => {
    try { if (breakKey) localStorage.setItem(breakKey, '1') } catch { /* storage blocked: hidden for this visit only */ }
    setRestartDismissed(true)
  }
  const handleRestart = async () => {
    if (!onRestartPlan) return
    setRestartBusy(true)
    setRestartError(null)
    const failed = await onRestartPlan()
    setRestartBusy(false)
    if (failed) setRestartError(failed)
  }
  useEffect(() => {
    // TODAY'S CARD WEIGHTS: one library function (todays-card-weights.ts), so the coach's card reads the same number
    // the row shows (Builder E's ask, 28 Nov 2026). Here only the state it fills.
    let cancelled = false
    // THE LAST LANDED ANSWER STANDS UNTIL THE NEW ONE LANDS (E): a recompute mid-session (a week re-read, an in-place
    // edit, each of which rebuilds the workout object) does not flip the card to stood down and back, because the answer
    // is kept by the session's KEY (its day and focus), the date and the break read (keptCardAnswerFor, 13 Dec 2026), never
    // by the object. A recompute that fails clears it, so a stale answer never sits on the card (item 3).
    void todaysCardWeights({ profileId, today, liveWeek, workout, liveWeekPlan, mesocycle: shownPlan, planCreatedAt, currentWeek: currentMesoWeekObj, profile, layoff })
      .then(w => {
        if (cancelled) return
        setProgressedAddedLoads(w.added)
        setProgressedLoads(w.loads)
        setProgressionNotes(w.notes)
        setCardRamp(keepCardAnswer(workout, today, layoff, w.rampEased))
      })
      .catch(() => { if (!cancelled) setCardRamp(null) })
    return () => { cancelled = true }
  }, [profileId, liveWeek, workout, today, layoff, liveWeekPlan, shownPlan, planCreatedAt, currentMesoWeekObj])

  const tomorrowIdx = (DAY_ORDER.indexOf(todayName) + 1) % 7
  const tomorrowName = DAY_ORDER[tomorrowIdx]
  // Through the hook first, so a session MOVED onto tomorrow previews as
  // tomorrow's session and one moved off it previews as nothing; the plan's
  // own row answers only when nothing has happened to that date (or when
  // tomorrow falls outside the week the hook holds). Same source as the strip.
  // BY DATE, IN TOMORROW'S OWN WEEK (device test, 29 Nov 2026, B2): matched by name over Monday to Sunday, a Sunday's
  // "Tomorrow" previewed the Monday just gone.
  const tomorrowDate = addDays(today, 1)
  const tomorrowCell = weekTrain.days.find(d => d.date === tomorrowDate) ?? stripWeek.days.find(d => d.date === tomorrowDate)
  const tomorrowWorkout = tomorrowCell?.movedTo
    ? undefined
    : (tomorrowCell?.session ?? undefined) ?? planDaysForDate(tomorrowDate, today, liveWeekPlan, shownPlan, planCreatedAt).days.find(d => d.day === tomorrowName)
  // A DAY IS SCHEDULED IF IT SAYS IT IS. `is_scheduled` exists precisely
  // because "scheduled" was being inferred from the exercise count, which
  // makes an activity-shaped day — a walk, a swim, no exercises array —
  // invisible: the beginner's whole plan never appeared in tomorrow's preview.
  // Same expression dashboard-data.ts's streak input already uses, and the
  // fallback is for plans stored before the field existed.
  // Nothing is previewed for tomorrow while the plan is paused (15 Nov 2026, browser test: "Tomorrow · Monday Full Body
  // Power" under a paused plan).
  const tomorrowPreview = isScheduledDay(tomorrowWorkout) && !isPausedOn(addDays(today, 1), planPausedSince(profileId ?? ''))
    ? { dayName: tomorrowName, focus: tomorrowWorkout!.focus, detail: dayDetail(tomorrowWorkout!) }
    : undefined

  // DELIBERATELY STILL THE EXERCISE COUNT. "Train anyway" borrows another
  // day's PRESCRIPTION to do today, and an activity day has no exercises to
  // borrow — offering one here would open a session with nothing in it, which
  // is the defect this whole change exists to remove.
  // Each with its session's name, and never a session already trained this
  // week (run 5, M45) — the strip's own day states decide that.
  // AND A SESSION ALREADY DONE THIS WEEK IS OFFERED AS A REPEAT, with what training today costs above the choices
  // (28 Nov 2026, his "advise, then allow"): train-today.ts, the coach card's own picture.
  const trainAnywayPick = trainAnywayChoices({
    plan: liveWeekPlan,
    todayName,
    todayDate: today,
    week: weekTrain.days,
    borrowedOn: date => readBorrowedDay(profileId, date),
  })
  const trainAnyway = trainAnywayPick.options

  // THE SECOND-SPORT VOLUME NOTICE — Ashley's ruling, 6 Sep 2026: when a sport
  // counts as training load the plan comes down one recovery notch, the card
  // SAYS SO with the measured figure, and one tap reverts it. The figure is
  // measured, not the multiplier: two generations from the same seed that
  // differ only in keep_full_volume, so the gap is the notch and nothing else.
  // Costs nothing for anyone without a qualifying sport — the memo returns
  // before generating.
  // MEMOISED, and the reason is two full plan generations. volumeNotice builds
  // a fresh object every call, and volumeReduction below lists `volume` in its
  // dependencies — so for anyone with a qualifying second sport the memo was
  // busted on EVERY render and regenerated the whole mesocycle twice, at
  // roughly 80-190ms each, purely to render one percentage in a banner. Keyed
  // on the two things volumeNotice actually reads.
  // KEYED ON THE PROFILE OBJECT, not on the fields volumeNotice reads. Naming
  // recovery_capacity here was a raw read, and test:concurrent-activity refuses
  // one anywhere in this file for a good reason: a second sport has to reach
  // every reader of that field through effectiveRecoveryCapacity, or it reaches
  // some and not others. The profile reference is stable between renders, which
  // is all this needs — the churn came from `volume` being rebuilt each time,
  // not from the profile.
  const volume = useMemo(() => (profile ? volumeNotice(profile) : null), [profile])
  const volumeNames = volume ? volume.names.join(' and ') : ''
  // LOW RECOVERY RESTS SOME CHOSEN DAYS, AND SAYS WHICH (his ruling 22 Nov 2026, "b"). Read from the profile, so it is
  // true of a plan made before the ruling too, through the generator's own function.
  // The same never-again list generation decided the class day on (P3d item H), and a change to it re-reads (P3e item 3).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const recoveryRestDays = useMemo(() => (profile ? daysDroppedForRecovery(profile, exclusions) : []), [profile, exclusionsKey])
  // SEVEN CHOSEN DAYS ARE SIX AND A REST DAY (exercise-plan.ts restDayForSeven, 25 Dec 2026), said only where the plan he is
  // on trains exactly the other six: one built before it may still train that day, and a four-day plan he kept trains four.
  const seventhDay = profile && recoveryRestDays.length === 0 ? restDayForSeven(profile) : null
  const trainedDays = (currentMesoWeekObj?.days ?? []).filter(d => d.exercises.length > 0 || d.plannedActivity).map(d => d.day)
  const seventhRests = !!seventhDay && trainedDays.length === 6 && !trainedDays.includes(seventhDay)
  const [volumeBusy, setVolumeBusy] = useState(false)
  const [volumeError, setVolumeError] = useState<string | null>(null)
  /**
   * What the rebuild changed and what it could not, after the tap.
   *
   * TRANSIENT ON PURPOSE, and the limit is worth stating: unlike the shortened
   * marker (workout.shortened_to_minutes, which is stored on the day and so
   * survives a reload), this is component state and goes on refresh. The
   * session itself visibly changed and stays changed; what is lost on a reload
   * is only the list of slots that STAYED. Storing that needs a field on the
   * day, which is a persistence change this build did not take.
   */
  const dayEditKey = `${profileId ?? ''}:${today}`
  const [dayEdit, setDayEditState] = useState<DayEdit | null>(() => dayEditKept.get(dayEditKey) ?? null)
  const setDayEdit = (next: DayEdit | null) => {
    if (next) dayEditKept.set(dayEditKey, next); else dayEditKept.delete(dayEditKey)
    setDayEditState(next)
  }
  const [dayEditBusy, setDayEditBusy] = useState(false)
  const [dayEditError, setDayEditError] = useState<string | null>(null)
  // Another day, or another person, has its own (usually none).
  useEffect(() => { setDayEditState(dayEditKept.get(dayEditKey) ?? null); setDayEditError(null) }, [dayEditKey])
  // THE BUTTON IS DRAWN ONLY WHILE IT CAN WORK (24 Sep 2026: an Undo asks before it offers): it goes when the ten
  // minutes are up, and it is not drawn once a set has been logged since, because the put-back would refuse both.
  useEffect(() => {
    if (!dayEdit?.canUndo) return
    const expire = () => setDayEdit(dayEdit.note ? { ...dayEdit, canUndo: false } : null)
    const left = dayEdit.record.at + SCREEN_UNDO_WINDOW_MS - Date.now()
    if (left <= 0) { expire(); return }
    const t = setTimeout(expire, left)
    return () => clearTimeout(t)
  }, [dayEdit]) // eslint-disable-line react-hooks/exhaustive-deps
  const volumeReduction = useMemo(() => {
    if (!profile || !volume || volume.atFloor || !hasMesocycle) return null
    const activities = profile.concurrent_activities ?? []
    const variant = (keepFull: boolean): UserProfile => ({
      ...profile,
      concurrent_activities: activities.map(a => activityCountsAsLoad(a) ? { ...a, keep_full_volume: keepFull } : a),
    })
    const seededWeek = (p: UserProfile) => {
      setRandomSource(seededRngFromKey(`volume-notice:${profileId ?? 'anon'}`))
      const l = console.log; console.log = () => {}
      try {
        const meso = generateMesocycle(p)
        return meso.find(w => w.week_number === liveWeek && !w.is_deload) ?? meso.find(w => !w.is_deload)
      } finally { console.log = l; resetRandomSource() }
    }
    const full = countWorkingSets(seededWeek(variant(true)))
    const reduced = countWorkingSets(seededWeek(variant(false)))
    if (full <= 0 || reduced >= full) return null
    return { full, reduced, pct: Math.round((1 - reduced / full) * 100) }
  }, [profile, volume, hasMesocycle, liveWeek, profileId])
  const handleVolumeToggle = async (keepFull: boolean) => {
    if (!profile || !mesocycle || !onMesocycleUpdated || !onProfileChanged || volumeBusy) return
    setVolumeBusy(true)
    setVolumeError(null)
    try {
      // The SAVED profile is what a rebuild regenerates from; the days already
      // trained, and anything temporarily being eased off, come in the context.
      const saved = storedProfile ?? profile
      const context = await loadPlanEditContext(saved, mesocycle, planCreatedAt)
      const result = await onLatestPlan(profileId, mesocycle, plan => executeSecondSportVolume(saved, plan, exclusions, { keepFullVolume: keepFull, fromWeek: liveWeek }, context))
      if (result.receipt.failed.length > 0) { setVolumeError(result.receipt.failed[0].error); return }
      onMesocycleUpdated(result.mesocycle)
      onProfileChanged(result.profilePatch)
    } finally {
      setVolumeBusy(false)
    }
  }

  const handleBan = async (name: string) => {
    setBanBusy(name)
    try {
      await onBanExercise(name)
    } finally {
      setBanBusy(null)
    }
  }

  // THE PEEK ASKS THE SAME SOURCE AS EVERYTHING ELSE. It used to be
  // `liveWeekPlan.find(d => d.day === peekDay)` — the plan's raw weekday row,
  // which is the right answer only for a day nothing has happened to. It was
  // the one surface that never adopted the shared "what actually runs on this
  // date" answer (session-move.ts says so in its own header: "Everything now
  // asks sessionForDate").
  //
  // Ashley, 11 Sep 2026, from the live app: she moved Tuesday's session to
  // Wednesday, the week strip drew Tuesday as moved — correctly — and then
  // tapping Tuesday opened a card headed "TUESDAY · Push & Press" listing the
  // whole session, so she reported the move had not worked. It had. One day
  // was giving two answers, which is the one thing the strip and the day view
  // may never do.
  const peekCell = peekDate ? (stripWeek.days.find(d => d.date === peekDate) ?? weekTrain.days.find(d => d.date === peekDate) ?? null) : null
  const peekMovedTo = peekCell?.movedTo ?? null
  // A DAY BEFORE THE PLAN BEGAN HAS NO WORKOUT (his report 15 Nov 2026: a profile made on Sunday the 15th opened
  // "MONDAY · Push & Press" for Monday the 9th). The strip already drew it as before the plan; the fallback to the plan's
  // weekday row brought the session back. The cell is the answer, as it is everywhere else on this screen.
  const peekBeforePlan = peekCell?.state === 'before_plan'
  const peekWorkout = peekDay && !peekMovedTo && !peekBeforePlan
    // The cell's own session, looked up in the plan week ITS date falls in; a day next week is next week's.
    ? (peekCell ? peekCell.session ?? null : liveWeekPlan.find(d => d.day === peekDay))
    : null
  // THE PEEKED DAY AS IT WILL BE DRAWN (P3d, the lead's re-review item D): his jump block and stations stood down as
  // today's card stands them down, read in the day's own plan week. The stored day stays the edit target.
  const typesFactsFor = (planWeek: number | null | undefined) => ({ profile, ctx: typesCtxOf(shownPlan?.find(w => w.week_number === (planWeek ?? liveWeek))) })
  const peekTypesFacts = typesFactsFor(peekCell?.planWeek)
  const peekDrawn = withTypesStoodDown(peekWorkout ?? undefined, peekTypesFacts.profile, peekTypesFacts.ctx) ?? null
  // The peeked day's reference — a swap opened from the peek writes to the
  // row the session LIVES in (Monday's, for a session moved to Friday), and
  // a day swapped for football or rested on purpose opens none.
  const peekRef: SessionRef | null = peekCell ? sessionRefFromCell(peekCell, peekCell.planWeek ?? liveWeek) : null
  // EDITS ON A PEEKED DAY NEED ITS OWN PLAN WEEK (the review, 28 Nov 2026; kindRefFor's rule): a day whose week is not
  // known is never edited as if it were this week's. Display still falls back; changes do not.
  const peekEditRef: SessionRef | null = peekCell?.planWeek != null ? peekRef : null
  // THE DAY MENU'S "Delete this session" (5 Dec 2026): the day on screen (a peeked day, else today) when it holds a
  // session he added or any logged sets, or today when it borrowed another day's session ("Train anyway" / the coach's
  // train-today). A borrow with nothing logged is taken off by forgetting it, with its own Undo; it never touched the plan.
  const removeRef: SessionRef = peekEditRef ?? todayRef
  const removableHere = !!profileId && !!mesocycle && (isAddedSession(planRowOf(removeRef)) || workingOn(removeRef.date) > 0 || (!peekEditRef && !!borrowedDayName))
  const removeHere = async () => {
    setAddedRemoveLine(null)
    if (!peekEditRef && borrowedDayName && !isAddedSession(planRowOf(removeRef)) && workingOn(today) === 0) {
      const was = borrowedDayName
      // Forgotten through the store, whose listener moves the screen (the same road a borrow the coach makes takes).
      writeBorrowedDay(profileId, today, null)
      setAddedRemoveLine({ text: `Took ${was}'s session off today. Today is a rest day again.`, undo: () => { setBorrowedDayName(was); setAddedRemoveLine(null) } })
      return
    }
    await deleteDaySession(removeRef)
  }

  // The working sets logged on the peeked day (the week hook already holds
  // them) — "What you did" leads when there are any (run 5, M47).
  const peekDidLogs = peekCell?.workingLogs ?? []
  // A MISSED DAY SAYS SO, with the coach's three choices (run 7, M52). Each writes through the same function the
  // coach's card and the What happened sheet call; a write that does not land says so here.
  const peekWeekOf = (d: string) => getActiveMesocycleWeek(planCreatedAt, new Date(`${d}T12:00:00`), mesocycle?.length || 4)
  const peekMissed = peekCell && profileId
    ? missedDayView({ cell: peekCell, today, plan: liveWeekPlan, weekOf: peekWeekOf, moves: stripWeek.moves,
      trainedOn: d => (d === today && logs.length > 0) || ['done', 'partial'].includes(stripWeek.days.find(c => c.date === d)?.state ?? ''), markOn: d => markedDay(stripWeek.days.find(c => c.date === d)) })
    : null
  const [missedBusy, setMissedBusy] = useState(false)
  const [missedError, setMissedError] = useState<string | null>(null)
  useEffect(() => { setMissedError(null) }, [peekDate])
  // TWO DAYS CHANGED PLACES, said once with its Undo (his "Undo line" rulings; 31 Dec 2026).
  const [daysChanged, setDaysChanged] = useState<{ text: string; rows?: DayChangeRows } | null>(null)
  // Its Undo goes after ten minutes, as every Undo here does.
  useEffect(() => { if (!daysChanged) return; const t = setTimeout(() => setDaysChanged(null), 10 * 60_000); return () => clearTimeout(t) }, [daysChanged])
  const undoDaysChanged = async (rows: DayChangeRows) => {
    const r = logs.length > 0 && [...rows.writes.map(w => w.toDate), ...rows.writes.map(w => w.fromDate)].includes(today) ? 'changed' : await undoDayChange(profileId!, rows)
    setDaysChanged(r === 'done' ? { text: 'Put back as it was.' } : r === 'changed' ? { text: 'One of those days has changed since, so they stay as they are.' } : { text: "That didn't undo. Try again in a moment.", rows })
    refreshWeeks(); onLogsUpdated?.()
  }
  const runMissed = async (write: () => Promise<boolean>) => {
    setMissedBusy(true); setMissedError(null)
    let ok = false
    try { ok = await write() } catch (e) { console.error('[missed-day]', e) }
    setMissedBusy(false)
    if (!ok) { setMissedError("That didn't save, so nothing changed. Try again in a moment."); return }
    refreshWeeks(); onLogsUpdated?.()
  }

  // Turn 5: session-progress 2px line — total sets logged today across every
  // exercise on the live day, over total sets planned. Only meaningful (and
  // only rendered) for the live-session branch below; rest/recovery/peek
  // don't have a "sets" concept.
  const totalSetsPlanned = workout && !isRestDay && !isActiveRecovery ? workout.exercises.reduce((s, ex) => s + ex.sets, 0) : 0
  const heroCount = workout && !isRestDay && !isActiveRecovery ? sessionSetCount(workout, logs) : null
  const totalSetsLogged = workout && !isRestDay && !isActiveRecovery
    ? workout.exercises.reduce((s, ex) => s + setsFor(ex.id ?? getExerciseId(ex.name), ex.name).length, 0)
    : 0
  // Exercises with every working set in — the list's own "done" (2a), the same test its rows use.
  const exercisesDone = workout && !isRestDay && !isActiveRecovery
    ? workout.exercises.filter(ex => setsFor(ex.id ?? getExerciseId(ex.name), ex.name).length >= ex.sets).length
    : 0

  // How long today actually is, and whether that is materially less than the
  // length this person asked for (audit §6.5). `estimatedMinutes` was already
  // a WeekContextRow prop and documented in its header — it had simply never
  // been passed, so the "~52 min" chip it describes never rendered at all.
  const sessionEstimate = (() => {
    // THE HEADER SHOWS THE DAY THAT IS OPEN (test log L17). It printed today's
    // minutes while another day was being looked at: a 40-minute leg day read
    // "~22 min" because today was the short one. While peeking, the length is
    // the peeked day's — and the shortfall note, which is about TODAY's
    // session against the length asked for, is not shown at all.
    if (peekDay) {
      // The day as drawn (P3d item D): a stood-down jump block is not in its minutes either.
      const shown = peekDrawn && peekDrawn.exercises.length > 0 ? peekDrawn : null
      return { length: shown ? formatDayLength(dayLengthParts(shown)) : undefined, note: undefined }
    }
    if (!workout || workout.exercises.length === 0) return { length: undefined, note: undefined }
    const seconds = estimateDaySeconds(workout)
    // A DAY SOMEBODY SHORTENED SAYS SO. Otherwise the only trace of "I've only
    // got 25 minutes" is a session that is quietly two exercises thinner than
    // yesterday's, which reads as the app having lost something. The shortfall
    // warning is suppressed for exactly the same day (see the describer), so
    // this replaces it rather than stacking with it.
    //
    // AND IT NEVER STATES A LENGTH THE HEADER CONTRADICTS. A 48-minute session
    // asked down to 20 lands at 26, because the main lift is protected and
    // three exercises are the floor — so printing "shortened to 20 min" beside
    // this row's own "~26 min" would be the app arguing with itself. Found on
    // a real screen, 13 Sep 2026, by the browser driver comparing the two.
    const shortened = workout.shortened_to_minutes
    const actual = Math.round(seconds / 60)
    const shortenedLine = shortened == null ? null
      : actual <= shortened
        ? `Shortened to ${shortened} min for today. Your main lift is untouched, and it’s back to the full session next week.`
        : `Shortened for today — ${actual} min is as low as this one goes without touching your main lift. Back to the full session next week.`
    // THE DESCRIBER OWNS THE SUPPRESSION, not this branch. Both notes are
    // collected and joined rather than one short-circuiting the other, so the
    // exemption inside describeSessionShortfall is the only thing keeping "you
    // shortened this to 26 min" and "this runs shorter than the 45-60 you asked
    // for" off the same screen — which is what makes deleting that exemption
    // something a check can see.
    const shortfall = describeSessionShortfall(seconds, profile?.session_duration_preference, {
      isDeload: currentMesoWeekObj?.is_deload,
      lowRecovery: !!profile && effectiveRecoveryCapacity(profile) === 'low',
      shortenedToMinutes: shortened,
      lightened: workout.lightened_today === true,
      pathway: !!profile && isStartingOut(profile),
    })
    const lightenedLine = workout.lightened_today === true && shortened == null
      ? workout.exercises.some(e => e.eased_back === true) ? FIRST_BACK_LINE : workout.easing_back_until ? easingBackLine(shortDateOf(new Date(`${workout.easing_back_until}T12:00:00`))) : 'Made lighter for today. Back to the full session next week.'
      : null
    return {
      // Work and optional, apart — one helper, shared with the programme list
      // and Home (see dayLengthParts).
      length: formatDayLength(dayLengthParts(workout)),
      note: [shortenedLine, lightenedLine, shortfall?.note].filter(Boolean).join(' ') || undefined,
    }
  })()

  // THE TRAINER'S LINE FOR TODAY (design_handoff_app_polish, Exercise §3).
  // Assembled here rather than in ExerciseList because the three sources live
  // at three different levels — the progression note is state on this
  // component, the calibration cue is a per-row fact, and the coach note
  // belongs to the week. The PRECEDENCE between them is sessionNudge's, so it
  // can be asserted; this only supplies today's three candidates.
  const todayNudge = (() => {
    if (!workout || isRestDay || isActiveRecovery || peekWorkout) return null
    const groups = groupExercises(workout.exercises)
    const mainIdx = mainLiftGroupIndex(groups, workout.exercises)
    const mainGroup = mainIdx >= 0 ? groups[mainIdx] : null
    const mainLift = mainGroup && mainGroup.kind === 'single' ? mainGroup.ex : null
    const anchorIdx = currentMesoWeekObj?.isCalibrationWeek
      ? resolveCalibrationAnchorIndex(workout.exercises)
      : null
    // Only when the cue is attached to THIS lift — otherwise the nudge would
    // give an instruction for a row further down the list without saying so.
    const cueIsOnMainLift = anchorIdx != null && mainLift != null && workout.exercises[anchorIdx] === mainLift
    // THE CALIBRATION RAMP'S CUE wins on its main lift (calibration-ramp.ts), read off the row as the card shows it.
    const mainRampCue = mainLift
      ? rampCueFor(liveRowExercise(mainLift, { progressedLoads, progressedAddedLoads: {}, layoff, profile, notes: progressionNotes, ramp: rampToday }).rowEx)
      : null
    return sessionNudge({
      mainLiftName: mainLift?.name ?? null,
      // SAID ONCE (22 Dec 2026): it is on the lift's own card, so with that card open the line says the week's instead.
      progressionNote: mainLift && !openLifts.split('|').includes(mainLift.name)
        ? (blockHoldNoteToday(mainLift, progressedLoads[mainLift.name]) ?? progressionNotes[mainLift.name]?.note ?? null)
        : null,
      calibrationCue: mainRampCue ?? (cueIsOnMainLift
        ? calibrationCueText(mainLift!.suggested_load_kg != null, mainLift!.load_hold === 'stated_limit')
        : null),
      coachNote: weekNoteToday,
    })
  })()

  // TODAY'S SESSION, IN THE GLOWING CARD (tab polish, Exercise 2a, 31 Oct 2026) — only on the day's own session;
  // a peek, a rest day, a moved day or recovery has its own card below, and the card then says the week.
  const showsTodaysSession = !peekDay && !(isMovedAway && movedAwayTo) && !isRestDay && !isActiveRecovery && !!workout
  // START LIVES IN THE CARD (2a) — and the bar above the tab bar comes back
  // the moment the card has scrolled away, so Start is never off screen (the
  // reason it was docked on 6 Sep). Watched, never guessed.
  const heroStartRef = useRef<HTMLButtonElement | null>(null)
  const [heroStartInView, setHeroStartInView] = useState(true)
  // A cardio workout being recorded, or ended and waiting to be logged, is the one thing to act on: its own "Log walk"
  // sat under the floating Start (the tester's a17, Dec 2026).
  const recordingOpen = useRecording() !== null
  useEffect(() => {
    const el = heroStartRef.current
    if (!el || typeof IntersectionObserver === 'undefined') { setHeroStartInView(true); return }
    const io = new IntersectionObserver(([e]) => setHeroStartInView(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [showsTodaysSession, status, weekOpen])
  const focusWords = workout?.focus?.trim().split(/\s+/) ?? []
  // HIS OWN WORKOUT GOING ON NOW, or standing in for today's session (22 Dec 2026): then it is over the session's card,
  // because it is what today is.
  const ownNow = (
    <OwnWorkoutNow
      profileId={profileId}
      today={today}
      weekNumber={liveWeek}
      planHasSession={!!workout && (workout.exercises.length > 0 || !!workout.plannedActivity) && !(isMovedAway && movedAwayTo)}
      equipmentAccess={profile?.equipment_access}
      profile={profile}
      exclusions={exclusions}
      swappedFor={swappedToday}
    />
  )
  const heroLeft = showsTodaysSession ? (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="on-body whitespace-nowrap text-[0.8125rem] font-semibold text-primary-text">
            {/* TODAY IS TODAY'S NAME even when another day's session is borrowed onto it (user
                test 8 Oct 2026, finding 16). */}
            {status === 'running' ? 'Today · in progress' : `Today · ${todayName}`}
          </span>
          {devOverrideDay && (
            <span className="text-[0.625rem] font-mono px-1.5 py-0.5 rounded border border-[color:var(--role-warn-border)] bg-[color:var(--role-warn-bg)] text-[color:var(--role-warn-text)]">
              DEV · {devOverrideDay}
            </span>
          )}
          {tourPracticeDay && (
            <span className="text-[0.625rem] text-muted-foreground italic" data-testid="tour-practice-day">{tourPracticeDay}&apos;s session · practice</span>
          )}
          {borrowedDayName && (
            <span className="text-[0.625rem] text-muted-foreground italic" data-testid="borrowed-from">{borrowedDayName}&apos;s session</span>
          )}
        </div>
        {/* THE RIGHT OF THE KICKER (Exercise Week X1/X1b, his 12 Nov 2026 handoff): the day's length before it starts,
            the sets done while it runs (the one capped count, his 1 Nov "Sets done"), "Done" once finished. */}
        {status === 'running' && heroCount ? (
          <span className="flex shrink-0 items-center gap-3 whitespace-nowrap text-[0.75rem] text-text-tertiary">
            {/* THE LIVE HEART RATE (option 3): while a paired strap is sending. */}
            <LiveHeart />
            <span data-testid="hero-sets"><span className="tabular-mono">{heroCount.logged} of {heroCount.planned}</span> sets</span>
          </span>
        ) : status === 'finished' ? (
          <span className="shrink-0 whitespace-nowrap text-[0.6875rem] text-text-tertiary" data-testid="hero-status">Done</span>
        ) : sessionEstimate.length ? (
          <span className="on-body flex shrink-0 items-center gap-1 whitespace-nowrap text-[0.8125rem]" data-testid="hero-length">
            <Clock className="size-3.5" aria-hidden /> {sessionEstimate.length}
          </span>
        ) : null}
      </div>
      {/* THE NAME, ITS LAST WORD LIT. NO META LINE UNDER IT: his 12 Nov 2026 ruling, "remove the ring and the three
          lines of text here and leave the rest" (kicker, time, name, Start). */}
      <p className="on-body mt-3 max-w-[13rem] break-words text-[2.375rem] font-bold leading-none tracking-[-.04em]" data-testid="hero-focus">
        {focusWords.join(' ')}
      </p>
      {/* THE REASON BESIDE THE NUMBER (audit §6.5): "why is it shorter than I asked for", always visible,
          never behind an expander, under the length it explains. */}
      {sessionEstimate.note && (
        <p className="mt-1 text-xs leading-[1.5] text-muted-foreground" data-testid="session-length-note">{sessionEstimate.note}</p>
      )}
      {/* HOW FAR THROUGH, once it has begun — the same count as the strip, Home and the coach. */}
      {heroCount && status === 'running' && (
        <div className="mt-3.5 h-1 overflow-hidden rounded-full" style={{ background: 'var(--hairline)' }} data-testid="hero-progress" aria-hidden>
          <div className="h-1 rounded-full" style={{ width: `${heroCount.planned > 0 ? Math.min(100, (heroCount.logged / heroCount.planned) * 100) : 0}%`, background: 'var(--primary)', boxShadow: '0 0 8px rgba(var(--glow-rgb), .8)' }} />
        </div>
      )}
      {status === 'idle' && (
        // A swapped day keeps the way in and loses the pretence: "Start" on a
        // session she has already replaced is the app telling her it did not hear.
        <>
        <Button
          ref={heroStartRef}
          className={notThisSession ? 'mt-6 h-[54px] w-full rounded-full text-[0.9375rem] font-semibold' : `mt-6 ${PRIMARY_CTA_CLASS}`}
          style={notThisSession ? undefined : PRIMARY_CTA_STYLE}
          variant={notThisSession ? 'outline' : 'default'}
          onClick={start}
          data-testid="hero-start"
        >
          {notThisSession ? 'Train it anyway' : 'Start session'}
        </Button>
        {startRefused && <p role="alert" className="mt-2 text-[0.8125rem]" data-testid="start-refused">{startRefused}</p>}
        </>
      )}
      {/* THE READINESS CHECK-IN (his 15 Dec 2026 "When signs look off", one tap since his 24 Dec "this big wall of
          questioning"): under Start, drawn only when the app sees signs, before today's session starts; the controller
          decides whether to ask. */}
      {readiness && (
        <Suspense fallback={null}>
          <ReadinessCheckin readiness={readiness} dayKey={`${today}:${todayRef.planDayName ?? ''}`}
            open={status === 'idle' && loggedWorkingToday === 0}
            onHurts={() => { setTightAtHurt(true); setTightOpen(true) }} />
        </Suspense>
      )}
      {/* ONE FINISH ON SCREEN (22 Dec 2026): with every set logged the fixed button is Finish, so the card says where he
          is, in the same height, and nothing under it moves. */}
      {status === 'running' && finishBelow && (
        <p className="mt-3.5 flex h-12 items-center text-[0.875rem] font-semibold text-primary-text" data-testid="hero-all-logged">Every set is logged.</p>
      )}
      {status === 'running' && !finishBelow && (
        <>
          <button
            type="button"
            className="mt-3.5 flex h-12 w-full items-center justify-center rounded-[14px] text-[0.875rem] font-semibold text-primary-text"
            style={{ border: '1px solid rgba(var(--glow-rgb), .45)' }}
            onClick={() => requestFinish()}>Finish session</button>
          {/* The line between a look and a workout, said before Finish is
              tapped: with nothing logged, Finish closes the screen and counts
              nothing. Only when the app KNOWS nothing is logged (H20). */}
          {totalSetsLogged === 0 && setsKnown && (
            <p className="mt-2 text-xs leading-[1.5] text-muted-foreground">
              Nothing logged yet — finishing now closes this screen without counting a workout. Log a set and it counts.
            </p>
          )}
        </>
      )}
      {/* A FINISHED SESSION LOOKS FINISHED (runs 3-4, LOW): it says so, with
          the count when it closed short (Ashley, 10 Oct 2026), and opens the
          summary when there is one to open. */}
      {status === 'finished' && (
        <button
          type="button"
          className="mt-3.5 flex min-h-11 w-full items-center justify-between gap-2 text-left text-[0.8125rem] font-semibold text-primary-text disabled:text-muted-foreground"
          data-testid="session-finished"
          disabled={!summaryData}
          onClick={() => setSummaryOpen(true)}
        >
          {`✓ ${finishedShort ? `Done · ${finishedShort}` : 'Session finished'}${summaryData ? ' · View summary' : ''}`}
          {summaryData && <ChevronRight className="size-3.5 shrink-0" aria-hidden />}
        </button>
      )}
      {/* THE READ FAILED, AND THE SCREEN SAYS SO — H20. The sets drawn below
          are the phone's own copy; the sentence is chosen by what is TRUE. */}
      {loadState === 'failed' && (
        <p role="status" data-testid="sets-reconnecting" className="mt-2 text-xs leading-[1.5] text-[color:var(--role-warn-text)]">
          {reconnectingLine(setsKnown || logs.length > 0)}
        </p>
      )}
    </div>
  ) : undefined

  // THE COACH LINE, BY LOGGED SET (2a): one sentence about the exercise she is
  // on, built from the plan's own numbers and what she logged
  // (exercise-coach-line.ts) — and the tab's own line when the sets give
  // nothing to say. "Probe" only in a calibration week, on the lift the
  // calibration cue is attached to.
  const coachLine = (() => {
    if (!showsTodaysSession || !workout) return null
    // Finished, short or not, there is no next set to coach: "Set 1 done. Set 2 next." under a session she has ended
    // was the screen not hearing her (1 Nov 2026, whole-app test #6). The finish card says the count.
    if (status === 'finished') return null
    const exs = workout.exercises
    const groups = groupExercises(exs)
    const inSuperset = new Set(groups.flatMap(g => (g.kind === 'superset' ? g.members.map(m => m.exIndex) : [])))
    const rows = exs.map(ex => liveRowExercise(ex, { progressedLoads, progressedAddedLoads: addedForRows, layoff, profile, notes: progressionNotes, ramp: rampToday }).rowEx)
    const anchor = currentMesoWeekObj?.isCalibrationWeek ? resolveCalibrationAnchorIndex(exs) : null
    const anchorEntry = anchor != null ? getExerciseEntry(rows[anchor].name) : null
    const probeIndex = anchor != null && rows[anchor].suggested_load_kg != null && !!anchorEntry && isExternallyLoaded(anchorEntry) ? anchor : null
    return exerciseCoachLine({
      exercises: rows.map((ex, i) => ({
        name: ex.name,
        sets: ex.sets,
        reps: ex.reps,
        loadKg: ex.suggested_load_kg ?? null,
        unit: (ex.suggested_load ? splitLoadDisplay(ex.suggested_load)?.unit : null) ?? 'kg',
        perSetLoadKg: ex.per_set_load?.map(s => s.load_kg),
        addedLoadKg: ex.suggested_added_load_kg ?? null,
        assistanceKg: ex.suggested_assistance_kg ?? null,
        inSuperset: inSuperset.has(i),
      })),
      logged: exs.map(ex => setsFor(ex.id ?? getExerciseId(ex.name), ex.name)),
      probeIndex,
      // The lift logged last (recentLiftIndex, the list's own answer).
      recentIndex: recentLiftIndex(exs, restLabel, planLogs),
      probeAtLimit: probeIndex != null && rows[probeIndex].load_hold === 'stated_limit',
      fallback: todayNudge?.text ?? null,
      carry: carriedWeightFor,
    })
  })()
  // THE WATCH (27 Nov 2026; his vision: "On a weight workout see 'next exercise 3x10 bench press @100kg' then start rest
  // from watch, start next set"; docs/plans/watch-app.md W3). The watch is sent the rows this tab draws, today's
  // weights and all, never the plan's own; WatchLink (phone app only) sends them and saves the watch's sets with this
  // list's own ticks.
  // A DAY SWAPPED FOR SOMETHING ELSE IS NOT THE PLAN'S SESSION ON THE WATCH (WA1: "the watch shows the plan's session")
  // until he trains it anyway (the session then runs).
  // The swap's own flag, never the day's state: a day he has logged his own workout on reads "done", and his workout must
  // stay the watch's after he finishes it (found by verify:watch-own).
  const planOnWatchToday = showsTodaysSession && !!workout && (!(swappedToday || todayCell?.swappedForActivity) || status !== 'idle')
  const watchRows: WatchRow[] | null = planOnWatchToday && workout && isPhoneApp()
    ? workout.exercises.map(ex => {
        const { rowEx } = liveRowExercise(ex, { progressedLoads, progressedAddedLoads: addedForRows, layoff, profile, notes: progressionNotes, ramp: rampToday })
        const id = ex.id ?? getExerciseId(ex.name)
        const done = setsFor(id, ex.name).length
        // A DAY WHOSE SETS CLIMB (82.5, 90, 97.5 in a strength week) sends the NEXT set's own weight, the one its row's box
        // saves; the row's headline is the top set's (11 Dec 2026, found by verify:watch-sets in a strength week: the
        // watch showed 97.5 while the phone saved set 1 at 82.5, on main too).
        const nextSetKg = rowEx.per_set_load?.find(s => s.set_number === done + 1)?.load_kg
        const suggestedLoad = nextSetKg != null && rowEx.suggested_load ? rowEx.suggested_load.replace(/\d+(?:\.\d+)?/, String(nextSetKg)) : rowEx.suggested_load
        return {
          id, name: rowEx.name, sets: rowEx.sets, reps: rowEx.reps,
          suggestedLoad, addedLoadKg: rowEx.suggested_added_load_kg ?? null,
          restSeconds: parseRestSeconds(rowEx.rest ?? '60s'), done,
          // The notch the watch's − / + moves the weight by (his "Adjust reps and weight"): the implement's own.
          // His report 3 Dec 2026 (14 kg jumped to 16): 1 kg for dumbbells and kettlebells, the implement's notch otherwise.
          stepKg: (() => { const entry = getExerciseEntry(rowEx.name); if (!entry) return undefined; const mode = loadingMode(entry); return mode === 'dumbbell' || mode === 'single_implement' ? 1 : plateStepKg(mode) })(),
          // THE BUILD-UP (his gym report 1 Dec 2026: the watch went straight to the working sets): the row SetGrid draws,
          // worked into warm-up rows by the watch's own download (WatchLink, watch-ramp.ts).
          rampFrom: rowEx,
          ...(asksEffort(ex, currentMesoWeekObj) ? { askEffort: true } : {}),
          // A HOLD (his live session 4 Dec 2026): seconds on the watch, run there; each side for a one-sided hold.
          ...(rowEx.prescription_type === 'time' ? { timed: true, ...(getExerciseEntry(rowEx.name)?.unilateral ? { perSide: true } : {}) } : {}),
        }
      })
    : null

  // HIS OWN WORKOUTS FOR THE WATCH (WA1, watch-own.ts): read off this phone's own record of them, kept live.
  // Its own download, the phone app only (off the first paint, test:bundle).
  const [ownMod, setOwnMod] = useState<typeof import('@/lib/watch-own') | null>(null)
  useEffect(() => { if (isPhoneApp()) void import('@/lib/watch-own').then(m => setOwnMod(() => m)).catch(() => {}) }, [])
  const [ownSeen, setOwnSeen] = useState(0)
  useEffect(() => { const a = subscribeOwnWorkouts(() => setOwnSeen(n => n + 1)); const b = subscribeOwnPlans(() => setOwnSeen(n => n + 1)); return () => { a(); b() } }, [])
  void ownSeen
  // (Waiting for a GP, none of his own workouts go to the watch: the plan's walk does.)
  noteGpHold(storedProfile ?? profile)
  const ownHeld = !!profile && waitsForGp(profile)
  const watchOwnPlans = isPhoneApp() && profileId && !ownHeld ? ownPlans(profileId) : []
  const watchOwn = ownMod && isPhoneApp() && profileId && !peekDay && !ownHeld
    ? ownMod.watchOwnToday({ today, planShown: planOnWatchToday && !!workout && (workout.exercises.length > 0 || !!workout.plannedActivity) && !isMovedAway, workouts: loadOwnWorkouts(profileId), plans: watchOwnPlans })
    : null
  watchOwnInsteadRef.current = watchOwn?.mode === 'instead'

  // THE WEEK AHEAD FOR THE WATCH (27 Nov 2026, the gym-floor review): the strip's next six days with a session, at the
  // plan's own weights, so the watch has tomorrow's session with the phone in the locker. Read off the strip only
  // while it shows the days from today (paging it back must not send the watch an older week).
  const watchAheadKept = useRef<WatchDay[]>([])
  const watchAhead: WatchDay[] = (() => {
    if (!isPhoneApp()) return []
    if (stripOffset !== 0) return watchAheadKept.current
    const days = stripWeek.days
      .filter(d => d.date > today && !!d.session && (d.session.exercises.length > 0 || !!d.session.plannedActivity) && !d.movedTo && !d.swappedForActivity && !d.markedMissed && !d.deliberateRest)
      .map(d => ({
        date: d.date,
        title: d.session!.focus?.trim() || 'Session',
        cardio: watchCardioOf(d.session!.plannedActivity),
        rows: d.session!.exercises.map(ex => {
          const { rowEx } = liveRowExercise(ex, { progressedLoads: {}, progressedAddedLoads: {}, layoff: NO_LAYOFF, profile })
          const entry = getExerciseEntry(rowEx.name)
          return {
            id: ex.id ?? getExerciseId(ex.name), name: rowEx.name, sets: rowEx.sets, reps: rowEx.reps,
            suggestedLoad: rowEx.suggested_load, addedLoadKg: rowEx.suggested_added_load_kg ?? null,
            restSeconds: parseRestSeconds(rowEx.rest ?? '60s'), done: 0,
            stepKg: entry ? plateStepKg(loadingMode(entry), rowEx.suggested_load_kg ?? undefined) : undefined,
            rampFrom: rowEx,
            ...(rowEx.prescription_type === 'time' ? { timed: true, ...(entry?.unilateral ? { perSide: true } : {}) } : {}),
          }
        }),
      }))
    // HIS OWN WORKOUTS PUT ON THE DAYS AHEAD (WA1), a weekly one's every date: after the plan's session on its day,
    // alone on a day the plan's is swapped away.
    const merged: WatchDay[] = []
    for (const d of stripWeek.days.filter(x => x.date > today)) {
      const plan = days.find(x => x.date === d.date)
      const own = ownMod ? ownMod.watchOwnDay(d.date, watchOwnPlans) : []
      if (!plan && own.length === 0) continue
      merged.push({
        date: d.date, title: plan?.title ?? own[0].name, cardio: plan?.cardio ?? null,
        rows: [...(plan?.rows ?? []), ...own.flatMap(o => o.rows)],
        circuit: own.find(o => o.circuit)?.circuit ?? null,
      })
    }
    watchAheadKept.current = merged
    return merged
  })()

  // TODAY'S PLANNED CARDIO FOR THE WATCH (27 Nov 2026): the session the card shows, its rounds or minutes. Not on a day
  // moved away or swapped for something else; the watch logs it under the plan's own name, so the day reads done.
  // With TODAY'S CHANGE made on the card (fewer rounds, shorter), so the wrist runs what the card says; logged under the
  // plan's name either way.
  const [todayChangeSeen, setTodayChangeSeen] = useState(0)
  useEffect(() => subscribeTodayChange(() => setTodayChangeSeen(n => n + 1)), [])
  void todayChangeSeen
  const plannedToday = workout?.plannedActivity
  /** A different kind today, and the way back: on the session's own page, and on the day that became a walk (no exercises). */
  const kindNote = (
    <>
      {kindTodayOf(workout) && mesocycle && (
        <div className="space-y-1 rounded-lg border border-border/60 p-3" data-testid="kind-today-note">
          <p className="text-xs text-muted-foreground">{describeKindToday(mesocycle, liveWeek, todayRef.planDayName)}</p>
          <Button size="sm" variant="outline" className="min-h-11" disabled={kindBusy} onClick={() => void kindUndo()} data-testid="kind-today-undo">{kindTodayOf(workout)?.addedAfter ? 'Take the added block off' : 'Put my planned session back'}</Button>
        </div>
      )}
      {kindError && <p className="text-xs text-destructive" data-testid="kind-today-error">{kindError}</p>}
    </>
  )
  const watchTodayCardio = isPhoneApp() && !peekDay && !isMovedAway && !todayCell?.swappedForActivity && plannedToday
    ? watchCardioOf(withTodayChange(plannedToday, readTodayChange(profileId ?? 'anon', today, plannedToday.activity))) : null

  /** The line on screen is the week's note — so the week row must not print it again, and its chevron opens the rest. */
  const lineIsWeekNote = coachLine?.source === 'fallback' && todayNudge?.source === 'week-note'
  const weekPhase = weekPhaseLine(currentMesoWeekObj?.block_number, currentMesoWeekObj?.phase_label, { isDeload: currentMesoWeekObj?.is_deload, isCalibrationWeek: currentMesoWeekObj?.isCalibrationWeek })

  // A PLAN THAT WAS NEVER SAVED HAS NO DAY TO TRACK (AI testers, 4 Dec 2026): when setup's save is refused the plan lives
  // in memory with no profile id, the session's date is empty, and the strip drew "NaN" days, "Invalid Date – Invalid
  // Date" and a rest-day card on a training day. With nowhere to keep a set or a week, the screen says so, and the plan
  // itself is still one tap away. After every hook above, so the hook order never changes.
  if (!today) {
    return (
      <div className="space-y-3">
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4" role="status" data-testid="plan-not-saved">
        <p className="text-[0.9375rem] font-semibold">Your plan isn't saved yet</p>
        <p className="text-[0.8125rem] text-muted-foreground">{PLAN_NOT_SAVED_LINE}</p>
        {onOpenProgram && (
          <Button variant="outline" className="min-h-11" onClick={onOpenProgram} data-testid="plan-not-saved-program">See the plan<ChevronRight className="size-4" aria-hidden /></Button>
        )}
      </div>
      {gpCard}
      {notices}
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {liveWeekResolved.missing && (
        <p className="px-1 text-[0.75rem] text-muted-foreground" role="status" data-testid="base-week-fallback">{baseWeekLine(liveWeek)}</p>
      )}
      <WeekContextRow
        days={stripWeek.days}
        todayName={todayName}
        todayDate={today}
        selectedDate={peekDate ?? today}
        onSelectDate={openPeek}
        onPage={pageStrip}
        onBackToToday={stripOffset !== 0 ? () => { setPeekDate(null); setStripOffset(0) } : undefined}
        weekNumber={liveWeek}
        totalWeeks={totalWeeks}
        blockNumber={currentMesoWeekObj?.block_number}
        phaseLabel={currentMesoWeekObj?.phase_label}
        isDeload={currentMesoWeekObj?.is_deload}
        isCalibrationWeek={currentMesoWeekObj?.isCalibrationWeek}
        phaseFocus={currentMesoWeekObj?.phase_focus}
        coachNote={weekNoteToday ?? undefined}
        onOpenProgram={onOpenProgram}
        onOpenSessionHistory={onOpenSessionHistory}
        onOpenWhatHappened={profileId ? openWhatHappened : undefined}
        onRemoveAddedSession={removableHere ? () => { void removeHere() } : undefined}
        coachNoteShownBelow={lineIsWeekNote}
        expanded={weekNotesOpen}
        onToggleExpanded={setWeekNotesOpen}
        aboveNote={gpCard}
        hero={heroLeft}
        body={heroLeft ? <BodyStage place="session" sex={bodyFor(profile?.gender)} exercises={workout?.exercises} /> : undefined}
        aboveHero={swappedToday ? ownNow : undefined}
        weekOpen={weekOpen}
        onToggleWeek={() => { setWeekOpen(o => !o); setPeekDate(null) }}
        weekSummary={{
          range: weekRangeLabel(weekTrain.days.map(d => d.date)),
          line: (
            <>
              <span className="text-muted-foreground">
                <span className="tabular-mono font-bold text-foreground">{weekTrain.sessionsDone}</span> of{' '}
                <span className="tabular-mono font-bold text-foreground">{weekTrain.sessionsPlanned}</span> sessions done
              </span>
              {weekPhase ? <span className="truncate text-right text-[0.75rem] text-muted-foreground" data-testid="week-view-phase">{weekPhase}</span> : null}
            </>
          ),
        }}
      />
      {notices}
      {/* A CARDIO WORKOUT OPEN NOW (27 Nov 2026): at the top, whatever day is showing. Started from the day's Start. */}
      <ActiveCardio profileId={profileId} today={today} profile={profile} />
      {/* HIS OWN WORKOUT GOING ON NOW (his live report, 20 Dec 2026): at the top too, above a rest day's card. */}
      {!swappedToday && ownNow}
      <Suspense fallback={null}>
      <WhatHappenedSheet
        // THE TOUR'S STOP OPENS IT (22 Nov 2026): on today, or on the practice session's day when today has nothing.
        target={whatHappened ?? tourWhatHappened}
        onClose={() => setWhatHappened(null)}
        onDaysChanged={setDaysChanged}
        profileId={profileId}
        today={today}
        // THE PLAN WEEK THE DAY IS IN (fix 8's review, 3c): a day in the next plan week, reached from its peek, is read
        // in that week's own days, never this week's row for its weekday; and its strip cell says what was declared.
        plan={(() => { const d = (whatHappened ?? tourWhatHappened)?.date; return d ? planDaysForDate(d, today, liveWeekPlan, shownPlan, planCreatedAt).days : liveWeekPlan })()}
        weekDays={weekTrain.days}
        laterCells={stripWeek.days}
        moves={weekTrain.moves}
        weekOf={d => getActiveMesocycleWeek(planCreatedAt, new Date(`${d}T12:00:00`), mesocycle?.length || 4)}
        weekNumber={liveWeek}
        onChanged={() => { refreshWeeks(); onLogsUpdated?.() }}
        onShorten={shortenToday}
        onLighter={lighterToday}
        onLighterPlan={lighterPlan}
        onRebuild={rebuildToday}
        // Waiting for a GP: no other kind of session is offered (and the builder refuses one).
        kindOptions={profile && !ownHeld ? sessionKindsFor(profile) : []}
        onKindPlan={kindPlan}
        onKindConfirm={kindConfirm}
        onRemoveAdded={(() => {
          const d = (whatHappened ?? tourWhatHappened)?.date
          const ref = d === today ? todayRef : peekEditRef && peekEditRef.date === d ? peekEditRef : null
          return ref && isAddedSession(planRowOf(ref)) ? () => removeAddedSessionAt(ref) : undefined
        })()}
      />
      </Suspense>
      <Suspense fallback={null}>
      <AddExerciseSheet
        // A REST OR RECOVERY DAY TOO (advise, then allow, fix 11): an empty day takes the exercise and becomes a training
        // day, the reason said on the card first.
        target={addOpen ? (() => {
          // The day it is aimed at (fix 10): today's session, or a peeked day's (its own session, in its own week).
          const sessionDay = editRefOverride ? editRefOverride.session : workout
          return sessionDay && sessionDay.exercises.length > 0
            ? { dayName: eref.sayDay, day: sessionDay, noBlock: eref.date < today }
            : { dayName: eref.sayDay, day: sessionDay ?? { day: eref.planDayName, focus: 'Rest', exercises: [] }, note: restDayAdditionNote(eref.sayDay, 'today'), blockNote: restDayAdditionNote(eref.sayDay, 'permanent'), noBlock: eref.date < today }
        })() : null}
        onClose={() => { setAddOpen(false); setEditRefOverride(null) }}
        profile={addOpen && profile ? forWeek(profile, mesocycle?.find(w => w.week_number === eref.weekNumber), planCreatedAt) : profile}
        exclusions={exclusions}
        latestDate={lastDayOfBlock(mesocycle ?? [], eref.weekNumber, planCreatedAt)}
        onConfirm={addExercise}
        impactFor={additionImpact}
        startsAt={additionStartsAt}
      />
      </Suspense>
      <Suspense fallback={null}>
      {doseTarget && (() => {
        const t = editTarget(doseTarget.ref)
        const planDay = t.ok ? t.planDayName : doseTarget.ref.planDayName
        const ex = mesocycle?.find(w => w.week_number === doseTarget.ref.weekNumber)?.days.find(d => d.day === planDay)?.exercises[doseTarget.exIndex]
        // The weight the card shows: today's is worked out from the log (progressedLoads), another day's is the plan's.
        const isToday = doseTarget.ref.date === todayRef.date
        // EXACTLY THE NUMBER THE ROW DRAWS (the review, MUST 3): today's through the row's own function (progression,
        // break easing, the ceiling clamp), another day's the plan's.
        const shownKg = ex?.suggested_load_kg == null ? null
          : isToday ? (liveRowExercise(ex, { progressedLoads, progressedAddedLoads: addedForRows, layoff, profile, notes: progressionNotes, ramp: rampToday }).rowEx.suggested_load_kg ?? ex.suggested_load_kg)
          : ex.suggested_load_kg
        const easedNote = isToday && ex && layoff.band !== 'none' && progressionNotes[ex.name]?.note
          ? `Your card had eased it after time off (${progressionNotes[ex.name].note}). If last time felt easy, going back is fine; if not, one session at the eased weight first is the safer step.`
          : null
        // THE LAST DAY THE CHANGE REACHES (MUST 1): the day for "Just today", the block's last day for "Whole block".
        const latestFor = (scope: SwapScope) => scope === 'today' ? doseTarget.ref.date : lastDayOfBlock(mesocycle ?? [], doseTarget.ref.weekNumber, planCreatedAt)
        return (
          <DoseSheet
            target={ex ? { dayName: doseTarget.ref.sayDay, exercise: ex, shownKg, noBlock: doseTarget.ref.date < today,
              testingWeek: !!mesocycle?.find(w => w.week_number === doseTarget.ref.weekNumber)?.isCalibrationWeek,
              deloadWeek: !!mesocycle?.find(w => w.week_number === doseTarget.ref.weekNumber)?.is_deload,
              mainLift: mesocycle?.find(w => w.week_number === doseTarget.ref.weekNumber)?.days.find(d => d.day === planDay)?.exercises.find(e => e.tier === 'tier_1_primary') ?? null } : null}
            profile={profile ?? null}
            onClose={() => setDoseTarget(null)}
            onSave={async (sets, reps, kg, scope) => {
              if (!profile || !mesocycle || !ex) return 'No plan to edit.'
              if (!t.ok) return t.refusal
              // Loaded with the sheet, never on first paint (test:bundle).
              const { changeExerciseDose, changeExerciseWeight, writeRepRange } = await import('@/lib/exercise-dose')
              const base = { profile, weekNumber: doseTarget.ref.weekNumber, dayName: planDay, exIndex: doseTarget.exIndex, scope }
              const doseMoved = sets !== ex.sets || (reps != null && writeRepRange(reps) !== ex.reps)
              let next = mesocycle
              let said: string[] = []
              if (doseMoved) {
                const r = changeExerciseDose({ ...base, mesocycle: next, sets, reps })
                if (!r.changed) return sayDayIn(r.refusal ?? "That didn't change anything.", doseTarget.ref)
                next = r.mesocycle
              }
              if (kg != null) {
                const w = changeExerciseWeight({ ...base, mesocycle: next, kg, fromKg: shownKg ?? kg, latestDate: latestFor(scope), easedNote })
                if (!w.changed) return sayDayIn(w.refusal ?? "That didn't change anything.", doseTarget.ref)
                next = w.mesocycle
                // What the rounding or the testing week did to his number, said on the line beside the Undo (SHOULD 6).
                said = w.advice.filter(a => /isn't a weight your kit makes|testing week/.test(a))
              }
              const now = next.find(w => w.week_number === doseTarget.ref.weekNumber)?.days.find(d => d.day === planDay)?.exercises[doseTarget.exIndex]
              const nowLine = now ? `${now.sets} × ${now.reps}${now.suggested_load_kg != null && kg != null ? ` at ${now.suggested_load_kg} kg` : ''}` : ''
              return applySessionEdit({ mesocycle: next, changed: true }, scope, `Changed ${ex.name} to ${nowLine}.`, said.length > 0 ? said.join(' ') : undefined, doseTarget.ref.weekNumber)
            }}
          />
        )
      })()}
      <RemoveExerciseSheet
        target={removeTarget}
        onClose={() => { setRemoveTarget(null); setEditRefOverride(null) }}
        onDrop={scope => dropExercise(removeTarget!.exIndex, scope)}
        onSwapInstead={() => removeTarget && onOpenSwap(eref.planDayName, removeTarget.exIndex, removeTarget.exerciseName, eref.sayDay, eref.weekNumber)}
        balanceCost={scope => (removeTarget ? removalBalanceCost(removeTarget.exIndex, scope) : { cost: null, balancing: null })}
        // The reasons route to TODAY's shorten and lighten, so they are offered only on today's own sheet (fix 10).
        onReason={editRefOverride ? undefined : handleRemoveReason}
        onDislike={() => removeTarget && void onBanExercise(removeTarget.exerciseName)}
        kit={kit}
      />
      </Suspense>

      {/* THE DAY'S "Delete this session" (5 Dec 2026): what it did, with Undo when sets went or for a borrow (a plan-only
          edit's Undo is the shared screen-edit line), or why it could not. */}
      {daysChanged && profileId && (
        <p className="text-[0.8125rem] text-muted-foreground flex flex-wrap items-center gap-x-2" role="status" data-testid="days-changed-line">
          <span>{daysChanged.text}</span>
          {daysChanged.rows && <button type="button" className="hit-slop-44 font-semibold text-primary-text" data-testid="days-changed-undo"
            onClick={() => void undoDaysChanged(daysChanged.rows!)}>Undo</button>}
        </p>
      )}
      {addedRemoveLine && (
        <div role={addedRemoveLine.error ? 'alert' : 'status'} data-testid="added-session-line" className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-xs ${addedRemoveLine.error ? 'text-destructive' : 'text-muted-foreground'}`}>
          <span>{addedRemoveLine.text}</span>
          {addedRemoveLine.undo && <button type="button" className="hit-slop-44 font-semibold text-primary-text" onClick={addedRemoveLine.undo} data-testid="added-session-undo">Undo</button>}
        </div>
      )}
      {/* ONE QUESTION BEFORE LOGGED SETS GO (his ruling 5 Dec 2026), naming the count: a dialog, so nothing floating on
          the screen can cover its buttons. */}
      <Dialog open={!!dayDeleteAsk} onOpenChange={o => { if (!o) setDayDeleteAsk(null) }}>
        <DialogContent data-testid="day-delete-ask">
          <DialogHeader>
            <DialogTitle>{dayDeleteAsk?.question}</DialogTitle>
            <DialogDescription>The sets you logged in it go with it.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2">
            <Button variant="destructive" className="min-h-11 flex-1" onClick={() => { if (dayDeleteAsk) void deleteDaySession(dayDeleteAsk.ref, true) }} data-testid="day-delete-confirm">Delete</Button>
            <Button variant="outline" className="min-h-11 flex-1" onClick={() => setDayDeleteAsk(null)} data-testid="day-delete-cancel">Keep it</Button>
          </div>
        </DialogContent>
      </Dialog>
      {/* A MOVE ON A PEEKED DAY THAT DID NOT SAVE IS SAID WHERE THAT DAY IS SHOWN (fix 10). */}
      {moveError && peekDay && !weekOpen && <p className="px-1 text-xs text-destructive" role="alert" data-testid="peek-edit-error">{moveError}</p>}
      {weekOpen ? (
        <ExerciseWeekView
          // Each day as it will be drawn (P3d item D): its counts and class line read the stood-down day.
          days={weekTrain.days.map(c => (c.session ? { ...c, session: withTypesStoodDown(c.session, typesFactsFor(c.planWeek).profile, typesFactsFor(c.planWeek).ctx) ?? c.session } : c))}
          todayName={todayName}
          onOpenDay={d => { setWeekOpen(false); openPeek(weekTrain.days.find(c => c.dayName === d)?.date ?? null) }}
          renderDay={(cell, limit) => {
            // In the day's own plan week (the strip's rule), never assumed to be this one.
            const ref = sessionRefFromCell(cell, cell.planWeek ?? liveWeek)
            // The STORED session, so the menu's index reaches the stored row; the list stands it down itself.
            const stored = weekTrain.days.find(c => c.date === cell.date)?.session ?? cell.session
            return stored ? (
              <ReadOnlyDayList
                workout={stored}
                typesFacts={typesFactsFor(cell.planWeek)}
                limit={limit}
                // ANOTHER DAY'S FACTS ARE NOT TODAY'S (the lead's re-review of f88f3f0, item 7): today draws as the card
                // does; any other day is drawn stood down (its break and ease-offs are not known until it comes).
                rampFacts={{ ramp: cell.date === today ? rampToday : RAMP_NOT_KNOWN_TODAY, profile }}
                onSwap={(exIndex, name) => cell.planWeek != null && editTarget(ref).ok && onOpenSwap(ref.planDayName, exIndex, name, ref.sayDay, ref.weekNumber)}
                onBan={handleBan}
                onOpenDetail={onOpenDetail}
                banBusyName={banBusy}
              />
            ) : null
          }}
        />
      ) : peekDay ? (
        peekMovedTo ? (
          /* The day's session has LEFT. Says where, and offers to go there —
             the answer she needed and could not get from any screen. */
          <div className="rounded-xl bg-[color:var(--surface-deep)] p-4 text-center text-sm" data-testid="peek-moved-away">
            <p className="text-muted-foreground">{peekDay}'s session is on {peekMovedTo.dayName} now.</p>
            {/* Real buttons, not 16px text links (whole-app QA walk, 7 Nov 2026): a gym-floor tap needs 44px. */}
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="outline" className="min-h-11" data-testid="peek-see-moved" onClick={() => openPeek(peekMovedTo.date)}>
                See {peekMovedTo.dayName} →
              </Button>
              <PeekBackToToday onClick={() => setPeekDate(null)} />
            </div>
          </div>
        ) : !peekWorkout || peekWorkout.exercises.length === 0 ? (
          <div className="space-y-3">
            {peekDidLogs.length > 0 && <PeekWhatYouDid logs={peekDidLogs} />}
            {/* A PLANNED SESSION ON ANOTHER DAY IS SHOWN AS A SESSION (23 Nov 2026): "Wednesday: Assault Bike Rounds,
                16 minutes." was his whole view of it. What it is, its rounds and why, read off the plan. */}
            {!peekBeforePlan && peekDrawn?.plannedActivity ? (
              <PlannedActivityPeek dayName={peekDay} focus={peekDrawn.focus} planned={peekDrawn.plannedActivity} onExit={() => setPeekDate(null)} />
            ) : !peekBeforePlan && peekDrawn?.recommendedCardio && peekDate ? (
              /* THE DAY'S OWN CARD, NOT A SENTENCE (his report 25 Nov 2026): the optional cardio is a row like an
                 exercise, loggable on a past day, previewed on a day to come. */
              <PeekRecoveryDay
                dayName={peekDay}
                date={peekDate}
                today={today}
                cardio={peekDrawn!.recommendedCardio!}
                back={<PeekBackToToday onClick={() => setPeekDate(null)} />}
              />
            ) : (
            <div className="rounded-xl bg-[color:var(--surface-deep)] p-4 text-center text-sm text-muted-foreground" data-testid="peek-rest-day">
              {/* A peeked day with a prescribed activity is NOT a rest day, and
                  saying so was the same defect as the empty card — it just said
                  it in one sentence instead of a blank form. The recovery day's
                  suggested walk or ride is said too (run 5, M47): "a rest or
                  recovery day" over a day the plan gave a 20-minute walk told
                  her less than the plan knew. */}
              {peekBeforePlan
                ? `${peekDay} was before your plan began, so there is no session on it.`
                : peekWorkout?.conditioning_note
                ? `${peekDay} is a rest day. Optional: ${peekWorkout.conditioning_note}`
                : `${peekDay} is a rest or recovery day.`}
              <div className="mt-3 flex justify-center"><PeekBackToToday onClick={() => setPeekDate(null)} /></div>
            </div>
            )}
          </div>
        ) : (
          <>
            {/* THE DAY SAYS WHAT WAS DONE ON IT — M14, 9 Oct 2026. Today's card
                has said "You swapped today for…" since 8 Sep; a peeked day,
                which a past one always is, fell straight through to the
                planned session with the fact in hand and unused. So "football,
                60 min, Hard" on Tuesday left a ⇄ on the strip and a Back &
                Biceps card that had never heard of it. The planned list stays,
                dimmed: it is what the plan had, not what happened. */}
            {peekMissed && peekCell && (
              <InsightBanner tone="warning" data-testid="peek-missed">
                <div className="space-y-2">
                  <p className="text-sm font-semibold">{peekMissed.lead}</p>
                  {peekMissed.runIt.kind === 'none' && peekMissed.runIt.message && <p className="text-[0.8125rem] text-muted-foreground" data-testid="peek-missed-no-day">{peekMissed.runIt.message}</p>}
                  {peekMissed.swapToday && <p className="text-[0.8125rem] text-muted-foreground" data-testid="peek-missed-swap-note">Today: {peekMissed.swapToday.note}</p>}
                  <div className="flex flex-wrap gap-2">
                    {peekMissed.runIt.kind === 'move' && (() => {
                      const runIt = peekMissed.runIt
                      return (
                        <Button size="sm" className="min-h-11" disabled={missedBusy} data-testid="peek-missed-run"
                          onClick={() => { void runMissed(() => setSessionMove(profileId!, runIt.remapFrom ?? peekCell.date, runIt.date)) }}>
                          {runItLabel(runIt)}
                        </Button>
                      )
                    })()}
                    {peekMissed.swapToday && profileId && (
                      <Button size="sm" className="min-h-11" disabled={missedBusy} data-testid="peek-missed-today"
                        onClick={() => { const t = peekMissed.swapToday!; void runMissed(async () => { const ok = await writeDayChange(profileId, t.rows); if (ok) setDaysChanged({ text: t.done, rows: t.rows }); return ok }) }}>
                        Do it today
                      </Button>
                    )}
                    {peekMissed.canMark && (
                      <Button size="sm" variant="outline" className="min-h-11" disabled={missedBusy} data-testid="peek-missed-mark"
                        onClick={() => { void runMissed(() => setMarkedMissed(profileId!, peekCell.date, true)) }}>
                        Mark it missed
                      </Button>
                    )}
                    <Button size="sm" variant="outline" className="min-h-11" disabled={missedBusy} data-testid="peek-missed-rest"
                      onClick={() => { void runMissed(() => setDeliberateRest(profileId!, peekCell.date, true)) }}>
                      It was a rest day
                    </Button>
                  </div>
                  {missedError && <p className="text-[0.8125rem] text-destructive" role="alert">{missedError}</p>}
                </div>
              </InsightBanner>
            )}
            {peekCell?.state === 'swapped' && peekCell.swappedLine && (
              <InsightBanner tone="ai" data-testid="peek-swapped">
                <span className="text-sm">
                  {swappedWords(peekCell).lead}<span className="font-semibold">{peekCell.swappedLine}</span>{swappedWords(peekCell).tail}.
                </span>
              </InsightBanner>
            )}
            {/* A LATER DAY MADE A DIFFERENT KIND (fix 8): its line and its way back, where the day is looked at. */}
            {peekRef && kindTodayOf(peekWorkout) && mesocycle && (
              <div className="space-y-1 rounded-lg border border-border/60 p-3" data-testid="peek-kind-note">
                <p className="text-xs text-muted-foreground">{describeKindToday(mesocycle, peekRef.weekNumber, peekRef.planDayName, peekRef.date === today ? 'Today' : peekRef.sayDay)}</p>
                {peekRef.date > today && (
                  <Button size="sm" variant="outline" className="min-h-11" disabled={kindBusy} onClick={() => void kindUndo(peekRef)} data-testid="peek-kind-undo">Put my planned session back</Button>
                )}
                {kindError && <p className="text-xs text-destructive" role="alert" data-testid="peek-kind-error">{kindError}</p>}
              </div>
            )}
            {peekDidLogs.length > 0 && <PeekWhatYouDid logs={peekDidLogs} />}
            {peekDidLogs.length > 0 && (
              <p className="px-1 text-[0.65625rem] uppercase tracking-[.2em] text-muted-foreground" data-testid="peek-planned-label">Planned</p>
            )}
            <div className={peekCell?.state === 'swapped' || peekCell?.state === 'missed' || peekDidLogs.length > 0 ? 'opacity-60' : undefined} data-testid="peek-plan">
              <PeekPanel
                workout={peekWorkout}
                rampFacts={{ ramp: peekDate === today ? rampToday : RAMP_NOT_KNOWN_TODAY, profile }}
                typesFacts={peekTypesFacts}
                dayLabel={peekDay}
                movedFromDayName={peekCell?.movedFrom?.dayName ?? null}
                sessionLength={sessionEstimate.length}
                lighterWeek={peekCell?.planWeek != null && !!mesocycle?.find(w => w.week_number === peekCell.planWeek)?.is_deload}
                onExit={() => setPeekDate(null)}
                onSwap={(exIndex, name) => peekEditRef && editTarget(peekEditRef).ok && onOpenSwap(peekEditRef.planDayName, exIndex, name, peekEditRef.sayDay, peekEditRef.weekNumber)}
                // THE FULL MENU ON A PAST OR FUTURE DAY (advise, then allow, fix 10): take out, move and add, aimed at that
                // day in its own plan week, through the same sheets and the same edits as today's.
                onRemove={peekEditRef && profileId && mesocycle ? (exIndex, name) => { if (removeVerbFor(planRowOf(peekEditRef), exIndex) === 'Delete this session') { void deleteDaySession(peekEditRef); return } setEditRefOverride(peekEditRef); setRemoveTarget({ dayName: peekEditRef.sayDay, exIndex, exerciseName: name, weekNumber: peekEditRef.weekNumber, noBlock: peekEditRef.date < today }) } : undefined}
                onMove={peekEditRef && profileId && mesocycle ? (exIndex, dir) => void moveExercise(exIndex, dir, peekEditRef) : undefined}
                onAdd={peekEditRef && profileId && mesocycle ? () => { setEditRefOverride(peekEditRef); setAddOpen(true) } : undefined}
                onChangeDose={peekEditRef && profileId && mesocycle ? exIndex => setDoseTarget({ ref: peekEditRef, exIndex }) : undefined}
                onBan={handleBan}
                onOpenDetail={onOpenDetail}
                banBusyName={banBusy}
              />
            </div>
          </>
        )
      ) : pausedToday && pausedForDueDateOf(profileId) && (isRestDay || isActiveRecovery || isMovedAway) ? (
        pauseCard
      ) : isMovedAway && movedAwayTo ? (
        <>{pausedToday && pauseCard}<MovedDayCard
          focus={liveWeekPlan.find(d => d.day === todayName)?.focus ?? null}
          toDayName={movedAwayTo.dayName}
          weekTally={{ done: weekTrain.sessionsDone, planned: weekTrain.sessionsPlanned, left: weekTrain.sessionsLeft }}
          tomorrow={tomorrowPreview}
          onPeek={peekByName}
          onDoItToday={handleDoItToday}
          trainAnywayOptions={trainAnyway}
          trainAnywayAdvice={trainAnywayPick.advice}
          onTrainAnyway={setBorrowedDayName}
        /></>
      ) : isRestDay ? (
        <>{pausedToday && pauseCard}<RestDayCard
          dayName={todayName}
          weekTally={{ done: weekTrain.sessionsDone, planned: weekTrain.sessionsPlanned, left: weekTrain.sessionsLeft }}
          tomorrow={tomorrowPreview}
          onPeek={peekByName}
          trainAnywayOptions={trainAnyway}
          trainAnywayAdvice={trainAnywayPick.advice}
          onTrainAnyway={setBorrowedDayName}
          onAddCardio={handleAddCardio}
          onAddExercise={() => setAddOpen(true)}
        /></>
      ) : isActiveRecovery ? (
        <div className="space-y-3">
        {pausedToday && pauseCard}
        <ActiveRecoveryCard
          workout={workout!}
          weekTally={{ done: weekTrain.sessionsDone, planned: weekTrain.sessionsPlanned, left: weekTrain.sessionsLeft }}
          tomorrow={tomorrowPreview}
          onPeek={peekByName}
          onAddCardio={handleAddCardio}
          raceDate={profile?.running_goal ? profile?.running_race_date ?? null : null}
          trainAnywayOptions={trainAnyway}
          trainAnywayAdvice={trainAnywayPick.advice}
          onTrainAnyway={setBorrowedDayName}
          onAddExercise={() => setAddOpen(true)}
        />
        {kindNote}
        </div>
      ) : (
        <div className="space-y-3">
          {/* SAY IT ON THE DAY IT HAPPENED. Ashley told the coach she had done
              Muay Thai instead; the swap was written, the strip showed it, and
              this panel carried on as if the session were still ahead of her.
              The list stays visible — she may still want to train — but the
              screen has to say what it knows first. */}
          {/* The RECEIVING end of a move uses the same component the swap
              below does, so the two things that can sit above a session look
              like two of one kind. The day a session LEFT is not a banner over
              the session any more — it is MovedDayCard, above, with nothing
              of the session under it. */}
          {movedInFrom && (
            <InsightBanner tone="ai" data-testid="moved-in">
              <span className="text-sm">
                This is <span className="font-semibold">{movedInFrom.dayName}</span>&apos;s session, moved here.
              </span>
            </InsightBanner>
          )}
          {/* THE LIFT NUMBERS, ASKED AT THE FIRST SESSION (his ruling 14 Nov 2026, "Ask at the first session"). */}
          {/* (Not while he is on easy walks: his numbers would build a training plan nobody may give him yet.) */}
          {!(profile && onEasyWalks(profile)) && <FirstSessionLiftsCard
            profile={storedProfile ?? profile}
            profileId={profileId}
            today={today}
            week={currentMesoWeekObj}
            workingSetsToday={logs.filter(l => isPlanSet(l) && (l.drop_index ?? 0) === 0).length}
            onSave={onFirstSessionLifts}
          />}
          {/* THE BLOCKS SHE LOGGED OFF THE TIMER, COUNTED AS TODAY'S WORKOUT in one tap (her ruling A,
              8 Oct 2026). Gone once it is counted: the swapped line below says so instead. */}
          <CircuitOffer
            profileId={profileId}
            date={today}
            day={weekTrain.days.find(d => d.date === today)}
            session={workout}
            workingSetsToday={logs.filter(l => isPlanSet(l) && (l.drop_index ?? 0) === 0).length}
            shownBelow={profileId ? loadOwnWorkouts(profileId).filter(w => w.date === today && w.finishedAtIso && w.scoreLine).map(w => w.name) : undefined}
            onChanged={() => { refreshWeeks(); onLogsUpdated?.() }}
          />
          {pausedToday && pauseCard}
          {/* NOT WHILE HE IS TRAINING IT (the Exercise walk, 18 Nov 2026, E7): after "Train it anyway" the card read
              "Today · in progress" over "This session is still here if you want it". The day is still as he set it
              (a session finished with nothing logged is a rest day again, and the line comes back); the offer is
              simply answered while the session is open. The same for a day swapped for something else, below.
              EACH STATE NAMED (test:one-today): before it is started the offer stands; finished with nothing
              counted the day is as he set it; running, it is answered. */}
          {setAsideToday && (status === 'idle' || status === 'finished') && (
            <InsightBanner tone="ai" data-testid="set-aside-today">
              <span className="text-sm">
                {setAsideToday === 'rest_chosen'
                  ? 'You made today a rest day. This session is still here if you want it.'
                  : "You said you missed today's session. It's still here if you get to it."}
              </span>
            </InsightBanner>
          )}
          {swappedToday && (status === 'idle' || status === 'finished') && (
            <InsightBanner tone="ai" data-testid="swapped-today">
              <span className="text-sm">
                You swapped today for <span className="font-semibold">{swappedToday}</span>. This session is still here if you want it.
              </span>
            </InsightBanner>
          )}
          {layoffLine && (
            <InsightBanner tone="ai" className="flex-col" data-testid="layoff-line">
              <span className="text-sm">{layoffLine}</span>
              {restartOffered && onRestartPlan && !restartDismissed && (
                <div className="mt-3 border-t border-border/60 pt-3" data-testid="layoff-restart-offer">
                  <p className="text-sm">{layoffRestartOffer(layoff.daysAway)}</p>
                  {restartError && <p className="mt-1 text-xs text-destructive" data-testid="layoff-restart-error">{restartError}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button size="sm" disabled={restartBusy} onClick={handleRestart} data-testid="layoff-restart-yes">
                      {restartBusy ? 'Starting again…' : 'Start again from week 1'}
                    </Button>
                    <Button size="sm" variant="ghost" disabled={restartBusy} onClick={dismissRestart} data-testid="layoff-restart-no">
                      Not now
                    </Button>
                  </div>
                </div>
              )}
            </InsightBanner>
          )}
          {recoveryRestDays.length > 0 && (
            <InsightBanner tone="ai" data-testid="recovery-rest-days">
              <span className="text-sm">{`Your recovery is set to low, so you train 4 days a week, not ${4 + recoveryRestDays.length}: ${recoveryRestDays.join(' and ')} ${recoveryRestDays.length > 1 ? 'are rest days' : 'is a rest day'}. Change recovery on Profile to train them all.`}</span>
            </InsightBanner>
          )}
          {seventhRests && (
            <InsightBanner tone="ai" data-testid="seventh-day-rests">
              <span className="text-sm">{`You chose all seven days, so your plan trains six and rests ${seventhDay}: a full day off each week is when the other six do their work.`}</span>
            </InsightBanner>
          )}
          {volume && (
            <InsightBanner tone="ai" className="flex items-center justify-between gap-3" data-testid="second-sport-volume">
              <span className="text-sm">
                {volume.atFloor
                  ? `Recovery is already at its lowest setting, so ${volumeNames} changes the schedule, not the sets.`
                  : volume.reverted
                    ? `Full lifting volume kept despite ${volumeNames}.`
                    : volumeReduction
                      ? `Volume reduced ~${volumeReduction.pct}% for ${volumeNames} recovery — ${volumeReduction.reduced} of ${volumeReduction.full} working sets this week.`
                      : `Volume reduced one recovery notch for ${volumeNames} recovery.`}
              </span>
              {!volume.atFloor && onMesocycleUpdated && onProfileChanged && (
                <Button size="sm" variant="ghost" className="shrink-0" disabled={volumeBusy} onClick={() => handleVolumeToggle(!volume.reverted)}>
                  {volumeBusy ? 'Rebuilding…' : volume.reverted ? 'Reduce again' : 'Revert to full volume'}
                </Button>
              )}
            </InsightBanner>
          )}
          {volumeError && <p className="text-xs text-destructive">{volumeError} Nothing has changed.</p>}
          {dayEdit && (
            <div className="space-y-1" data-testid="day-edit-note">
              {dayEdit.note && <p className="text-xs text-muted-foreground" data-testid="rebuild-note">{dayEdit.note}</p>}
              {dayEdit.canUndo && loggedWorkingToday <= dayEdit.loggedAt && (
                <Button size="sm" variant="outline" className="min-h-11 self-start" disabled={dayEditBusy} onClick={dayEditUndo} data-testid="day-edit-undo">
                  {dayEdit.kind === 'rebuild' ? 'Put my planned session back' : 'Put the full session back'}
                </Button>
              )}
            </div>
          )}
          {dayEditError && <p className="text-xs text-destructive" data-testid="day-edit-error">{dayEditError}</p>}
          {/* A DIFFERENT KIND TODAY, said where the session is, with the way
              back. Read off the stored marker, so it survives a reload. */}
          {kindNote}
          {/* MADE LIGHTER TODAY: the way back (2 Nov 2026), read off the stored planned day so it survives a reload. The
              hero's line already says it was made lighter; this is only the button, so it is said once. */}
          {workout?.lightened_from && (
            <Button size="sm" variant="outline" className="min-h-11 self-start" disabled={lighterBusy} onClick={lighterUndo} data-testid="lighter-today-undo">Put the full session back</Button>
          )}
          {lighterError && <p className="text-xs text-destructive" data-testid="lighter-today-error">{lighterError}</p>}
          {/* START, FINISH AND THE SUMMARY ARE IN THE GLOWING CARD above (2a), beside the
              session they belong to; the reconnecting line went with them. */}
          {/* THE TRAINER'S LINE (2a): no box, the mint avatar and one sentence
              about the set she is on — or the tab's own line (progression
              note, calibration cue, week note) when the sets give nothing to
              say. A clamped week note's chevron opens the REST OF THAT
              SENTENCE (the week disclosure in the card), never the chat tab. */}
          {coachLine && (
            lineIsWeekNote
              ? <TrainerNudge line text={coachLine.text} tag="Training" clamp={!weekNotesOpen} onOpen={weekNotesOpen ? undefined : () => setWeekNotesOpen(true)} />
              : <TrainerNudge line text={coachLine.text} tag="Training" openChat askPrefill={`Tell me more about this: "${coachLine.text}"`} data-testid="exercise-coach-line" />
          )}
          <SessionSummaryDialog open={summaryOpen} onOpenChange={setSummaryOpen} data={shownSummary} nothingLogged={summaryNothingLogged} serverCloseFailed={summaryCloseFailed} savedCardio={summarySavedCardio} effortFor={profileId && !summaryNothingLogged ? { profileId, date: today } : undefined} />
          {finishCheck && (
            <Suspense fallback={null}>
              <FinishCheckSheet
                done={finishCheck.done}
                planned={finishCheck.planned}
                left={finishCheck.left}
                onKeepGoing={() => setFinishCheck(null)}
                onFinish={() => { setFinishCheck(null); void handleFinish() }}
              />
            </Suspense>
          )}
          {/* WHAT CAN YOU ACTUALLY LOAD — asked at first use, not in
              onboarding (Ashley's call: someone who has never trained cannot
              answer it, and onboarding is where people drop out). Rendered
              inline and scrollable-past on purpose: ignoring it is "not now",
              while "I'm not sure" is a deliberate tap that stops it for
              good. */}
          {profile && profileId && !ceilingHandled && (() => {
            const kind = ceilingToAskFor(profile, workout)
            if (!kind) return null
            return (
              <LoadCeilingPrompt
                kind={kind}
                className="mt-3"
                onSave={async kg => {
                  // Optimistic close either way. A write that fails because
                  // the migration is unapplied must not trap the trainee in a
                  // card that never goes away — the app simply keeps guessing,
                  // exactly as it did before.
                  await saveStatedCeiling(profileId, kind, kg)
                  setCeilingHandled(true)
                }}
                onDecline={async () => {
                  await declineStatedCeilings(profileId)
                  setCeilingHandled(true)
                }}
              />
            )
          })()}
          {/* Derived from the day as it is and the profile as it is — it used
              to be stamped at generation and went on naming a flag nobody had.
              A plain note, not a warning: nothing is wrong with the day. */}
          {(() => {
            // The pool profile says what is in force today (a running ease-off included) and what fits the kit; the
            // stored injuries say which flags are lasting, so a running ease-off is said as one (live test, 19 Oct).
            const pool = profile ?? { injuries: [] }
            const gap = describeDayGap(workout!, pool, storedProfile?.injuries ?? profile?.injuries ?? [])
            if (!gap) return null
            const canAdd = !!profileId && !!mesocycle && dayGapCanAddPress(workout!, pool, storedProfile?.injuries ?? profile?.injuries ?? [])
            return (
              <p className="text-xs text-muted-foreground" data-testid="day-gap-note">
                {gap}
                {canAdd && (
                  <>
                    {' '}
                    <button type="button" data-testid="day-gap-add" onClick={() => setAddOpen(true)} className="hit-slop-44 font-medium text-primary-text underline underline-offset-2">
                      Add one
                    </button>
                  </>
                )}
              </p>
            )
          })()}
          {(() => {
            // HEAVY LEGS ON A HARD CLASS DAY (his ruling 20 Dec 2026, "Heavy on class days"): how to do both, read off
            // today's own weekday and the day as it stands, never stored.
            const line = classDayLiftLine({ day: todayName, exercises: workout!.exercises }, (storedProfile ?? profile)?.concurrent_activities, currentMesoWeekObj?.is_deload === true)
            return line ? <p className="text-xs text-muted-foreground" data-testid="class-day-lift-note">{line}</p> : null
          })()}
          {workout!.block_size_note && (
            <div className="flex items-start gap-2">
              <Clock className="size-3.5 text-muted-foreground mt-0.5 shrink-0" />
              <p className="text-xs text-muted-foreground">{workout!.block_size_note}</p>
            </div>
          )}
          <WarmupSection
            // THE MINUTES COUNT WHAT IS DRAWN (L3): each lift's build-up rows as its row shows them.
            warmup={warmupAsDrawn(workout!.warmup, buildUpDrawn) ?? undefined}
            open={expandedWarmup}
            onToggle={() => setExpandedWarmup(v => !v)}
            extra={tightness.items}
            extraNote={tightness.note}
            extraCaveat={uncoveredNote(tightness)}
            trailing={
              // ON THE WARM-UP ROW (30 Oct 2026): the question changes this warm-up, so it sits on it.
              <button
                type="button"
                className="hit-slop-44 flex h-[30px] items-center whitespace-nowrap rounded-full px-[11px] text-[0.71875rem] font-semibold"
                style={{ border: '1px solid color-mix(in srgb, var(--role-ai) 35%, transparent)', color: 'var(--role-ai-text)' }}
                data-testid="tightness-open"
                onClick={() => setTightOpen(true)}
              >
                {tightAreas.length > 0
                  ? `Tight: ${tightness.items.length > 0 ? 'updated' : 'noted'}`
                  : 'Feeling tight?'}
              </button>
            }
          />
          {tightOpen && (
            <Suspense fallback={null}>
              <TightnessSheet
                open={tightOpen}
                onOpenChange={o => { setTightOpen(o); if (!o) setTightAtHurt(false) }}
                startAtHurt={tightAtHurt}
                selected={tightAreas}
                onAnswer={handleTightness}
              />
            </Suspense>
          )}
          {moveError && <p className="text-xs text-destructive">{moveError} The order hasn’t changed.</p>}
          {/* EXERCISES (2a), and how many of them are done. The working-set
              count is in the card above — the SHARED capped one (her M39). */}
          <p className="flex items-baseline justify-between px-1 pt-2" data-testid="exercises-heading">
            <span className="text-[0.625rem] font-semibold uppercase tracking-[.12em] text-text-tertiary">Exercises</span>
            <span className="text-[0.6875rem] text-muted-foreground" data-testid="exercises-done">{exercisesDone} of {workout!.exercises.length} done</span>
          </p>
          {watchRows && (
            <Suspense fallback={null}>
              <WatchLink rows={watchRows} cardio={watchTodayCardio} days={watchAhead} listEl={listEl} today={today} logs={planLogs}
                title={workout!.focus?.trim() || 'Today\'s session'} profileId={profileId} zoneFallback={profile}
                noZones={zonesBarred(profile?.health_conditions)} finished={status === 'finished'}
                own={watchOwn} profile={profile} weekNumber={liveWeek} ownMarksDay={false} />
            </Suspense>
          )}
          <div ref={setListEl} data-today-exercises>
          {/* WAITING FOR A GP: what he had done today stays as a record; no row he could tick is drawn (27 Dec 2026). */}
          {ownHeld ? <HeldDone workout={workout!} logs={planLogs} /> : <ExerciseList
            onBuildUpDrawn={reportBuildUp}
            onLiftsOpen={setOpenLifts}
            workout={workout!}
            dayName={todayRef.planDayName}
            sayDay={todayRef.sayDay}
            currentMesoWeekObj={currentMesoWeekObj}
            progressedLoads={progressedLoads}
            progressedAddedLoads={addedForRows}
            progressionNotes={progressionNotes}
            mesocycle={mesocycle}
            takenOffers={takenOffers}
            onAcceptAddedOffer={takeAddedOffer}
            easySteps={easySteps}
            onPickEasyStep={pickEasyStep}
            layoff={layoff}
            ramp={rampToday}
            profile={profile}
            lateInPregnancyToday={lateInPregnancy(profile, today)}
            onOpenSwap={onOpenSwap}
            onOpenPlateCalc={onOpenPlateCalc}
            onOpenHistory={onOpenHistory}
            onOpenDetail={onOpenDetail}
            banBusy={banBusy}
            onBan={handleBan}
            onRemove={profileId && mesocycle ? (exIndex, name) => { if (removeVerbFor(planRowOf(todayRef), exIndex) === 'Delete this session') { void deleteDaySession(todayRef); return } setRemoveTarget({ dayName: todayRef.sayDay, exIndex, exerciseName: name }) } : undefined}
            onChangeDose={profileId && mesocycle ? exIndex => setDoseTarget({ ref: todayRef, exIndex }) : undefined}
            onMove={profileId && mesocycle ? moveExercise : undefined}
            onRest={(label, restStr, next, targetSetNumber) => {
              const restSeconds = parseRestSeconds(restStr)
              if (restSeconds > 0) startRest(label, restSeconds, targetSetNumber, next)
            }}
          />}
          </div>
          {/* "Finish" for what ends the session; "Also today" for a session the
              plan set apart from it. FinishSection decides which is which. */}
          {/* Closed because he ticked a sign: nothing more is offered of it, a cool-down included, and the hold's own line says why. */}
          {ownHeld ? <p className="px-1 text-[0.875rem]" data-testid="held-why">{gpHoldSay(profile)}</p>
            : <FinishSection cardio={workout!.recommendedCardio} mobilityFiller={workout!.mobilityFiller} coolDown={coolDownFor(workout, profile)} />}
          <AdditionalWorkSection
            plannedExercises={workout!.exercises}
            plannedCardio={[workout!.recommendedCardio?.activity, workout!.mobilityFiller?.activity]}
            profile={profile}
            onOpenPlateCalc={onOpenPlateCalc}
          />
          {/* THE TWO WAYS TO ADD (2a), each said once and never on one line
              (13 Sep): "Add exercise" puts one IN THE PLAN — the one button —
              and "I also did…" records work done outside it, as a quiet line
              under it. This replaces the 30 Oct "＋ Add" disclosure. "Add
              exercise" only where an edit can be saved (the gate onRemove and
              onMove use). */}
          <div className="flex flex-col items-center gap-0.5 pt-2" data-testid="session-foot-actions">
            {profileId && mesocycle && !ownHeld && (
              <button
                type="button"
                data-testid="add-exercise"
                onClick={() => setAddOpen(true)}
                className="flex h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-[0.875rem] font-semibold text-primary-text"
                style={{ background: 'rgba(var(--glow-rgb), .12)', border: '1px solid rgba(var(--glow-rgb), .35)' }}
              >
                <Plus className="size-4" aria-hidden />
                Add exercise
              </button>
            )}
            <p className="flex min-h-11 items-center gap-1.5 whitespace-nowrap text-[0.78125rem] text-muted-foreground">
              Did something off-plan?
              <button
                type="button"
                data-testid="add-unplanned"
                onClick={() => setUnplannedWorkOpen(true)}
                className="hit-slop-44 shrink-0 whitespace-nowrap font-semibold"
                style={{ color: 'var(--ramp-label)' }}
              >
                I also did…
              </button>
            </p>
          </div>
          <AddUnplannedWork
            open={unplannedWorkOpen}
            onOpenChange={setUnplannedWorkOpen}
            hideTrigger
            equipmentAccess={profile?.equipment_access}
            profile={profile}
            exclusions={exclusions}
          />
        </div>
      )}

      {/* YOUR OWN WORKOUT (his request 25 Nov 2026): under whichever day is showing, every workout of his own on it and
          the way to start one (today) or log one (a past day). A separate workout, never sets added to the plan's. */}
      {!weekOpen && (!peekDay || peekDate) && (
        <OwnWorkoutDay
          profileId={profileId}
          date={peekDay && peekDate ? peekDate : today}
          today={today}
          weekNumber={peekDay && peekDate ? peekWeekOf(peekDate) : liveWeek}
          planHasSession={peekDay
            ? !!peekWorkout && (peekWorkout.exercises.length > 0 || !!peekWorkout.plannedActivity) && !peekMovedTo
            : !!workout && (workout.exercises.length > 0 || !!workout.plannedActivity) && !(isMovedAway && movedAwayTo)}
          equipmentAccess={profile?.equipment_access}
          profile={profile}
          exclusions={exclusions}
          onDayChanged={() => { refreshWeeks(); onLogsUpdated?.() }}
          swappedFor={swappedToday}
          heldDone={ownHeld && !peekDay && !!workout && workout.exercises.length > 0}
        />
      )}

      {/* THE PROGRAM ROW LEFT THIS PAGE on 30 Oct 2026 ("less is more"): "Program ›" and the week line at
          the top of this page open the whole programme, and Tools has "Your program". */}
      {/* Clears the fixed bar below, so the last row is never sitting underneath it. */}
      {!weekOpen && showsTodaysSession && (status === 'idle' || status === 'running') && <div aria-hidden className="h-[100px]" />}

      {/* START, WHEN THE CARD HAS SCROLLED AWAY (2a). Start is in the glowing
          card; this compact bar above the tab bar exists only while that
          button is off screen, so the one control the screen is for is never
          out of reach (why it was docked on 6 Sep). Rides above BottomDock
          using the height the dock publishes. ONLY BEFORE THE SESSION STARTS:
          status has three values, and a finished day gets no Start (7 Sep). */}
      {!weekOpen && !heroStartInView && !recordingOpen && !peekWorkout && !isRestDay && !isActiveRecovery && workout && status === 'idle' && (
        <div
          className="fixed inset-x-0 z-40 px-[22px] pb-3 pt-2.5"
          style={{
            bottom: `calc(${TAB_BAR_HEIGHT_PX}px + env(safe-area-inset-bottom) + ${dockHeightPx}px)`,
            background: 'linear-gradient(to top, var(--background) 70%, transparent)',
          }}
          data-testid="start-bar"
        >
          <Button
            className={notThisSession ? 'h-[52px] w-full text-[0.9375rem] font-semibold' : PRIMARY_CTA_CLASS}
            style={notThisSession ? undefined : PRIMARY_CTA_STYLE}
            variant={notThisSession ? 'outline' : 'default'}
            onClick={start}
          >
            {notThisSession ? 'Train it anyway' : 'Start session'}
          </Button>
        </div>
      )}

      {/* DURING THE SESSION, THE NEXT SET (design handoff 2c, 10 Oct 2026):
          "Log set 3 · Bench 80 kg × 6", read off the tick that would save it
          and pressing that tick — see next-set-label.ts. Gone when no open
          row has a set left to log, rather than guessing at one. */}
      {!weekOpen && !peekWorkout && !isRestDay && !isActiveRecovery && workout && status === 'running' && (
        <NextSetButton
          root={listEl}
          workDone={workIsDone(sessionRowsOf(workout.exercises, setsFor, extraSetsFor))}
          onFinish={() => requestFinish()}
          onFinishShown={setFinishBelow}
          bottom={`calc(${TAB_BAR_HEIGHT_PX}px + env(safe-area-inset-bottom) + ${dockHeightPx}px)`}
        />
      )}

      {/* THE UNDO LINE (QA walk T7): after a swap, a removal, a move or an addition. It sits ABOVE whichever fixed
          bar is showing (Start, or the running log button), so it never covers the one control the screen is for. */}
      <ScreenEditUndoLine
        mesocycle={mesocycle}
        profileId={profileId}
        onMesocycleUpdated={onMesocycleUpdated}
        onPutBack={() => { refreshWeeks(); onLogsUpdated?.() }}
        loggedToday={loggedWorkingToday}
        bottom={`calc(${TAB_BAR_HEIGHT_PX}px + env(safe-area-inset-bottom) + ${dockHeightPx}px + ${
          !peekWorkout && !isRestDay && !isActiveRecovery && workout && (status === 'running' || (status === 'idle' && !heroStartInView && !recordingOpen)) ? 96 : 12
        }px)`}
      />

      {/* A DAY WITH NO SESSION OF ITS OWN STILL SENDS THE WATCH THE WEEK AHEAD (27 Nov 2026): a rest day is when he
          is most likely to have the phone in his hand and not open Exercise tomorrow. */}
      {!watchRows && isPhoneApp() && (watchAhead.length > 0 || !!watchTodayCardio || (watchOwn?.mode ?? 'none') !== 'none' || waitingWatchSets().length > 0) && !peekDay && (
        <Suspense fallback={null}>
          <WatchLink rows={[]} cardio={watchTodayCardio} days={watchAhead} listEl={null} today={today} logs={planLogs}
            title={workout?.focus?.trim() || 'Cardio'} profileId={profileId} zoneFallback={profile} noZones={zonesBarred(profile?.health_conditions)}
            own={watchOwn} profile={profile} weekNumber={liveWeek}
            ownMarksDay={!(!!workout && (workout.exercises.length > 0 || !!workout.plannedActivity) && !(isMovedAway && movedAwayTo))} />
        </Suspense>
      )}

      {/* STEPS MOVED TO HOME, 6 Sep 2026 — design_handoff_app_polish's
          "Today so far" grid, which logs them in place. The row is REMOVED
          here rather than left as a second writer: two tabs owning one number
          is the drift VISION-ARCHITECTURE §5.1a exists to stop, and this is
          the third move steps have made (see that section for why the
          destination changed and the rule did not). */}
    </div>
  )
}

/**
 * Today's exercises as session-next.ts reads them, IN THE ORDER THEY ARE DONE (a superset's members together): sets asked
 * for, sets logged, rows added by hand, warm-up drills, pairs. `exIndex` is each one's place in the day's own list.
 */
function sessionRowsOf(exercises: WorkoutDay['exercises'], setsFor: ActiveSessionValue['setsFor'], extraSetsFor: ActiveSessionValue['extraSetsFor']): (SessionRow & { exIndex: number })[] {
  return groupExercises(exercises).flatMap((g, n) => (g.kind === 'superset' ? g.members : [g]).map(({ ex, exIndex }) => {
    const id = ex.id ?? getExerciseId(ex.name)
    return { exIndex, name: ex.name, sets: ex.sets, logged: setsFor(id, ex.name).map(l => l.set_number), extra: extraSetsFor(id), prep: isMovementPrepRow(ex), pair: g.kind === 'superset' ? n : null }
  }))
}

/** The lift he logged last: the running rest's, else the newest set's. Once a finished rest has gone, NOW must not jump back to a lift he left part-way. */
function recentLiftIndex(exercises: WorkoutDay['exercises'], restLabel: string | null, logs: ActiveSessionValue['logs']): number {
  const name = restLiftName(restLabel) ?? lastLiftLogged(logs)
  return name ? exercises.findIndex(ex => ex.name === name) : -1
}

function ExerciseList({
  onBuildUpDrawn,
  onLiftsOpen,
  workout,
  dayName,
  sayDay,
  currentMesoWeekObj,
  progressedLoads,
  progressedAddedLoads,
  progressionNotes,
  mesocycle,
  takenOffers = {},
  onAcceptAddedOffer,
  easySteps = {},
  onPickEasyStep,
  layoff,
  ramp,
  profile,
  lateInPregnancyToday = false,
  onOpenSwap,
  onOpenPlateCalc,
  onOpenHistory,
  onOpenDetail,
  onRemove,
  onChangeDose,
  onMove,
  banBusy,
  onBan,
  onRest,
}: {
  workout: WorkoutDay
  /** The PLAN ROW this session lives in — the key a swap writes to. */
  dayName: string
  /** The weekday it is shown on, when that differs (a moved-in session). */
  sayDay?: string
  currentMesoWeekObj?: MesocycleWeek
  progressedLoads: Record<string, number>
  progressedAddedLoads: Record<string, number>
  progressionNotes: Record<string, CardNote>
  /** For what opens added weight on a bodyweight lift (the plan already loading it). */
  mesocycle?: MesocycleWeek[] | null
  /** Added loads taken today, by lift. */
  takenOffers?: Record<string, number>
  onAcceptAddedOffer?: (name: string, kg: number) => void
  easySteps?: Record<string, number>
  onPickEasyStep?: (name: string, kg: number) => void
  /** From 28 weeks pregnant: no weight goes up by itself today. */
  lateInPregnancyToday?: boolean
  /** The first session back after a break (layoff.ts): eases every number on the row. */
  layoff: LayoffStatus
  /** What is known of today's calibration ramps (ramp-today.ts rampTodayOf, items 1-2). */
  ramp: RampToday
  /** Reaches SetGrid via ExerciseRow, to judge a typed weight — see set-plausibility.ts. */
  profile?: UserProfile
  onOpenSwap: (dayName: string, exIndex: number, exerciseName: string, sayDay?: string) => void
  onOpenPlateCalc: (weightKg: number, barKg?: number) => void
  onOpenHistory?: (exerciseId: string, exerciseName: string) => void
  onOpenDetail?: (exerciseName: string) => void
  /** Open the take-it-out sheet for one slot. Absent when there is no plan to edit. */
  onRemove?: (exIndex: number, exerciseName: string) => void
  /** Change one slot's sets or reps (advise, then allow, item 12). */
  onChangeDose?: (exIndex: number) => void
  /** Reorder one slot within this session. */
  onMove?: (exIndex: number, direction: -1 | 1) => void
  banBusy: string | null
  onBan: (name: string) => void
  /** Start the rest that follows a set: its key (the lift, or the lift's warm-up), how long, what it leads into, and the set it is drawn above. */
  onRest: (label: string, rest: string, next: RestNext, targetSetNumber?: number) => void
  /** Each row's build-up rows as drawn, told to the panel (L3: the warm-up chip counts them). Stable. */
  onBuildUpDrawn?: (exerciseName: string, rows: number) => void
  onLiftsOpen?: (names: string) => void
}) {
  // `status` from the session, by name: a bare `status` here type-checks as the browser's own window.status.
  const { setsFor, restLabel, status: sessionStatus, dismissRest, extraSetsFor, logs } = useActiveSession()
  // User overrides only — the default expanded state (which exercise is
  // "current") is recomputed fresh every render from live logs below, so a
  // completed exercise's row auto-advances to the next incomplete one
  // without any explicit "mark done, move on" step.
  const [expandOverrides, setExpandOverrides] = useState<Record<number, boolean>>({})
  const tourStage = useTourStage()

  const groups = groupExercises(workout.exercises)
  const calibrationAnchorIndex = currentMesoWeekObj?.isCalibrationWeek
    ? resolveCalibrationAnchorIndex(workout.exercises)
    : null

  const loadSourceFor = (ex: WorkoutDay['exercises'][number]): LoadSource | undefined => {
    if (ex.suggested_load_kg == null) return undefined
    // Never logged is never "from your last session" (22 Dec 2026), after a break or not.
    if (progressionNotes[ex.name]?.firstTime) return 'first_time'
    // Eased after a break: whether the number came off the log or off the plan, it is
    // neither "from your last session" nor the plan's suggestion any more.
    if (easesWeights(layoff)) return 'eased'
    // A related price can carry staleEased (it holds the nudge); its label stays "from a related lift", whose note says
    // the easing in words.
    if (progressionNotes[ex.name]?.related) return 'related_lift'
    if (progressionNotes[ex.name]?.staleEased) return 'eased_lift'
    if (progressedLoads[ex.name] != null) return 'logged'
    return shownLoadSource(ex.load_source) ?? 'estimate'
  }

  // THE SESSION AS session-next.ts READS IT: one answer for the lift marked NOW, the words on the rest, and whether a rest
  // starts at all.
  const rows = sessionRowsOf(workout.exercises, setsFor, extraSetsFor)
  const at = (exIndex: number) => rows.findIndex(r => r.exIndex === exIndex)
  const firstIncompleteExIndex = rows.find(r => r.logged.length < r.sets)?.exIndex
  // THE LIFT SHE IS ON ("· now", 2a): the one logged last while it has sets
  // to do, else any part-way through, else the
  // first with sets to do — the coach line's own rule (exercise-coach-line.ts);
  // in a superset, whoever's turn it is (superset-turn.ts, 28 Nov 2026).
  // A FINISHED SESSION HAS NO "NOW" (1 Nov 2026, whole-app test #6): finished short, the main lift still wore the
  // NOW marker as if she were mid-set.
  const nowAt = sessionStatus === 'finished' ? undefined : liftNow(rows, at(recentLiftIndex(workout.exercises, restLabel, logs.filter(l => !l.own))))
  const currentExIndex = nowAt === undefined ? -1 : rows[nowAt].exIndex
  // THE REST AFTER A SET, AND WHAT IT LEADS INTO. In a superset the rest comes after the round, never between the two: a
  // set that leaves a partner still owing this round's set stops any rest that was running, so he goes straight across.
  // AFTER THE SESSION'S LAST SET THERE IS NONE (22 Dec 2026: "Rest, Pallof Press 0:45" for a set that did not exist, over
  // a session with nothing left but Finish), nor for a set added to a session he has already finished.
  const restAfterSet = (label: string, setNumber: number, _weight: number, _reps: number, restStr: string, sets: number) => {
    const lift = restLiftName(label) ?? label
    if (isWarmupRestLabel(label)) { onRest(label, restStr, { kind: 'warmup', name: lift, set: setNumber + 1 }, setNumber + 1); return }
    if (setNumber === 0) { onRest(label, restStr, { kind: 'set', name: lift, set: 1 }, 1); return }
    const row = rows.findIndex(r => r.name === lift)
    const members = pairMembers(rows, row)
    const next = row >= 0 ? nextAfterSet(rows, row, setNumber) : null
    if (!next || sessionStatus === 'finished' || (members && !restAfterSupersetSet(members, row, setNumber))) { dismissRest(); return }
    // Drawn under this set where this lift has another to do (restBelongsToSet).
    const target = setNumber < sets || (next.kind === 'set' && next.name === lift && next.set === setNumber + 1) ? setNumber + 1 : undefined
    onRest(label, restStr, next, target)
  }

  const findsWeight = (name: string) => !easesWeights(layoff) && !!progressionNotes[name]?.findWeight
  // Which cards are open, told up: the trainer's line does not repeat the sentence an open card is already saying.
  const openNow: string[] = []
  useEffect(() => { onLiftsOpen?.([...new Set(openNow)].join('|')) })
  const rowProps = (ex: WorkoutDay['exercises'][number], exIndex: number) => {
    // The member whose turn it is is open too, so its tick is there for the button to press.
    const defaultExpanded = exIndex === firstIncompleteExIndex || (exIndex === currentExIndex && rows.some(r => r.exIndex === exIndex && r.pair != null))
    // THE TOUR'S ANCHOR (22 Nov 2026): the main lift, opened for the effort stop so its question is on screen.
    const tourAnchor = exIndex === tourAnchorIndex
    const expanded = (exIndex in expandOverrides ? expandOverrides[exIndex] : defaultExpanded) || (tourAnchor && tourStage === TOUR_OPENS.effort)
    if (expanded) openNow.push(ex.name)
    const { rowEx, printedEasedFrom, progressedLoad } = liveRowExercise(ex, { progressedLoads, progressedAddedLoads, layoff, profile, notes: progressionNotes, ramp })
    return {
      ex: rowEx,
      dayName,
      loadSource: loadSourceFor(ex),
      // A persisted block-level hold (VISION.md Step 4 — see block-review.ts)
      // takes precedence over the live single-session note: it reflects a
      // real judgment made across the whole prior block, not just whether
      // last session's sets hit the top of the rep range.
      // A break outranks a block hold for the first session back: the hold is about
      // the block before, the break is about today.
      progressionNote: layoff.band !== 'none' && (progressionNotes[ex.name] || printedEasedFrom != null)
        ? (progressionNotes[ex.name] ?? { note: layoffLiftNote(layoff, printedEasedFrom!, progressedLoad!), didProgress: false })
        : blockHoldNoteToday(ex, progressedLoad) ? { note: blockHoldNoteToday(ex, progressedLoad)!, didProgress: false } : progressionNotes[ex.name],
      // The faint "last time" numbers would offer (and a blank tick would log) the
      // weight from before the break, so they step aside while weights are eased.
      // ...and while a lift is finding its weight: last time's numbers are the ones that were too easy.
      easedForBreak: easesWeights(layoff) || findsWeight(ex.name),
      // The set nudge never moves a weight UP: from 28 weeks pregnant, or a lift eased for being away (S4, 30 Nov 2026).
      // ...or a lift held after Too hard or a short session, whose row asks for the reps he got, not the range (22 Dec 2026).
      noHeavierToday: lateInPregnancyToday || !!progressionNotes[ex.name]?.staleEased || !!progressionNotes[ex.name]?.holding,
      // A LIFT THAT WAS TOO EASY LAST TIME FINDS ITS WEIGHT TODAY (his ruling, 11 Nov 2026, "One tap per lift"): the
      // calibration week's own search, on that one row. Never while weights are eased after a break.
      showCalibrationCue: calibrationAnchorIndex === exIndex || findsWeight(ex.name),
      // Every row of a calibration week, not just the anchor: the cue lands
      // once, but the chip above the number has to say the same thing on all
      // of them.
      isCalibrationWeek: !!currentMesoWeekObj?.isCalibrationWeek || findsWeight(ex.name) || rowEx.calibration_ramp === 'block',
      // ASK HOW IT FELT, once the lift's sets are done: a loaded lift with a number, in a week where the answer
      // can mean something. Not a deload (light on purpose), not the calibration week (already a search).
      askEffort: asksEffort(ex, currentMesoWeekObj),
      // A BODYWEIGHT LIFT IN REPS (4 Dec 2026): its effort words, the next-set line and the added-load offer.
      // One allowance (the plan's own gates for a belt) for the offer, the next-set line and the effort words.
      bodyweightLift: isBodyweightRepLift(ex) ? {
        allowance: bodyweightAllowanceOf(ex, { profile, mesocycle, currentWeek: currentMesoWeekObj, layoff }),
        belted: rowEx.suggested_added_load_kg != null,
        addedKg: rowEx.suggested_added_load_kg ?? null,
      } : null,
      onAcceptAddedOffer: onAcceptAddedOffer ? (kg: number) => onAcceptAddedOffer(ex.name, kg) : undefined,
      addedOfferTaken: takenOffers[ex.name] != null,
      // THE QUESTION, while weights are not eased after a break and his sets of it have not started (playbook).
      easyAsk: !easesWeights(layoff) ? progressionNotes[ex.name]?.easyAsk : undefined,
      easyStepPicked: easySteps[ex.name],
      onPickEasyStep: onPickEasyStep ? (kg: number) => onPickEasyStep(ex.name, kg) : undefined,
      onOpenPlateCalc,
      onOpenHistory,
      onOpenDetail,
      profile,
      onSwap: () => onOpenSwap(dayName, exIndex, ex.name, sayDay),
      onBan: () => onBan(ex.name),
      onRemove: onRemove ? () => onRemove(exIndex, ex.name) : undefined,
      removeLabel: removeVerbFor(workout, exIndex),
      onChangeDose: onChangeDose ? () => onChangeDose(exIndex) : undefined,
      onMove: onMove ? (direction: -1 | 1) => onMove(exIndex, direction) : undefined,
      canMoveUp: exIndex > 0,
      canMoveDown: exIndex < workout.exercises.length - 1,
      banBusy: banBusy === ex.name,
      onSetCompleted: restAfterSet,
      onBuildUpDrawn,
      expanded,
      onToggleExpanded: () => setExpandOverrides(prev => ({ ...prev, [exIndex]: !expanded })),
      // "01", "02" in the order the session is done, supersets included.
      index: at(exIndex) + 1,
      // The first exercise with sets still to do: "· now" on its card (2a).
      isCurrent: exIndex === currentExIndex,
      tourAnchor,
    }
  }

  // See PeekPanel for the reasoning — one definition, so a promoted main lift
  // can never appear on one screen and not the other.
  const firstMainLiftGroupIndex = mainLiftGroupIndex(groups, workout!.exercises)
  // The row the app tour's Exercise stops point at: the main lift, else the first exercise (tour-stage.ts).
  const anchorGroup = groups[firstMainLiftGroupIndex] ?? groups[0]
  const tourAnchorIndex = !anchorGroup ? -1 : anchorGroup.kind === 'single' ? anchorGroup.exIndex : anchorGroup.members[0]?.exIndex ?? -1
  const conditioningDay = isConditioningDay(workout!.exercises)

  const isGroupExpanded = (g: ExerciseGroup) =>
    g.kind === 'single'
      ? rowProps(g.ex, g.exIndex).expanded
      : g.members.some(m => rowProps(m.ex, m.exIndex).expanded)

  // 2a: closed exercises are hairline rows; the open one is its own mint-edged
  // card. A single row carries its label itself ("Main lift · now" on the card,
  // a small "Primer" over a closed row); a superset keeps the label over the
  // pair, because it names the pair.
  return (
    <div className="flex flex-col">
      {groups.map((g, i) => {
        const expanded = isGroupExpanded(g)
        const label = sectionLabelFor(g, i === firstMainLiftGroupIndex, conditioningDay)
        return (
          <div
            key={i}
            className={g.kind === 'single' && expanded ? 'my-2.5' : 'flex flex-col gap-2.5'}
            style={g.kind === 'single' && expanded ? undefined : { borderBottom: '1px solid var(--hairline)' }}
          >
            {g.kind === 'single' ? (
              <ExerciseRow {...rowProps(g.ex, g.exIndex)} sectionLabel={label} />
            ) : (
              <div className="flex flex-col gap-2.5 py-3">
                <SectionLabel text={label} expanded={expanded} />
                <SupersetGroup
                  label={g.label}
                  members={g.members.map(m => ({ props: rowProps(m.ex, m.exIndex) }))}
                />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}


/** Today's lifts he had logged before he ticked a sign: what was done, in words, with nothing to press. */
function HeldDone({ workout, logs }: { workout: WorkoutDay; logs: readonly { exercise_name: string; is_warmup?: boolean | null }[] }) {
  const done = workout.exercises.map(e => ({ name: e.name, sets: logs.filter(l => l.exercise_name === e.name && !l.is_warmup).length })).filter(e => e.sets > 0)
  return (
    <ul className="flex flex-col" data-testid="held-done">
      {done.map(e => (
        <li key={e.name} className="flex min-h-11 items-center justify-between gap-3 text-[0.9375rem]" style={{ borderBottom: '1px solid var(--hairline)' }}>
          <span className="min-w-0 truncate">{e.name}</span><span className="shrink-0 text-[0.8125rem] text-muted-foreground">{e.sets} {e.sets === 1 ? 'set' : 'sets'} done</span>
        </li>
      ))}
    </ul>
  )
}

/**
 * The bottom of the range, beside its twin. Needed by the progression engine
 * to tell a build-up step from a ramped WORKING set — both can sit at 85% of
 * the top weight, and only the reps separate them.
 */

// ASK HOW IT FELT, once the lift's sets are done: a loaded lift with a number, in a week where the answer can mean
// something. Not a deload (light on purpose), not the calibration week (already a search). The row and the watch ask by
// this one rule (W-C 6).
function asksEffort(ex: WorkoutDay['exercises'][number], week: { is_deload?: boolean; isCalibrationWeek?: boolean } | undefined): boolean {
  // AND A BODYWEIGHT LIFT IN REPS (4 Dec 2026): "Too easy" moves it on to a harder version (bodyweight-progression.ts).
  return (ex.suggested_load_kg != null || isBodyweightRepLift(ex)) && !week?.is_deload && !week?.isCalibrationWeek
}

function parseRestSeconds(rest: string): number {
  const match = rest.match(/(\d+)/)
  return match ? parseInt(match[1]) : 60
}

/** The way back from a peeked day's short card: one button, 44px tall, the same on every such card. */
function PeekBackToToday({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="ghost" className="min-h-11 text-muted-foreground" data-testid="peek-back-today" onClick={onClick}>
      Back to today
    </Button>
  )
}

