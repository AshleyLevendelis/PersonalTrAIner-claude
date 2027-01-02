import { Fragment, useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo, type ReactNode } from 'react'
import { forWeek } from '@/lib/edit-week'
import { lifterContextOf } from '@/lib/lifter-context'
import { withoutCoachReason } from '@/lib/card-rationale'
import { offerWordsProblem, mentionsPain, exchangeUserTurns, scopeChoiceNeeded, asksToPause, minutesSaid, minutesStated, noGymWorkout, saysNoGym, kitSaid, formatSaid, weekdaysSaid, saysRecurring, designAsked, itemsNamedByHim } from '@/lib/offer-rules'
import { designForProfile, kitAllowance, homeKitHolds, designHasNoGym, asksForJumps, designedName, type DesignFormat } from '@/lib/workout-designer'
import { DESIGNER_WORDS } from '@/lib/designer-words'
import { repeatDates, weekdayList, repeatStillAllowed } from '@/lib/own-workout-repeat'
import { recordDesignerSwaps, forgetDesignerSwaps, recheckDesignerSwaps, readDesignerSwaps } from '@/lib/designer-swaps'
import { allowedEquipmentFor } from '@/lib/exercise-plan'
import { plannedWeightCeiling } from '@/lib/weight-ceiling'
import { SYMPTOM_WORDS } from '@/lib/symptom-words'
import { CRISIS_LINE, saysCrisis } from '@/lib/crisis'
import { dayAndDate, justDayLabel, withoutOfferWords } from '@/lib/offer-text'
import { dayArgInHisWords, liftMissingToday } from '@/lib/said-day'
import { bestFor } from '@/lib/hold-best'
import { sportToOffer, sportIsOtherTraining, alreadyNoted } from '@/lib/sport-offer'
import { dueDateAsked, dueDateSaid, DUE_DATE_REBUILD_WORDS } from '@/lib/due-date-ask'
import { healthConditionsOf, healthConditionsKnown, HEALTH_LIST_NOT_KNOWN, healthConditionsInWords, mealRestrictionsOf, noteForProfile, isPregnant, saidPregnant, PREGNANCY_TICK_WORDS, pregnancyWeeksOn, isHealthCondition, zonesBarred } from '@/lib/health-conditions'
import { conditionsSaid, conditionOfferName, HEALTH_CONDITION_OFFER_WORDS } from '@/lib/condition-offer'
import { plainTyped } from '@/lib/typed-text'
import { isRunningGoal, runningGoalLabel, raceDateWords, weeksBetween, reachableByRace, chooseRunningDays, raceDateMissing, RACE_DATE_QUESTION } from '@/lib/running'
import { blockShape, type RoundConfig } from '@/lib/timer-engine'
import { cardioSessionRounds, sessionMinutesFor, PLANNED_ROUNDS_WORDS } from '@/lib/planned-rounds'
import { circuitName, couldReplaceASession } from '@/lib/circuit'
import { circuitRoundConfig, circuitPillShape, circuitFormatOf, scoreSaid, scoreIsValid, lastScoreFor, circuitScores, sameWorkoutKey, scoreLine, compareLine, circuitLength, configOfRecord, runOf, scoreOnDay, type CircuitScore } from '@/lib/circuit-score'
import { CIRCUIT_SCORE_WORDS } from '@/lib/circuit-score-words'
import { ownCircuitView } from '@/lib/own-circuit'
import { putBackSetOfScore, scoreHolding } from '@/lib/circuit-day'
import { saveCircuitScore, undoCircuitScore } from '@/components/timers/circuit-score-save'
import { textBesideSave, contextNoteText } from '@/lib/save-reply'
import { goalAsk, goalAmount, goalLabel } from '@/lib/goal-ask'
import { rpeToStore, effortLabel, cardioReadback, type EffortKey } from '@/lib/cardio-effort'
import { cardioLineAs, splitActivity } from '@/lib/cardio-lines'
import { easeOffQuestion } from '@/lib/cardio-ease-off'
import ReactMarkdown from 'react-markdown'
import { rebuildDayAroundMainLift } from '@/lib/session-rebuild'
import { buildCoachMealSummary, buildCoachUpcomingSummary, mealsContaining } from '@/lib/meal-ingredients'
import type { AddGroceryDaysResult } from '@/lib/grocery-store'
import { weekdayLong, dayLabel, datedWithYear } from '@/lib/day-labels'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Send, CheckCircle2, ArrowDown, RotateCcw, AlertCircle, Trash2, Mic, MessageCircle, PlayCircle, Timer, Camera, Reply, Copy, X, Play, Flag } from 'lucide-react'
import { linkifyBareUrls, videosForMessage, withoutCantPlayVideos } from '@/lib/exercise-video'
import { parseTimerSuggestion, type TimerSuggestion } from '@/lib/timer-engine'
import { startLabel } from '@/lib/round-setup'
import { MEAL_LIKE_OFFER, datesLabel, wholeMealLike } from '@/lib/meal-like-offer'
import { kgInText, openButtonLabel, openTargetInReply, openedLine, requestOpen, screenNamedInReply } from '@/lib/open-request'
import { useTimers } from '@/hooks/useTimers'
import { useShowNumbers } from '@/lib/show-numbers'
import { sessionSetCount } from '@/lib/session-count'
import { todayScreenCell, screenEatenKcal, coachTodayCalories } from '@/lib/coach-screen-numbers'
import { tabHash } from '@/lib/app-route'
import { sessionLineFor, sessionButtonFor } from '@/lib/session-request'
import { appAnsweredAsk } from '@/lib/app-answered'
import { pastDayRefusal } from '@/lib/past-day'
import { todayStartBlockedBy } from '@/lib/one-page'
import { requestSessionFinish } from '@/lib/session-finish-channel'
import { plannedSetProgress } from '@/lib/session-derive'
import { isMovementPrepRow } from '@/lib/session-duration'
import { readAloud } from '@/lib/read-aloud'
import { ReportReplyButton } from '@/components/chat/ReportReplyButton'
import { ListenButton } from '@/components/chat/ListenButton'
import { getActiveMesocycleWeek } from '@/lib/calculations'
import { computeBMR, staticTDEEFor, resolveBodyMetrics, nutritionReferenceWeightKg } from '@/lib/macro-calculator'
import { getAppNow, getSessionDateContext, getLocalDateString } from '@/lib/dev-clock'
import { groupMessages, bubblePositions, bubbleRadius, groupTimestamp, timeLabel } from '@/lib/chat-groups'
import { supabase } from '@/lib/supabase'
import { isTestingWeekDate } from '@/lib/calibration-anchor'
import { deleteSessionQuestion, deletedSessionLine, workingSetCount } from '@/lib/session-delete-words'
import { sessionTitle } from '@/lib/exercise-history'
import { getRecentLogsWithWarmups, formatLogsForAI, cardioHistoryForCoach, markSessionCompleted, clearSwapIfNamed, readSwappedFor, setDeliberateRest } from '@/lib/daily-tracking'
import { saveChatCache, loadChatCache, clearChatCache } from '@/lib/chat-cache'
import { chatStarters } from '@/lib/chat-starters'
import { preparePhoto, photoMessageText } from '@/lib/photo-prepare'
import { stuckLifts, lowProtein, tirednessBuilding, coachPatternLines, prescriptionLookup, heldByPlanLifts } from '@/lib/coach-patterns'
import { stuckLiftReads, weekKindOf } from '@/lib/progression-reads'
import { workoutWhen } from '@/lib/workout-when'
import { progressionFactLine } from '@/lib/progression-options'
import { loadChatSummary, saveChatSummaryLocally, messagesToSummarise, nextSummary, type ChatSummary } from '@/lib/chat-summary'
import { isMissingColumnError } from '@/lib/missing-column'
import { attentionReasons, nextSeenAttention, hasUnseenAttention, hasUnreadCoachMessage, waitingOnAnswer, loadSeenAttention, saveSeenAttention } from '@/lib/chat-unread'
import { weeklyAverage, weeklyAverageLine, finishedDaysThisWeek } from '@/lib/weekly-average'
import { swapPoolMeal, setMealPick, getMealPicksForDate, clearMealPick, recordMealEvent, getEatenByDate, getTodayLedger, loggedEventsBySlot, type MealSlotName } from '@/lib/meal-store'
import { buildCoachEatenSummary, eatenWindow } from '@/lib/coach-eaten'
import { buildCoachWeekReview, weekReviewDates } from '@/lib/coach-week-review'
import { changeSinceStart } from '@/lib/weight-trend'
import { getExerciseEntry, getExerciseId, dayLiftPatterns, getVolumeRole } from '@/lib/exercise-db'
import { PLAN_UPDATE_WORDS } from '@/lib/plan-update'
import { SMART_BLOCK_FALLBACK as SMART_BLOCK_WORDS } from '@/lib/smart-blocks-lazy'
import { createPendingAction, claimPendingAction, declinePendingAction, markExecuting, resolvePendingAction, getPendingAction, expireOldPendingActions, isWithinUndoWindow, undoWindowEndsAt, pendingWindowPassed, offerSurvivesFailedSave, type PendingActionReceipt } from '@/lib/pending-actions-store'
import { APPEND_PROPOSAL_KINDS, INTENT_PROPOSAL_VERB, buildIntentProposal } from '@/lib/intent-proposal'
import { buildWeighInProposal, executeWeighIn, WEIGH_IN_RECEIPT_HOLD_DETAIL, weighInCorrectionReceiptDetail, type WeighInPayload } from '@/lib/weigh-in-proposal'
import { getWeighInPicture, targetsToday } from '@/lib/nutrition-targets'
import { pickAccountabilityCheckIn } from '@/lib/accountability'
import { undoEatenCorrection } from '@/lib/eaten-correction'
import { isBirthday } from '@/lib/body-units'
import { wontText, timingRuleEffect, APPLIES_AT_NEXT_REBUILD } from '@/lib/fact-display'
import { executeExerciseSwap, executeExerciseRemove, executeExerciseReorder, executeExerciseAdd, type ExerciseAddPayload, executeExerciseBan, type ExerciseBanPayload, undoSessionEdit, type ExerciseRemovePayload, type ExerciseReorderPayload, executeMealSwap, executeMealAddition, applyMealOptionToSlot, undoMealAddition, undoExerciseSwap, executeInjuryAdaptation, executeLastingInjury, executeInjuryRecovered, bringStandInsBack, planAsSavedRead, executeEquipmentAdaptation, executeVolumeChange, volumeStepForWeek, executeSessionShorten,
  executeSessionRebuild, executeScheduleChange, executeStyleChange, executeGoalChange, executeSessionLength, executeRunningGoal, type RunningGoalPayload, executeCardioDays, type CardioDaysPayload, executeEnjoyedTraining, type EnjoyedTrainingPayload, executeConcurrentActivity, executeRestDay, undoRestDay, executeMissedSession, undoMissedSession, type MissedSessionPayload, undoWeekRangeChange, type ExerciseSwapPayload, type MealSwapPayload, type InjuryAdaptationPayload, type LastingInjuryPayload, type InjuryRecoveredPayload, type EquipmentAdaptationPayload, type VolumeChangePayload, type SessionShortenPayload, type SessionRebuildPayload, type ScheduleChangePayload, type StyleChangePayload, type GoalChangePayload, type SessionLengthPayload, type ConcurrentActivityPayload, type RestDayPayload, executeSessionMove, undoSessionMove, type SessionMovePayload, executeSwapForActivity, undoSwapForActivity, type SwapForActivityPayload, executeCircuitLog, undoCircuitLog, type CircuitLogPayload, executeCardioLog, undoCardioLog, type CardioLogPayload, executeCardioSession, emptyRestRow, type CardioSessionPayload, executeSessionKindToday, undoSessionKindTodayWrite, planExerciseDose, executeExerciseDose, type ExerciseDosePayload, pastSessionRow, undoPastDayLog, setPastSet, type PastDayLogToken, type SessionKindTodayPayload, planAsSaved } from '@/lib/pending-action-executor'
import { planSessionKindToday, sessionKindFrom, buildSessionKindTodayProposal, SESSION_KINDS } from '@/lib/session-kind'
import { STYLE_OPTIONS, OFFERED_STYLE_OPTIONS, DURATION_OPTIONS, GOAL_OPTIONS } from '@/lib/onboarding-slots'
import { getDurationBudgetSeconds } from '@/lib/session-duration'
import { MOVEMENT_DEMANDS, TIMES_OF_DAY, canonicalDay, activityDays, describeActivity, reorderTracksForClassDays, HEAVY_TRACKS, activityCountsAsLoad, countWorkingSets } from '@/lib/concurrent-activity'
import { demandsForSport, statedEffortFor } from '@/lib/sport-demands'
import { getSplitForDays, generateMesocycle, setRandomSource, resetRandomSource } from '@/lib/exercise-plan'
import { seededRngFromKey } from '@/lib/seeded-random'
import type { ConcurrentActivity, FitnessGoal, ExerciseSetLog, Exercise } from '@/lib/types'
import { isVolumeAdjustable } from '@/lib/volume-adjust'
import { buildMealAdditionProposal, type MealAdditionPayload } from '@/lib/meal-addition'
import { mealOnDay as mealOnDayFor } from '@/lib/meal-on-day'
import { buildMealLogProposal, type MealLogPayload, type MealLogComputed } from '@/lib/meal-log-proposal'
import { takeFoodLogHandoff, armFoodLogHandoff, handoffCardLine } from '@/lib/food-log-handoff'
import { buildCustomMealProposal } from '@/lib/custom-meal'
import { buildMealFoodAddProposal, withKnockOn } from '@/lib/meal-food-add'
import type { MealKnockOnFn, MealKnockOn } from '@/lib/meal-knock-on'
import type { PoolOption } from '@/lib/meal-generation'
import type { FreestyleController } from '@/lib/freestyle'
import { MEALS_ELSEWHERE_REFUSALS, type MealsElsewhereController } from '@/lib/coach-routes/meals-elsewhere'
import { oneLiftWeightAsk, oneLiftWeightReply } from '@/lib/one-lift-weight'
import { asksHowMuch } from '@/lib/meal-addition'
import { buildMealMoveProposal, type MealMovePayload } from '@/lib/meal-move'
import type { MealRefit } from '@/lib/meal-refit'
import { startFatLossQuiet, fatLossQuietNow } from '@/lib/fat-loss-quiet'
import { fatLossContext, fatLossLine, optionLabel, FAT_LOSS_NOTHING_TO_CHANGE, type FatLossReading, type FatLossController, type FatLossOption, type FatLossUndoRecord } from '@/lib/fat-loss-trend'
import type { TopUpOutcome, TopUpPlan } from '@/lib/meal-top-up'
import { emptyMealsForCoach } from '@/lib/empty-meal'
import type { MealDayMoveArgs, MealDayMovePayload, MealDayMoveResult } from '@/lib/meal-day-move'
import { rebalanceSaid, rebalanceAskText, kcalSaid, mealsNamed, type MealRebalanceController, type MealRebalancePayload } from '@/lib/meal-rebalance'
import { DEFAULT_POOL_SIZE, computeSlotBudgets, skipsBreakfast } from '@/lib/meal-generation'
import { EATING_OUT_REFUSALS, EATING_OUT_SIZES, EATING_OUT_WORDS, eatingOutMacros, eatingOutOption, eatingOutSizeSaid, type EatingOutController, type EatingOutSize, eatingOutRangeWords } from '@/lib/eating-out'
import { executeMealMove, undoMealMove, mealMoveStillHolds, profileAfterConcurrentActivity } from '@/lib/pending-action-executor'
import { detectPlanClaim, planClaimFloorText, withoutPlanClaims } from '@/lib/plan-claim'
import { detectTodayClaim, todayClaimFloor, type TodayFacts } from '@/lib/today-claim'
import { buildMealFoodRemoveProposal, buildMealFoodReplaceProposal, buildMealFoodResizeProposal } from '@/lib/meal-food-edit'
import { buildMealSwapProposal, swapDiffFromTrial } from '@/lib/meal-swap-proposal'
import { bestAmongLogged, logBubble } from '@/lib/log-words'
import { appAsksFirst } from '@/lib/app-asks-first'
import { logDayFor, refusalToTakeOff, type PastLogDay } from '@/lib/chat-log-date'
import { planStartDate } from '@/lib/program-calendar'
import { feelingAskedToday } from '@/lib/feeling-asked'
import { timerStartedLine, timerLineInReply, timerRunningLine, lengthLabel, type TimerRequest, type LiveTimer } from '@/lib/timer-request'
import { whyInYourPlanFor } from '@/lib/why-in-plan'
import { whyCardioInPlan, whyConditioningExercise } from '@/lib/why-cardio'
import { isStartingOut } from '@/lib/starting-out'
import { ask, whichOne, didNotSave, EASE_OFF_HALF_SAVED, easeOffHalfSaved, STAND_INS_NOT_BACK, bestReadingOf, recordPhrase, weeksOnPlanSentence, NOT_LOADED_YET, WEEK_NOT_LOADED, RECEIPTS, RECEIPTS_UNDONE, SESSION_KIND_BLOCK_ADDED, sessionKindOtherDayDone, LOG_WORDS, OFFER_UNREACHABLE, SCOPE, MORE_MEALS, DAY_MOVE, REBALANCE, PLAN_RESTART, layoffCardLine, coachShortcutLabel, opensTodaysSession, READY_YES, READINESS_WORDS } from '@/lib/coach-voice'
import { layoffStatus, NO_LAYOFF, easesWeights, type LayoffStatus } from '@/lib/layoff'
import { beltLiftNames, buildCoachLiftDoses, cardWeightsForChat, coachLoadSourceKey, coachLoadSourceWords, liveLoadFactsFromCard, type LiveLoadFacts } from '@/lib/coach-load-source'
import { doseNoNumberRoute, PAIN_TRIAGE_QUESTION } from '@/lib/dose-ask'
import { restartStillOffered } from '@/lib/plan-restart'
import { getLastWorkingSessionDate, getSetsForDates, readSetsForDate, ensureSessionSynced, writeHistoricalSession, type SaveSetInput } from '@/lib/set-log-store'
import { isHedged } from '@/lib/definite-mention'
import { KIT_ITEMS, KIT_ITEM_LABELS, isKitItem, kitStatementInUserWords, kitItemsSaidNotOwned, describeKitStatement, kitItemsFor, kitOf, kitLine, kitInWords, type KitStatement } from '@/lib/kit-list'
import type { KitController } from '@/lib/kit-change'
import { prescriptionLine } from '@/lib/activity-day'
import { EQUIPMENT_OPTIONS, describeEquipmentAccess } from '@/lib/picker-options'
import { compileFoodDislikes, compileSoftExercisePreferences } from '@/lib/fact-compiler'
import { replacementNamed, coachSwapPick, swapOptionsBlock } from '@/lib/coach-swap-pick'
import { namedFoodClash, namedFoodKindAsk, clashSentence, allergyRefusal, likeClash, likeRefusal } from '@/lib/named-food-clash'
import { allergiesOf, allergyLine, allergyName, type Allergen } from '@/lib/allergies'
import { carriesPen, describesReaction, REACTION_FIRST_LINE, allergensSaid, recordFor, ALLERGY_OFFER_WORDS, withoutSafetyPromises, ALLERGEN_RULES } from '@/lib/allergy-chat'
import { withoutAllergenFreeClaims } from '@/lib/allergen-free-claims'
import { withAllergenFoodsChecked } from '@/lib/allergen-suggestions'
import { firmFoodExclusions, foodDislikesToAsk, DISLIKE_ASK, mergeFoodsToAvoid } from '@/lib/food-exclusions'
import { isRedFlagTurn, readRedFlag, writeRedFlag, redFlagStateAt, unpromptedAfterRedFlag, RED_FLAG_WORDS } from '@/lib/red-flag'
import { PAUSE_WORDS } from '@/lib/plan-pause'
import { exercisesThatFit } from '@/lib/exercise-shortlist'
import { liftForReply } from '@/lib/reply-lift'
import { BodyStage } from '@/components/BodyStage'
import { bodyFor } from '@/hooks/useBodyShapes'
import { swapExerciseInMesocycle, type SwapScope } from '@/lib/mesocycle-edit'
import { swapNameFallback } from '@/lib/swap-name-fallback'
import { recordEaseOffOrPutBack, type PlanAdaptationRow } from '@/lib/plan-adaptations-store'
import { loadPlanEditContext } from '@/lib/plan-edit-context'
import { planDaysInWindow, planWeeksOnDate, describeDateSpan, dayAndMonth, shortDate, type PlanDayOnDate } from '@/lib/plan-guard'
import { areaInWords, endsOn, isAdaptationActive } from '@/lib/effective-constraints'
import { detectPlanInvalidation, rebuildFromCurrentWeek, rebuildKeepsLifts, rebuildLoadCarries, type PlanInvalidation } from '@/lib/plan-invalidation'
import { resolveRebuildStart, describeRebuild } from '@/lib/rebuild-card'
import { updateProfileField } from '@/lib/profile-store'
import { substituteForInjury, substituteForEquipment, assessAdaptation, countSlots } from '@/lib/plan-adaptations'
import { useActiveSession } from '@/hooks/useActiveSession'
import { useSpeechToText } from '@/hooks/useSpeechToText'
import { useViewportInset } from '@/hooks/useViewportInset'
import { keepsComposerFocus, refocusComposer } from '@/lib/composer-focus'
import { TAB_BAR_HEIGHT_PX } from '@/components/BottomTabBar'
import { useBottomDockHeight } from '@/hooks/useBottomDockHeight'
import { cn } from '@/lib/utils'
import { parseWorkoutEntries, resolveExerciseName, type ParsedSetGroup, type WorkoutEntryInput } from '@/lib/set-parse'
import { resolveExerciseOnSession, firstDayWith } from '@/lib/swap-target'
import { banBlastRadius, banConfirmLines, banLoses } from '@/lib/screen-ban'
import { sessionRefForDayArg, sessionRefForPlanDay, sessionRefFromCell, editTarget, sayDayIn, type SessionRef } from '@/lib/session-ref'
import { removeExerciseFromSession, moveExerciseInSession, addExerciseToSession, isAddedSession, removeAddedSession, deleteAddedSessionQuestion, ADDED_SESSION_PREFIX } from '@/lib/session-edit'
import { removeRoute } from '@/lib/remove-route'
import { waterAmountIn } from '@/lib/water-units'
import { readWaterUnit } from '@/lib/water-unit-store'
import { describeEditImpact } from '@/lib/session-balance-cost'
import {
  assessEdit, applyTradeoff, askText, askKey, shouldAsk, askIsAllowed, downgradeToCard,
  type Tradeoff, type EditContext,
} from '@/lib/edit-tradeoff'
import { reasonChipsFor, reasonQuestion, equipmentNothingToChange, type ReasonedEditKind } from '@/lib/edit-reason'
import { assessMealEdit, mealAskKey, type MealEditKind, type MealEditContext } from '@/lib/meal-tradeoff'
import { settleWeek } from '@/lib/settle-week'
import { shortenOrFloor, SHORTEST_VERSION_MINUTES } from '@/lib/exercise-plan'
import { resolveAdditionAnywhere, nearCopyNote } from '@/lib/exercise-add-candidates'
import { ensureNearCopies } from '@/lib/near-copies-loader'
import { swapPatternAdvice, swapHardStop, swapFitWarnings } from '@/lib/swap-advice'
import { blockSwapEndsOn, lastDayOfBlock } from '@/lib/block-swap-until'
import { buildCoachLiftFeel } from '@/lib/lift-feel-context'
import { buildCoachSetupAnswers } from '@/lib/setup-answers-context'
import { buildCoachOwnWorkouts } from '@/lib/own-workouts-context'
import { buildCoachWatchWaiting } from '@/lib/watch-workout-context'
import { buildCoachMealMarkers } from '@/lib/meal-markers-context'
import { buildCoachTightness } from '@/lib/tightness-context'
import { tightnessWarmup } from '@/lib/tightness'
import { normalizeWarmup } from '@/lib/session-derive'
import { readWatchOffers } from '@/lib/watch-workouts'
import { withWatchMention, readWatchMentioned, rememberWatchMention, carriesWatchMention, mayMentionToday } from '@/lib/watch-mention'
import { loadOwnWorkouts, ownWorkoutsOn, ownWorkoutSummary, tickOwnRecord } from '@/lib/own-workout'
import { isPlanSet } from '@/lib/own-day'
import { followOwnCorrection, ownSetsOf, undoOwnRecord, type OwnRecordChange } from '@/lib/own-correct'
import { isOwnNumber, saidSet } from '@/lib/circuit-sets'
import { ownPlans, workoutFromPlan } from '@/lib/own-workout-plans'
import { oneSetCorrection, repsSaidNot } from '@/lib/one-set-correction'
import { planLiftEffort, lastDayWithLift, readLiftEffort } from '@/lib/coach-routes/lift-effort'
import { effortFromRpe as liftEffortFromRpe } from '@/lib/lift-effort'
import { planOwnWorkoutOffer, applyOwnWorkout, undoOwnWorkout, ownWorkoutStopAtApply, type OwnWorkoutPayload } from '@/lib/own-workout-offer'
import { dayLengthParts, formatDayLength } from '@/lib/session-duration'
import { planDaysForDate, liveWeekPlanOf, snapPlanStart } from '@/lib/plan-week'
import { restoreMesocycle } from '@/lib/mesocycle-persistence'
import { onLatestPlan, rowNow } from '@/lib/plan-live'
import { canonical } from '@/lib/canonical'
import { offerStillHolds, fingerprintWeeks, undoStillFits, weeksAlreadyBack, weeksUndoWrites, dayStillAsWritten, planReadsAsBefore } from '@/lib/offer-still-holds'
import { dayHasSession } from '@/lib/day-verbs'
import { trainingDaysAfterMove, wrongRestDayClaim } from '@/lib/rest-day-claims'
import { planTrainToday, asksForWeightsSession } from '@/lib/train-today'
import { readBorrowedDay, writeBorrowedDay } from '@/lib/borrowed-day'
import { isPausedOn, planPausedSince, restsForDueDate } from '@/lib/plan-pause'
import { addDays, daysBetween, dayNameOf, sessionForDate, resolveMoveTarget, planDayChange, clearedMarkLine, markedDay, dayChangeAsk, dayChangeCost, parseAlsoDoing, alsoDoingRow, alsoDoingImplication, alsoDoingLeadClause } from '@/lib/session-move'
import { executeLogWorkout, type ReplacedSetPreImage } from '@/lib/nl-logging-executor'
import { planMoveLoggedSets, applyMoveLoggedSets, moveLine } from '@/lib/move-logged-sets'
import { decideChatMove } from '@/lib/move-logged-sets-chat'
import { normalizeExternalUrl } from '@/lib/chat-links'
import { buildFirstRunIntro, isFirstChat, planShapeFromMesocycle, type FirstRunSessionBrief } from '@/lib/first-run-intro'
import { withTypesStoodDown } from '@/lib/workout-types'
import { buildSessionReview, resolveTodaysWorkout, trainedPlan, splitDayLogs, SESSION_FACTS_UNREAD, type CardioRow, type OwnDone } from '@/lib/session-review'
import { DAYS_AROUND_UNREAD } from '@/lib/readiness-record'
import { isPRCacheLoaded, getPRBaseline, computeSessionPRs } from '@/lib/pr-engine'
import { readSessionSummary } from '@/lib/session-summary-store'
import { readCardioLogsForDate } from '@/lib/cardio-log-store'
import { buildCoachExerciseSummary, buildCoachPhaseBrief, nextSessionAfter, partOfDay, stampTurnTime, stampTurnOutcome, outcomeOfCard, summariseTodayWork, type TurnOutcome } from '@/lib/chat-plan-context'
import { createFact, createGoal, createContextFact, retireFact, retireContextFact, abandonGoal, type UserFactRow, type UserGoalRow, type UserContextFactRow } from '@/lib/memory-store'
import { resolveExerciseTarget, resolveFoodTarget } from '@/lib/fact-compiler'
import { checkFactConflict, checkGoalConflict } from '@/lib/memory-reconcile'
import { classifyConfirmationReply } from '@/lib/confirmation-reply'
import { getPRCache } from '@/lib/pr-engine'
import { loadDashboardData, type DashboardData } from '@/lib/dashboard-data'
import { getAllItems as getAllGroceryItems, addItemLocal, setCheckedLocal, undoAddLocal, deleteItemLocal, restoreRowsLocal, type GroceryItemRow, type GroceryCategory } from '@/lib/grocery-store'
import { GROCERY_AISLE_LABEL, chatGroceryAmount } from '@/lib/grocery-display'
import { logWater, undoLog as undoWaterLog, subscribeWaterStore } from '@/lib/water-store'
import { subscribeCardioLogStore, deleteCardioLog, isPlausibleCardioDuration, isPlausibleDistanceKm, getCardioLogsForDateMerged, removeCardioLog, restoreCardioLog, type CardioLogView } from '@/lib/cardio-log-store'
import { matchLoggedActivity } from '@/lib/cardio-remove'
import { subscribeMealStore } from '@/lib/meal-store'
import { easyRanHard } from '@/lib/heart-trends'
import { useZoneBasisRead } from '@/hooks/useZoneBasis'
import { getStepsForDate, logStepsManual, restoreStepsForDate, isPlausibleStepCount, MAX_PLAUSIBLE_DAILY_STEPS, isPhoneApp } from '@/lib/steps-store'
import { buildCoachStepsSummary } from '@/lib/steps-context'
import { buildCoachInjuriesSummary } from '@/lib/injuries-context'
import { buildCoachWaterSummary } from '@/lib/water-context'
import { ProposalCard } from '@/components/chat/ProposalCard'
import { TypewriterMarkdown } from '@/components/chat/TypewriterMarkdown'
import { ReceiptCard } from '@/components/chat/ReceiptCard'
import { ClarificationCard, answerPlaceholderFor } from '@/components/chat/ClarificationCard'
import type { ChatMessage, UserProfile, MacroTargets, WorkoutDay, MealPlanDay, MesocycleWeek, PlanAction, ChatPendingActionView, ChatReceiptView, ChatClarificationView, TrainingStyle } from '@/lib/types'
import { DEFAULT_REVEAL_SPEED, type RevealSpeed } from '@/lib/reveal-speed-store'
import { FEEL_SCALE, type SessionFeel } from '@/lib/types'
import { takeChatPrefill, CHAT_PREFILL_EVENT } from '@/lib/chat-prefill-store'
import { loadFeelContext, buildFeelBrief, feelRun, recordSessionFeel, readSessionEffortOrUnread, type FeelContext } from '@/lib/session-feel'
import { useTrainingWeek, readTrainingWeeks } from '@/hooks/useTrainingWeek'
import { lessonDue, lessonBrief, lessonTaughtIn, taughtFromRows, actionDataWithLesson, type TaughtLesson } from '@/lib/coach-lessons'
import { pausedForDueDateOf } from '@/lib/plan-pause'
import { cardioDaysContextLine, cardioDaysTurn, readCardioDaysChip } from '@/lib/cardio-days-advice'
import { enjoyedTrainingContextLine } from '@/lib/jump-gates'
import { recommendationsContextLine, refusalTurn } from '@/lib/refusal-turn'
import { noteGpHold } from '@/lib/gp-hold-now'
import { gpHoldSay, healthCheckFact, gpPlanSay, waitsForGp, GP_WORDS } from '@/lib/gp-hold'
import { requestGpClear, saysGpCleared } from '@/lib/gp-hold-store'
import { gpGated } from '@/lib/offer-rules'
import { conditioningContextLine, conditioningFullWeek, conditioningTurn, conditioningWeekFor, weekShapeFrom } from '@/lib/conditioning-week'
import { alreadyPlannedLine, hardNextToClass, sameSessionOnDay } from '@/lib/cardio-card-checks'
import { CONDITIONING_BUTTONS, asksSportConditioning, isConditioningAdd } from '@/lib/sport-conditioning-ask'

/** The app's own kind for "Add these to my plan" under its conditioning answer; built as a cardio-session card. */
const CONDITIONING_WEEK_KIND = 'app_conditioning_week'
import { asksWhatToday, todayAnswer, safetyAnswerWhenDown, COACH_DOWN_LINE, COACH_ERROR_LINE, COACH_OFFLINE_LINE } from '@/lib/coach-down-answer'
import { sessionMovements, missedYesterdayFrom, emptyChatGreeting } from '@/lib/coach-opener'
import { cleanReplyText, applyMessageBreaks, ACTION_TAG_RE, QUICK_REPLIES_RE } from '@/lib/reply-text'
import { rowToMessage, addServerMessages } from '@/lib/chat-history-merge'
import { historyWithReply, offerAnsweredBy, replyActionData, replyRefFor, findReplyTarget, type ReplyRef } from '@/lib/chat-reply'
import { replyGestures } from '@/components/chat/reply-gestures'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { markMomentAnswered } from '@/lib/moment-log'
import { TAP_EVENT, noteTapped, takeTapped, takeTapFromAddress } from '@/lib/notification-tap'
import { TRAINING_TIME_CHIPS, type Finding } from '@/lib/coach-decide'
import type { SpeakInput } from '@/lib/coach-app'
import type { SleepFlag } from '@/lib/sleep-nights'
import type { RecoveryFlag } from '@/lib/heart-trends'
import { getActiveSessionRecord } from '@/lib/active-session-store'

const TRAILING_BRACKET_RE = /\[(?:ACTION|QUICK_REPLIES|BREAK)[^\]]*$/i
const PAGE_SIZE = 20
/**
 * The coach's avatar colour (header and thread). One constant, so the two
 * avatars can never drift apart. Every stop is a theme token, so it follows
 * the theme and the accent. NOT the bubbles' — see the bubble's own note.
 */
const COACH_GRADIENT = 'linear-gradient(180deg, color-mix(in oklab, var(--primary) 84%, white), var(--primary-2))'

/**
 * How long the first bubble will wait for its inputs before saying what it
 * can with what it has.
 *
 * A ceiling, not a delay: the opener finalises the instant everything it
 * reads has arrived, which on a warm load is well inside this. The number
 * only bites on a slow network, where the choice is between a slightly later
 * accurate opener and an immediate wrong one.
 */
const OPENER_MAX_WAIT_MS = 2500
// The coach's turn waits for what changed to settle: it is never on the way to the first paint.
const COACH_TURN_DELAY_MS = 800
const COACH_TURN_LIMIT_MS = 60_000
// How long the chat waits for the coach to write a message in its own words
// (her ruling 6 Nov 2026, "Coach writes, app checks") before the fact's own sentence goes.
const OPENER_COACH_WAIT_MS = 4500

// Chat round 2, item 2 — the model splits a reply into consecutive sent
// messages with a [BREAK] line. Collapsed here into a blank-line paragraph
// break so each beat renders as its own visually separated block. NOTE this
// is a paragraph split, not yet a genuinely separate chat bubble per part —
// see the round-2 report for the remaining piece.

/**
 * A COACH BUBBLE IS NEVER BOTH EMPTY AND FEATURELESS.
 *
 * Reported live 15 Sep 2026 with a screenshot: three turns in a row — one of
 * them just "Hello" — rendered as a green avatar and nothing else. No
 * sentence, no card, no chips, no Retry.
 *
 * WHY THE FLOOR THAT ALREADY EXISTED DID NOT CATCH IT. There is one and it is
 * right for the case it was built for: the edge function's plain turn runs
 * `resolvePlainReply`, so a model that skips a turn still produces a sentence.
 * But the CLIENT had none, and several server paths return `reply: ""` on
 * purpose — log_workout and the memory intents hand back an empty string
 * because the client is supposed to author the copy itself. Any turn that
 * comes back empty and then fails to author anything renders as silence.
 *
 * EMPTY IS ONLY A DEFECT WHEN THERE IS NOTHING ELSE. A card, a receipt, a
 * clarification or a row of chips IS the response for some turns; printing a
 * sentence above one would be noise. Hence the second argument.
 *
 * IT REPORTS RATHER THAN INVENTS. Guessing a coaching reply here would be the
 * silent-success path the send path's error branch was written to remove —
 * worse than silence, because it looks real.
 *
 * ONE HOME, TWO CALLERS. The send path and the Retry path both build a
 * message, and the Retry path was the worse of the two: it blanked AND cleared
 * `lastFailedInput`, so a retried blank lost the button that produced it.
 */

/** The chat box grows to about six lines before it scrolls (1 Nov 2026). */
const COMPOSER_MAX_PX = 160

export function floorReply(strippedText: string, hasSomethingElse: boolean): { text: string; blank: boolean } {
  if (strippedText.trim()) return { text: strippedText, blank: false }
  if (hasSomethingElse) return { text: strippedText, blank: false }
  // NO "TAP RETRY" HERE. Marking the message failed already renders the
  // affordance twice — an inline line and a button — so instructing them a
  // third time read as nagging on a real screen. Read off the driver's
  // screenshot, not reasoned about: this sentence says WHAT HAPPENED and the
  // existing failed-state UI says what to do about it.
  return { text: 'That came back empty — nothing came through from your coach.', blank: true }
}

// THE SAME CLEAN-UP THE COACH'S SERVER APPLIES before it saves a reply or sends it to her phone (6 Nov 2026).
const stripTags = cleanReplyText

function stripStreamingTags(text: string): string {
  let cleaned = applyMessageBreaks(text).replace(ACTION_TAG_RE, '').replace(QUICK_REPLIES_RE, '')
  cleaned = cleaned.replace(TRAILING_BRACKET_RE, '')
  cleaned = cleaned
    .split('\n')
    .filter(line => {
      const l = line.trim()
      if (/assigned \((ADD|REMOVE|MOVE)\)/i.test(l)) return false
      if (/no fatigue conflicts detected/i.test(l)) return false
      if (/active training days configured/i.test(l)) return false
      if (/RECALIBRATED —/.test(l)) return false
      if (/^Schedule updated —/.test(l)) return false
      return true
    })
    .join('\n')
  return cleaned.trim()
}

function extractQuickReplies(text: string): string[] {
  const match = QUICK_REPLIES_RE.exec(text)
  QUICK_REPLIES_RE.lastIndex = 0
  if (!match) return []
  return match[1]
    .split('|')
    .map(opt => opt.trim().replace(/^"|"$/g, ''))
    .filter(Boolean)
}

const CATEGORY_LABEL_FOR_RECEIPT = GROCERY_AISLE_LABEL

// THE FIVE ALLERGENS WITH NO TAG MECHANISM AT ALL (chat-gemini's
// ALLERGEN_HONESTY_BLOCK names the same five) — keyed by the exact word a
// dislike would be recorded under, matching how the filter itself works
// ("purely on the word said, not other names for the same thing"). Used by
// resolveAndSaveMemory's food_preference receipt so the caveat and the
// hidden forms reach the user even when the model said nothing this turn.
const UNTAGGED_ALLERGEN_HIDDEN_FORMS: Record<string, string> = {
  sesame: 'tahini, hummus, and halva',
  celery: 'stock cubes and stock',
  mustard: 'mayonnaise, salad dressings, and curry sauces',
  lupin: 'lupin flour, used in some gluten-free breads and pasta',
  sulphite: 'dried fruit, wine, and wine vinegar',
  sulphites: 'dried fruit, wine, and wine vinegar',
}

/** The exercise and session edits whose day may be one he marked; its note leads the card (28 Nov 2026). */
const DAY_NOTE_KINDS = new Set(['propose_exercise_swap', 'propose_exercise_add', 'propose_exercise_remove', 'propose_exercise_reorder', 'propose_session_shorten', 'propose_session_rebuild', 'propose_volume_change', 'propose_session_kind_today'])

/** What propose_train_today's card carries: the session borrowed onto today, and the borrow before it (none). */
interface TrainTodayPayload { date: string; day: string; focus: string; previous: string | null }

/** What propose_session_delete's card carries to Apply: the session it names, by id, and the words it was named in. */
interface SessionDeletePayload { date: string; sessionId: string; title: string; working: number }

/** What propose_cardio_remove's card carries to Apply and Undo: the log as it was, so Undo can put it back. */
interface CardioRemovePayload { date: string; dayWord: string; line: string; log: CardioLogView }

interface FavoriteMeal {
  name: string
  meal_slot: string
  times_used: number
}

interface ChatAssistantProps {
  profile: UserProfile
  /**
   * The profile a POOL of exercises is built from: `profile` plus anything
   * temporarily being eased off (effective-constraints.ts). Used wherever the
   * coach picks or offers an exercise. Never saved — every profile write below
   * uses `profile`.
   */
  poolProfile?: UserProfile
  /** The ease-off read behind poolProfile landed (the lead's re-review of f88f3f0, item 2): today's rows the coach is
   *  given stand a calibration ramp down while it is not known, as the card does. */
  adaptationsKnown?: boolean
  /** Temporary changes to the plan running now, loaded by App with the plan. */
  activeAdaptations?: PlanAdaptationRow[]
  /** Fired when a card here starts a temporary change, so App re-reads them. */
  onAdaptationsChanged?: (added?: PlanAdaptationRow) => void
  /** Ends a temporary change early; resolves to a sentence when it could not. */
  onEndAdaptation?: (id: string) => Promise<string | null>
  /** The rebuild offer — App asks, and only a yes rebuilds. Same road as Profile's. */
  onPlanInvalidated?: (invalidation: PlanInvalidation) => void
  /** A profile answer the chat set was taken back: App withdraws its rebuild offer, or offers the rebuild back when the plan was rebuilt for it. */
  onProfileAnswerUndone?: (before: Partial<UserProfile>, cardId: string) => 'withdrawn' | 'offered' | 'kept' | 'none'
  /**
   * The kit list's one controller (kit-change.ts) — the SAME object Profile's
   * ticks are handed, so a "no bands" said here and one ticked there are
   * priced and saved by one function against one plan. Absent: the card says
   * it cannot change the kit from here.
   */
  kitController?: KitController | null
  // ITEM 1 OF THE ADVISE-THEN-ALLOW HANDOVER (agreed with Builder A, 28 Nov 2026): each is the SAME controller or save
  // the screen uses, passed from App, so the coach's card applies through the screen's own path. Optional until App
  // passes them; a card is offered only when its prop is there.
  /** Profile's "Meals cooked for me" grid controller (makeMealsElsewhereController). */
  mealsElsewhere?: MealsElsewhereController
  /** Nutrition's freestyle-day controller (useMealDays' `freestyle`). */
  freestyle?: FreestyleController
  /** Profile's macro-split save (handleMacroSplitChange), true when it landed. */
  onMacroSplitChange?: (patch: Partial<UserProfile>) => Promise<boolean>
  /** Today's chosen dish per meal, the object Nutrition draws (the meal-markers context block). */
  chosenMeals?: Partial<Record<MealSlotName, PoolOption>>
  /** Living targets from computeTargets (M0) — the SAME numbers the Nutrition tab shows, respecting the user's selected macro mode. Null when a body metric is missing; already guarded internally (line ~355) before any use. */
  macros: MacroTargets | null
  exercisePlan: WorkoutDay[]
  /** The plan as stored: what every card is worked out on, applied to and put back to. */
  mesocycle: MesocycleWeek[]
  /** The plan as the screens draw it (rest from her due date, due-date-rest.ts): what the coach is told is on a day. Never edited, never saved. */
  shownPlan?: MesocycleWeek[]
  /** When the CURRENT plan was generated — the live-week anchor (C0 Part 6). Falls back to profile.created_at upstream. */
  planCreatedAt?: string
  mealPlan: MealPlanDay[]
  exerciseExclusions: string[]
  /** Latest daily_metrics weigh-in — keeps the chat's bmr/tdee/weight context in lockstep with the Nutrition tab (living targets, M0). */
  latestWeightKg?: number | null
  /** The weight the targets are worked out from (App's anchor, M58): the coach's BMR/TDEE read it, so its TDEE and its target agree. */
  targetWeightKg?: number | null
  onPlanUpdate: (action: PlanAction) => void | Promise<void>
  onLogsUpdated?: () => void
  /**
   * What else on the plan changes if a new option becomes a date's meal — the
   * app's own trial (useMealDays' dayMove.knockOn), the same function the
   * Nutrition screen's add-a-food sheet is handed, so the two cards cannot
   * disagree. Absent: the card says it could not check.
   */
  onMealKnockOn?: MealKnockOnFn
  /** The same trial for a meal moved to another slot: both legs pinned at once, the day's total said (2 Nov 2026). */
  onMealKnockOnMove?: (date: string, legs: { slot: MealSlotName; option: PoolOption }[]) => Promise<MealKnockOn>
  /** Fired when a chat log_weight action lands so the app recomputes living targets. */
  /** Resolves with the setup weight the weigh-in corrected, when it was a same-day correction (his "Correct it now"). */
  onWeightLogged?: () => void | Promise<void | { correctedStartKg?: number } | undefined>
  /** Fired after a confirmed propose_exercise_swap executes — App.tsx's setMesocycle, since the executor is pure and returns the new array rather than mutating App.tsx's state directly. */
  onMesocycleUpdated: (mesocycle: MesocycleWeek[]) => void
  /** Fired after a confirmed propose_injury_as_lasting/propose_injury_recovered writes fitness_profiles.injuries directly (executeLastingInjury/executeInjuryRecovered) — mirrors ProfileScreen's own onProfileChanged so App.tsx's profile state stays in sync with a write chat made outside its own setProfile calls. */
  onProfileChanged: (patch: Partial<UserProfile>) => void
  /**
   * Fired after a confirmed propose_goal_change has written the new goal and
   * rebuilt the plan — App.tsx's handleRegenerateAllMeals, so the meals follow
   * the calorie and macro targets the goal just moved. Ashley's ruling,
   * 17 Sep 2026: training AND food, from this week.
   *
   * Lives in App rather than here for the same reason every other generation
   * input does: App owns the live targets, the dietary preferences and the
   * meal pools. Optional so a host that has no meals to rebuild (the chat
   * harness) is not forced to invent one.
   */
  onGoalMealsNeedRebuild?: () => Promise<void>
  /**
   * WHETHER TODAY'S MEALS HAVE DRIFTED, and by how much — computed once in
   * App.tsx and handed to BOTH surfaces, rather than recomputed here.
   *
   * That is the whole parity guarantee for this capability rather than an
   * optimisation: the coach literally cannot offer a resize the Nutrition tab
   * would not offer, and cannot state a number the screen would not state,
   * because there is one answer and both read it. Null when the day fits or
   * the offer was already turned down.
   */
  mealRefit?: MealRefit | null
  /**
   * FAT LOSS STALLING (11 Dec 2026, fat-loss-trend.ts): the app's one reading of his trend, the same one Nutrition's
   * offer shows, and the one Apply / Undo both surfaces write through. The coach is told the reading as data each turn
   * and its card can only offer what the reading offers.
   */
  fatLossTrend?: FatLossReading | null
  fatLoss?: FatLossController
  /** The one write path, shared with the screen's own Resize button. Reports what actually landed so the receipt can say so. */
  onMealRefitConfirm?: () => Promise<{ updated: number; failed: number } | null>
  /**
   * MORE OPTIONS FOR EVERY MEAL (29 Sep 2026): which meals are short and by how
   * many, computed once in App.tsx and handed to BOTH surfaces, the same
   * parity-by-construction the resize has. Null only when the body details the
   * targets need are missing. `building` is the first plan still being made.
   */
  mealTopUp?: (TopUpPlan & { building: boolean }) | null
  /** Meals he chose that have no dishes saved (15 Nov 2026, the coeliac nurse), worked out once in App. */
  emptyMeals?: MealSlotName[]
  /** The day the new meals would start, read from the shopping list; null when the list cannot be read. */
  onMealTopUpStart?: () => Promise<{ from: string; label: string; beyondStrip: boolean } | null>
  /** The one run, shared with the Nutrition tab's own button. Null when it could not start. */
  /** `startTomorrow` is her pick of the sooner button (M62), offered only when the start is past the day strip. */
  onMealTopUpConfirm?: (startTomorrow?: boolean) => Promise<TopUpOutcome | null>
  /**
   * START THE PLAN AGAIN FROM WEEK 1 after a very long break (layoff.ts) — App's one
   * function, the same one the Exercise tab's offer calls. A sentence on failure, null on success.
   */
  onRestartPlan?: () => Promise<string | null>
  /** "Update my plan to the latest version" (plan-update.ts): App's one controller, shared with the Exercise line and Profile. */
  planUpdate?: import('@/lib/plan-version').PlanUpdateController | null
  /** Smarter blocks (smart-blocks-controller.ts): the Exercise card's own controller, so the coach offers what it would. */
  smartBlocks?: import('@/lib/smart-blocks-controller').SmartBlockController | null
  /** The readiness check-in (readiness-controller.ts): the Exercise card's own controller, so the coach offers what it would. */
  readiness?: import('@/lib/readiness-controller').ReadinessController | null
  /** Pause or resume the plan (his "Add a pause"): App's one function, the same Profile's switch calls. Null when done. */
  onPlanPause?: (pause: boolean) => Promise<string | null>
  /**
   * SWAPPING A MEAL WITH ANOTHER DAY'S (Ashley, 29 Sep 2026: they swap
   * places). Both from App's week hook, the very functions the Move sheet on
   * the Nutrition tab calls: `plan` builds the card off the live week, and
   * `confirm` re-plans and writes, so the coach cannot offer a swap the sheet
   * would refuse. Absent, the coach says it has no plan to work from.
   */
  onMealDayMovePlan?: (args: MealDayMoveArgs) => Promise<MealDayMoveResult>
  onMealDayMoveConfirm?: (payload: MealDayMovePayload) => Promise<import('@/lib/pending-actions-store').PendingActionReceipt>
  /** Puts a confirmed swap back (the same function the Move sheet's Undo calls). */
  onMealDayMoveUndo?: (payload: MealDayMovePayload) => Promise<import('@/lib/pending-actions-store').PendingActionReceipt>
  /**
   * MOVING CALORIES FROM ONE MEAL TO ANOTHER (Ashley, 20 Oct 2026: "Ask how much first"). The very controller the Move
   * sheet's "Or move some of its calories to…" calls (useMealDays' `rebalance`): the ask, its amounts, the card, the
   * write and the Undo, so the coach cannot offer a move or an amount the sheet would not. Absent: no plan to work from.
   */
  onMealRebalance?: MealRebalanceController
  /** Marks a meal out, or puts it back: the same controller the meal sheet on Nutrition calls (his 12 Nov 2026 ruling). */
  onEatingOut?: EatingOutController
  /** Fired after a confirmed propose_meal_swap executes — mirrors App.tsx's handleSwapMealSlot's setManualMealPicks, the ONLY thing that makes a swapped-in pool option actually render as today's pick. Without this the receipt would claim a swap the Nutrition tab never shows — exactly the incident this framework exists to prevent. */
  /** Returns whether the pick actually persisted — a receipt must never say "Swapped" for a write that didn't land. */
  onMealSwapApplied: (slot: MealSlotName, chosenName: string) => Promise<boolean>
  /** The Nutrition strip's next six days, by name (27 Sep 2026) — what the coach is told those days hold. */
  upcomingMeals?: { date: string; dayName: string; meals: Partial<Record<MealSlotName, string>> }[]
  /** A confirmed propose_meal_swap for an UPCOMING day — the strip's own write, so chat and tap cannot differ. */
  onUpcomingMealPickApplied?: (date: string, slot: MealSlotName, chosenName: string) => Promise<boolean>
  /**
   * The meal options were changed for a day that is NOT today (an Undo took a dish back out): re-read them, and touch
   * nothing of today's. onMealSwapApplied(slot, '') also re-reads, but it drops TODAY's shown pick for that meal.
   */
  onMealOptionsChanged?: () => Promise<void>
  /** add_day_to_grocery_list and its undo — the strip's own two functions. */
  onAddMealDayToGrocery?: (date: string) => Promise<AddGroceryDaysResult | null>
  onRemoveMealDayFromGrocery?: (date: string) => Promise<AddGroceryDaysResult | null>
  /** Confirmed propose_meal_pool_refresh — generates ADDITIONAL options for one slot and keeps the existing ones. Lives in App.tsx because that's where every generation input (disliked foods, timing rules, cuisines) already is. Returns the names added, or an error string. */
  onFindMoreMealOptions: (slot: MealSlotName) => Promise<{ added: string[]; error?: string }>
  /** Memory & goals (VISION-ARCHITECTURE.md §1) — active facts/goals/context, loaded by App.tsx alongside the profile. Read-only here: resolveAndSaveMemory writes through memory-store directly and calls onMemoryChanged so App.tsx re-fetches, the same "the client is the only writer, the caller reloads after" shape pending_actions uses. */
  memoryFacts: UserFactRow[]
  memoryGoals: UserGoalRow[]
  memoryContextFacts: UserContextFactRow[]
  onMemoryChanged: () => void | Promise<void>
  /** Deep-link target for a memory receipt's "View in profile" button — Memory merged into Profile, so this opens Profile scrolled to the relevant section. */
  onOpenProfile?: (section?: 'goals' | 'facts' | 'context') => void
  /** Grocery list (VISION-ARCHITECTURE.md §5.4) — current items, for the "what's on my list" context snapshot and duplicate-merge decisions. Same "client is the only writer, caller reloads after" shape as memory. */
  groceryItems: GroceryItemRow[]
  onGroceryChanged?: () => void | Promise<void>
  /** Deep-link target for a grocery receipt's "View list" button — navigates to the Tools tab. */
  onOpenGrocery?: () => void
  /** Fired after a chat water log so App.tsx/Dashboard can refresh their own local water state (same "caller reloads after" shape, though water-store's own local-first merge already reflects the write immediately for anything reading it fresh). */
  onWaterChanged?: () => void | Promise<void>
  /** Re-read steps after a chat log, so the Exercise tab does not sit on a stale number. */
  onStepsChanged?: () => void | Promise<void>
  /**
   * Bumped by App whenever something the coach READS changed on another tab —
   * a set logged, steps entered on the Exercise tab, water tapped in.
   *
   * THIS TAB NEVER UNMOUNTS. It is the only TabsContent with forceMount (App
   * keeps the conversation alive across tab switches), so unlike Nutrition or
   * Exercise it does not get a fresh mount and a fresh read when you come back
   * to it. Everything it fetches for itself would otherwise be read once per
   * session and quoted for the rest of the day.
   */
  dataVersion?: number
  /** Deep-link target for a steps receipt — steps live on Exercise. */
  onOpenExercise?: () => void
  /** Deep-link target for a water receipt's "View" button — navigates to the Dashboard tab. */
  onOpenDashboard?: () => void
  /**
   * Fired whenever "the coach has something that wants an answer" changes —
   * an unreviewed session, a missed day (coach-opener.ts, `attention`), or a
   * reply from the coach the trainee has not seen yet (chat-unread.ts).
   * App.tsx turns it into the indicator on the chat tab. Reported from here
   * rather than computed in App.tsx because this component is force-mounted
   * and already holds every input; a second copy of the rule upstream would
   * be a second thing to drift.
   *
   * Already accounts for what has been seen — App renders it as-is. That
   * bookkeeping moved here on 6 Sep 2026 when the unread reply became a
   * third reason: App's single seen-flag could only track one of them, so a
   * new reply arriving under an already-seen feel question was silently
   * swallowed. See chat-unread.ts's header.
   */
  onAttentionChange?: (has: boolean) => void
  /**
   * Whether the chat is the tab currently on screen. The component is
   * force-mounted, so being mounted says nothing about being visible — and
   * "they have seen it" is exactly the difference. Passed in rather than
   * sniffed from the DOM: the parent's `data-[state=inactive]:hidden` is a
   * styling detail this should not depend on.
   */
  chatVisible?: boolean
  /** User's chat typewriter-reveal-speed preference (Settings → Profile). Defaults to 'normal' if omitted. */
  revealSpeed?: RevealSpeed
  /**
   * What sits at the right of the chat's own header after the clear button —
   * App passes the ProfileMenu gear, because the chat covers the page (design
   * 2a) and App hides its floating gear while the chat is open so it never
   * shows twice. Optional: a screen that passes nothing simply has no gear.
   */
  headerAction?: React.ReactNode
  /** The offline / not-saved badge, under the name: pinned over the page it covered the picture and the name. */
  headerStatus?: React.ReactNode
  /** Vision Step 6 — any pending "start heavier next block?" suggestions currently showing on the dashboard banner, so the coach can discuss one if asked directly. Confirming/declining still only happens via the banner's own buttons, not from here (see load-suggestions.ts's own doc comment on why chat-driven confirm is out of scope for this pass). */
  pendingLoadSuggestions?: string[]
}

/** The coach tools that rebuild the rest of the plan; each card is finished by finishRebuildCard. */
const REBUILD_CARD_KINDS = new Set(['propose_schedule_change', 'propose_session_length', 'propose_running_goal', 'propose_style_change', 'propose_goal_change', 'propose_concurrent_activity', 'propose_cardio_days', 'propose_enjoyed_training'])
/** The rebuild cards whose Undo writes weeks back THEN a setting: a retry after the setting's save failed must finish. */
const REBUILD_UNDO_KINDS = REBUILD_CARD_KINDS

/**
 * IS THIS NUMBER IN HIS OWN MESSAGE? Digits, or one to twenty in words. The evidence rule in code (the lead's review
 * SHOULD 5, then MUST 2 of item 1): a number the coach sends that his words do not hold is asked about, never written.
 */
const NUMBER_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty']
/** Undo of a card whose plan could not be read back after Apply: nothing to check it against, so nothing is written. */
const UNDO_UNCHECKABLE = "I can't check your plan is still as that change left it, so I've left it as it is. Ask me for the change you want and I'll do it from here."

function numberInHisWords(n: number, userSaid: string): boolean {
  const said = userSaid.toLowerCase()
  return new RegExp(`(^|[^\\d.])${String(n).replace('.', '\\.')}(?![\\d])`).test(said) || (Number.isInteger(n) && n >= 0 && n <= 20 && new RegExp(`\\b${NUMBER_WORDS[n]}\\b`).test(said))
}

/**
 * ONLY for a proposal this client does not know at all. Every tool it knows says what it could not do in its own
 * words (run 5, H27, 11 Oct 2026: "end the knee adjustment early" got this line from a builder that had no reason
 * to give, as if the plan had changed under her).
 */
const UNKNOWN_PROPOSAL_REFUSAL = "I couldn't find that on your current plan — it may have changed since you last looked."

/** The cards that would put a food on her plate: a named food her restrictions keep out never gets one (H41). */
const FOOD_OFFER_KINDS = new Set(['propose_meal_swap', 'propose_meal_addition', 'propose_custom_meal', 'propose_meal_food_add', 'propose_meal_food_replace'])


/** How long a cleared chat can be put back (the app's other Undo lines use ten seconds or more). */
const CLEAR_UNDO_MS = 10_000

/** The one sentence for a session put on a day while the plan is paused. */
const MOVE_WHILE_PAUSED = 'Your plan is paused: this session is one of your own, nothing else becomes due, and the pause carries on.'
/** Meal tools that only trade places: their refusals are about days, never about what is in a food. */
const MEAL_PLACE_KINDS = new Set(['propose_meal_day_move', 'propose_meal_move', 'propose_meal_rebalance', 'propose_meal_refit', 'propose_meal_top_up'])
/** Offers about what a day's training is: a newer one replaces an older one. */
const SAME_DAY_KINDS = new Set(['propose_session_move', 'propose_session_kind_today', 'propose_session_rebuild', 'propose_train_today', 'propose_rest_day', 'propose_missed_session', 'propose_session_activity_swap'])


export function ChatAssistant({ profile, poolProfile: poolProfileProp, adaptationsKnown = false, activeAdaptations = [], onAdaptationsChanged, onEndAdaptation, onPlanInvalidated, onProfileAnswerUndone, kitController = null, macros, exercisePlan, mesocycle, shownPlan = mesocycle, planCreatedAt, mealPlan, exerciseExclusions, latestWeightKg, targetWeightKg, onPlanUpdate, onLogsUpdated, onWeightLogged, onMesocycleUpdated, onProfileChanged, onGoalMealsNeedRebuild, mealRefit = null, onMealRefitConfirm, fatLossTrend = null, fatLoss, mealTopUp = null, emptyMeals = [], onMealTopUpStart, onMealTopUpConfirm, onRestartPlan, planUpdate = null, readiness = null, smartBlocks = null, onPlanPause, onMealDayMovePlan, onMealDayMoveConfirm, onMealDayMoveUndo, onMealRebalance, onEatingOut, onMealKnockOn, onMealKnockOnMove, onMealSwapApplied, upcomingMeals, onUpcomingMealPickApplied, onMealOptionsChanged, onAddMealDayToGrocery, onRemoveMealDayFromGrocery, onFindMoreMealOptions, memoryFacts, memoryGoals, memoryContextFacts, onMemoryChanged, onOpenProfile, groceryItems, onGroceryChanged, onOpenGrocery, onWaterChanged, onStepsChanged, onOpenExercise, onOpenDashboard, dataVersion = 0, onAttentionChange, chatVisible = false, revealSpeed = DEFAULT_REVEAL_SPEED, pendingLoadSuggestions, headerAction, headerStatus, mealsElsewhere, freestyle, onMacroSplitChange, chosenMeals }: ChatAssistantProps) {
  // "Show numbers" off (slice 4b): no calorie figure in the chat's own pills or cards (QA, 14 Nov 2026).
  const showNumbers = useShowNumbers()
  // NL logging (§3) writes through the SAME frozen session identity +
  // logSet facade SetGrid.tsx uses — never saveSet directly (see
  // nl-logging-executor.ts's own doc comment).
  const activeSession = useActiveSession()
  // What a pool is built from. Falls back to the saved profile, so a caller
  // that passes nothing gets exactly the old behaviour.
  const poolProfile = poolProfileProp ?? profile
  /** The same, as they are in one plan week (edit-week.ts): the versions they do by then, and what her weeks rule out. */
  const poolIn = (weekNumber: number) => forWeek(poolProfile, mesocycle.find(w => w.week_number === weekNumber), planCreatedAt ?? profile.created_at)
  // Turn 6 composer fix: `sticky bottom-0` was inert inside CardContent's
  // `overflow-hidden` (overflow:hidden ancestors don't give sticky anything
  // to stick within — only overflow:auto/scroll do), and the Card's own
  // fixed height never accounted for the independently-`fixed` tab bar. The
  // composer now rides above the tab bar via the exact same fixed-position
  // + keyboard-inset pattern BottomDock already uses.
  const { insetPx: composerInsetPx, isKeyboardOpen: composerKeyboardOpen } = useViewportInset()
  const composerRef = useRef<HTMLTextAreaElement>(null)
  // Notes kept this session, so a second save in the same turn (before the memory list reloads) is caught (W5).
  const notesThisSession = useRef<{ display_text: string; raw_phrase: string }[]>([])
  // A sport note held back for the other-training card, saved after the turn if no card was made (S4).
  const heldSportNote = useRef<{ rawPhrase: string; displayText: string } | null>(null)
  // His message this turn, read by every builder that takes a day (said-day.ts).
  const saidThisTurn = useRef('')
  const composerBoxRef = useRef<HTMLDivElement>(null)

  // Keyed by an in-memory resolverId, not persisted: holds the full
  // entries/groups for a log_workout turn that hit a BLOCKING ambiguity, so
  // answering one ClarificationCard can re-parse and continue rather than
  // losing everything already resolved in that message. Ephemeral by
  // design, same as pendingAction/receipt/clarification on ChatMessage.
  //
  // `correctsPrevious` rides along because answering a clarification RESUMES
  // that turn. Without it the resumed write appended instead of replacing —
  // so a correction that needed one extra detail silently doubled the
  // session, which is the exact harm the executor's own comment describes.
  const parseSessionsRef = useRef<Record<string, { entries: WorkoutEntryInput[]; todaysPlanExerciseNames: string[]; correctsPrevious: boolean; userSaid: string; pastDay?: PastLogDay | null }>>({})

  // Chat round 2, item 4 — "at most one check-in per conversation" is
  // enforced HERE, not by asking the model to remember it said something.
  // The system prompt is rebuilt every turn, so a check-in left in context
  // would be repeated every turn; once a turn has carried it, this flips and
  // the field is omitted from every subsequent turn of this conversation.
  // Ref (not state) deliberately: flipping it must not re-render, and it
  // resets naturally on remount, which is the conversation boundary the
  // brief means.
  const checkInUsedRef = useRef(false)
  // LESSONS THAT BUILD (coach-lessons.ts, her 6 Nov 2026 ruling): what the
  // coach has taught her, read from the coach messages that taught it, and the
  // one lesson offered on this turn, so a [LESSON: id] in the reply is only
  // recorded when it names the lesson the app actually offered.
  // null until read, and after a failed read: no lesson is offered, rather than risk teaching one twice.
  const [taughtLessons, setTaughtLessons] = useState<TaughtLesson[] | null>(null)
  const offeredLessonRef = useRef<string | null>(null)
  /**
   * Every meal option this conversation has actually shown the user, per slot.
   * A ref, not state: nothing renders from it, and it must be readable inside
   * the same async turn that writes it — a setState here would have the swap
   * builder reading the previous render's value and the "you've seen them all"
   * offer arriving one swap late.
   *
   * Deliberately per-conversation rather than persisted. "You've been through
   * your options" is a claim about this sitting; someone coming back a week
   * later should get their pool offered again before being asked to spend on
   * new ones.
   */
  const mealOptionsSeenRef = useRef<Partial<Record<MealSlotName, string[]>>>({})
  const noteMealOptionSeen = (slot: MealSlotName, name: string) => {
    if (!name) return
    const seen = mealOptionsSeenRef.current[slot] ?? []
    if (!seen.some(n => n.toLowerCase() === name.toLowerCase())) mealOptionsSeenRef.current[slot] = [...seen, name]
  }

  // Synchronous fallback opener — used as the initial message before any
  // data has loaded, and upgraded in place once real PR/trend data resolves
  // (see the greeting-upgrade effect below). Still concrete (today's actual
  // session, not a canned "Hi") rather than generic — the coach-persona
  // branching is gone; there's one voice now. `greetName` and `detail` are
  // exposed separately so the upgrade path can prepend a PR line without
  // string-surgery on the composed sentence.
  const greetName = (): string => {
    const name = profile.display_name || ''
    return name ? `Hey ${name}` : `Hey`
  }

  /**
   * When day one actually is, for the first-run opener.
   *
   * Separate from the returning greeting because the two answer different
   * questions. That one only says hello. For someone who
   * finished onboarding ninety seconds ago it is not: there is no recovery
   * yet, and the one thing they want to know is when they start. So a
   * brand-new user whose first training day is not today gets pointed at it
   * instead of asked about a rest they have not earned.
   */
  const firstRunSessionBrief = (): FirstRunSessionBrief | null => {
    // getAppNow, NOT new Date(). This was the one "what day is it" in the
    // component that read the machine's clock directly, while every other one
    // beside it (the opener's week, the greeting's hour, the block checks) goes
    // through the dev-clock seam. Found 14 Sep 2026 by verify:rest-day-race:
    // the coach's very first message named Monday's session as "today" while
    // every other surface named Wednesday's, because only this line had not
    // been told what day the app thinks it is. Inert for a live user — getAppNow
    // returns new Date() when there is no override — but the app has one notion
    // of today and this is now part of it.
    const now = getAppNow(profile.id)
    const nameOfDay = (d: Date) => d.toLocaleDateString('en-US', { weekday: 'long' })
    // THE WEEK THAT DATE IS IN, never the plan's first (QA round 3, 8 Nov 2026): this read `exercisePlan`, which is
    // week 1, so a swap made since (stored on the live weeks) was named back as today's session. The same lookup
    // the returning greeting makes, per date, because "tomorrow" can be in the next week.
    const weeks = mesocycle.length > 0 ? mesocycle.length : 4
    const daysOf = (d: Date) => shownPlan.find(w => w.week_number === getActiveMesocycleWeek(planCreatedAt ?? profile.created_at, d, weeks))?.days ?? exercisePlan
    const sessionOn = (d: Date) => daysOf(d).find(x => x.day === nameOfDay(d))
    // A walk day carries its whole prescription in plannedActivity and has
    // no exercises to list, so mapping the (empty) exercise list produced
    // "Day one is today: Walk — ." in the app's very first message.
    const brief = (day: { focus: string; exercises: { name: string; tier?: string | null }[]; plannedActivity?: { duration?: number; targetRpe?: number } | null }) => ({
      focus: day.focus,
      movements: day.exercises.length > 0
        ? sessionMovements(day.exercises)
        : day.plannedActivity?.duration != null
          ? `${day.plannedActivity.duration} minutes, easy pace`
          : '',
    })

    const today = sessionOn(now)
    if (today) {
      // Late at night "starts today" is a push rather than a welcome. When they train is not known on day one, and
      // nothing is assumed about it (his 22 Dec 2026 brief).
      const past = now.getHours() >= 22
      return { ...brief(today), when: past ? 'whenever' : 'today' }
    }

    for (let ahead = 1; ahead <= 7; ahead++) {
      const d = new Date(now)
      d.setDate(d.getDate() + ahead)
      const day = sessionOn(d)
      if (day) return { ...brief(day), when: ahead === 1 ? 'tomorrow' : nameOfDay(d) }
    }
    return null
  }

  // AN EMPTY CHAT STILL GREETS HIM, unsaved, and says nothing about today (his 22 Dec 2026 brief: what the coach
  // has to say unprompted is a message with a fact behind it, or nothing).
  const buildInitialGreeting = (): string => `${greetName()} — ${emptyChatGreeting(getAppNow(profile.id).getHours())}`

  // Lazy init: restore the last-seen conversation from the synchronous
  // localStorage mirror instantly, before the (async, fire-and-forget-backed)
  // Supabase history fetch below even starts — see chat-cache.ts for why this
  // matters (the DB write for the most recent reply can race a chat-suggested
  // external link's tab backgrounding and never land).
  // THE SENTENCE THAT WAS SEEDED, REMEMBERED RATHER THAN RECOMPUTED.
  //
  // The finalize effect below has to recognise its own untouched opener before
  // replacing it, and it did that by rebuilding the greeting and comparing.
  // That comparison is against a MOVING STRING: buildInitialGreeting reads the
  // plan, so the moment the plan arrives it returns something different from
  // what is on screen, the effect bails, and its cleanup has already cancelled
  // the timer that would have finalised. The arrival being waited for is what
  // killed the wait — measured 8 Sep: with the plan landing at 1.2s the opener
  // was still reading "it's a rest day on your plan" at 6.8s, and the ONLY
  // runs that recovered were the ones where the plan missed the 2.5s deadline.
  const seededGreetingRef = useRef<string | null>(null)
  if (seededGreetingRef.current === null) seededGreetingRef.current = buildInitialGreeting()
  // GROUPED BUBBLES show a time per group, and a reply that lands during the
  // conversation carries no created_at until the thread is reloaded from the
  // database. The screen therefore remembers when it FIRST DREW such a
  // message — a view-only note, never written back to the message. Messages
  // restored from the cache on mount are excluded: they arrived on some other
  // day, and "now" would be a wrong time rather than a missing one.
  const restoredKeysRef = useRef<Set<string>>(new Set())
  const arrivedAtRef = useRef(new Map<string, string>())
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    const cached = profile.id ? loadChatCache(profile.id) : null
    if (cached) restoredKeysRef.current = new Set(cached.map((m, i) => m.id || `msg-${i}`))
    // EVERY BUBBLE CARRIES WHEN IT WAS SAID (1 Nov 2026). The opener had no time, so when the thread was
    // restored on a later day it showed with no day above it and reached the coach unstamped: Friday
    // evening's "today was Push. How'd it go?" read, on Sunday morning, as said just now.
    return cached ?? [
      {
        role: 'assistant',
        content: seededGreetingRef.current as string,
        status: 'complete',
        created_at: new Date().toISOString(),
      }
    ]
  })
  // A question handed over from Home's coach chips. Read once on mount and
  // cleared by the store, so it fills the box but never re-appears later.
  // Filled, NOT sent: the user sees it before it becomes a message.
  const [input, setInput] = useState(() => takeChatPrefill())
  // REPLY TO ONE MESSAGE (his ruling 22 Nov 2026, "1, build it"): the message the next send answers, shown as a strip
  // over the box; the message whose hold menu is open; and the original a tapped quote has just scrolled to.
  const [replyingTo, setReplyingTo] = useState<ReplyRef | null>(null)
  const [messageMenu, setMessageMenu] = useState<string | null>(null)
  const [flashedKey, setFlashedKey] = useState<string | null>(null)
  // ...AND ON EVERY LATER HAND-OVER, because this component never unmounts:
  // the mount read alone missed every question asked after the app opened.
  useEffect(() => {
    const take = () => { const t = takeChatPrefill(); if (t) setInput(t) }
    window.addEventListener(CHAT_PREFILL_EVENT, take)
    return () => window.removeEventListener(CHAT_PREFILL_EVENT, take)
  }, [])
  // THE BOX GROWS WITH WHAT IS IN IT (1 Nov 2026, Ashley: "the text box is only thin and doesn't change size so you
  // can see what you've typed"). It was one fixed line with a scroll inside, so a long message or a voice
  // transcript was read through a slot. It now grows to fit, up to COMPOSER_MAX_PX (about six lines), and only
  // past that scrolls, kept at the end so the newest words are the ones in view.
  //
  // AND WHEN THE APP FILLS IT (1 Nov 2026, found by the whole-app test the same evening): "Adjust today" on Home
  // writes into the box while the chat tab is hidden, where a box measures 0 tall, so it stayed one line and cut
  // the question off until she typed. So it is fitted again whenever it comes into view (its width goes from 0 to
  // real), not only when its text changes.
  const fitComposer = useCallback(() => {
    const el = composerRef.current
    if (!el || el.clientWidth === 0) return // hidden: nothing to measure yet, the observer below runs it on show
    el.style.height = 'auto'
    const full = el.scrollHeight
    el.style.height = `${Math.min(full, COMPOSER_MAX_PX)}px`
    el.style.overflowY = full > COMPOSER_MAX_PX ? 'auto' : 'hidden'
    if (full > COMPOSER_MAX_PX && el.selectionEnd === el.value.length) el.scrollTop = full
  }, [])
  useLayoutEffect(() => { fitComposer() }, [input, fitComposer])
  useEffect(() => {
    const el = composerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    let lastWidth = el.clientWidth
    let frame = 0
    // Fitted on the next frame, not inside the observer: resizing the box from inside its own observer is the
    // "ResizeObserver loop" error.
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth
      if (w === lastWidth) return
      lastWidth = w
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fitComposer)
    })
    ro.observe(el)
    return () => { ro.disconnect(); cancelAnimationFrame(frame) }
  }, [fitComposer])
  // Voice input — captures the input text at the moment listening starts so
  // a live transcript appends after whatever the user already typed, rather
  // than each recognition event (which reports the FULL transcript so far,
  // not a delta) overwriting it.
  const voiceBaseRef = useRef('')
  // TEMPORARY diagnostic — the previous fix for voice-input duplication
  // verified clean against a synthetic SpeechRecognition but the same
  // duplication still reproduces on a real Android device, meaning the
  // synthetic event sequence doesn't match reality. Opt in via
  // `localStorage.setItem('fitplan_voice_debug', '1')` (or the on-screen
  // toggle below) to see the ACTUAL per-event trace from the real engine
  // directly on the phone, no tethered devtools required. Remove once the
  // real failure mode is confirmed fixed.
  const [voiceDebugOn, setVoiceDebugOn] = useState(() => typeof localStorage !== 'undefined' && localStorage.getItem('fitplan_voice_debug') === '1')
  const [voiceDebugLines, setVoiceDebugLines] = useState<string[]>([])
  const speech = useSpeechToText({
    onTranscript: text => setInput(voiceBaseRef.current + (voiceBaseRef.current && text ? ' ' : '') + text),
    onDebugLine: voiceDebugOn
      ? (line: string) => setVoiceDebugLines(prev => [...prev.slice(-24), `${new Date().toLocaleTimeString()} ${line}`])
      : undefined,
  })
  const micLongPressTimerRef = useRef<number | null>(null)
  const micLongPressFiredRef = useRef(false)
  const handleMicClick = () => {
    // A completed long-press already toggled the debug overlay (see
    // onPointerDown above) — the click that follows pointerup must not ALSO
    // start/stop listening.
    if (micLongPressFiredRef.current) {
      micLongPressFiredRef.current = false
      return
    }
    if (speech.isListening) {
      speech.stop()
      return
    }
    voiceBaseRef.current = input.trim()
    speech.start()
  }
  const [isLoading, setIsLoading] = useState(false)
  const [isRecalibrating, setIsRecalibrating] = useState(false)
  const [lastFailedInput, setLastFailedInput] = useState<string | null>(null)
  const [favorites, setFavorites] = useState<FavoriteMeal[]>([])
  // READ-ONLY. StepsRow on the Exercise tab still owns the writing; this is
  // here so the coach can SEE the number, which is what turns "another 3,000"
  // into the right total instead of a replace that wipes the day.
  const [todaySteps, setTodaySteps] = useState<number | null>(null)
  /**
   * Bumped after any write THIS tab makes. Same purpose as `dataVersion` from
   * App, for the half App cannot see: the coach logging water and then quoting
   * the pre-log total two sentences later, because the figure it quotes comes
   * from proactiveData and nothing told proactiveData to look again.
   */
  const [ownWriteVersion, setOwnWriteVersion] = useState(0)
  const bumpOwnWrites = () => setOwnWriteVersion(v => v + 1)

  /**
   * THE LOCAL-FIRST STORES TELL US DIRECTLY, rather than waiting to be told.
   *
   * Ashley, 5 Sep 2026: she logged the rest-day cardio on the Exercise tab and
   * the coach, one message later, asked whether she had done any walking or
   * cycling. Cardio is logged from FOUR places — the rest-day card, the active
   * recovery card, the session finisher and unplanned work — and not one of
   * them told anybody. Threading a callback out of all four would have fixed
   * those four and missed the fifth.
   *
   * Both stores already broadcast on every save, delete and queue flush and
   * nothing in the chat tab was listening. Subscribing covers every writer
   * that exists now, every writer added later, the offline flush, and undo —
   * which a prop from App cannot, because App does not see those either.
   *
   * Meals joined them on 5 Sep 2026, once meal-store had a listener to
   * subscribe to. It matters more here than anywhere: this is the tab that
   * never unmounts, so "calories remaining" was frozen at whatever the day
   * looked like when chat first read it — a user could log every meal and
   * still be told they had the whole day's food left.
   */
  useEffect(() => {
    const bump = () => setOwnWriteVersion(v => v + 1)
    const unsubs = [subscribeCardioLogStore(bump), subscribeWaterStore(bump), subscribeMealStore(bump)]
    return () => unsubs.forEach(u => u())
  }, [])
  const [workoutLogHistory, setWorkoutLogHistory] = useState('')
  /** A photo attached to the next message (photo-prepare.ts): sent once with it, then dropped. */
  const [photo, setPhoto] = useState<{ mime: 'image/jpeg'; data: string } | null>(null)
  const photoInputRef = useRef<HTMLInputElement>(null)
  const sendingPhotoRef = useRef<{ mime: 'image/jpeg'; data: string } | null>(null)
  /** The same 14 days of sets, as rows, for the patterns the app looks for (coach-patterns.ts). */
  const recentLogsRef = useRef<ExerciseSetLog[]>([])
  // ANOTHER PERSON'S SETS ARE NEVER THIS PERSON'S (the lead's review): emptied when the profile changes, read again below.
  // A FAILED READ IS SAID (S3): 'loading' until the read answers, 'failed' when it threw; a read for an earlier profile, or
  // one overtaken by a newer read, is dropped.
  const recentLogsStateRef = useRef<'loading' | 'read' | 'failed'>('loading')
  const recentLogsSeqRef = useRef(0)
  const recentLogsProfileRef = useRef(profile.id)
  recentLogsProfileRef.current = profile.id
  useEffect(() => { recentLogsRef.current = []; recentLogsStateRef.current = 'loading' }, [profile.id])
  const [cardioLogHistory, setCardioLogHistory] = useState('')
  // HEART RATE (his "Build 1, 2 and 3 now", 25 Nov 2026; health-heart.ts readHeartPicture): what the coach is told, and
  // a raised resting heart rate for the opener. Empty with no watch or strap.
  const [heartContext, setHeartContext] = useState('')
  // Read on the phone only, never stored or sent: what a message before today's session may be about.
  const [sleepFlag, setSleepFlag] = useState<SleepFlag | null>(null)
  const [restingFlag, setRestingFlag] = useState<RecoveryFlag | null>(null)
  // AN EASY SESSION THAT RAN HARD (his pick "A", 26 Nov 2026; heart-trends.ts easyRanHard): today's and yesterday's
  // cardio with a heart figure, read with the heart picture; the plan's side is asked of the week at render.
  const [heartRecentCardio, setHeartRecentCardio] = useState<{ date: string; activity_name: string; duration_minutes: number; avg_heart_rate: number; max_heart_rate: number | null }[]>([])
  // SLEEP (his pick "A", 26 Nov 2026; sleep-nights.ts): what the coach is told. Empty with no watch or the switch off.
  const [sleepContext, setSleepContext] = useState('')
  // The coach's turn waits for this read (a raised resting heart rate is its first-ranked offer before a session).
  const [heartLoaded, setHeartLoaded] = useState(false)
  const [quickRepliesDismissed, setQuickRepliesDismissed] = useState(false)

  // ---------------------------------------------------------------------
  // "ONCE PER BLOCK, PER THING" — the guard that stops asking-first becoming
  // nagging. Part of the decision recorded in CLAUDE.md on 14 Sep 2026.
  //
  // IN localStorage, NOT A REF, and the reason is the failure mode. A ref is
  // wiped by a reload, so someone who asks, reloads, and asks again is asked
  // twice about the same thing — which reads as an app that was not listening.
  // Wrapped in try/catch because a private window or blocked site data throws,
  // and the safe direction on failure is ASKING (mildly annoying) rather than
  // going quiet (the failure this whole piece of work exists to fix).
  const askedKeysRef = useRef<Set<string> | null>(null)
  const ASKED_STORE = `tradeoff-asked:${profile.id ?? 'anon'}`
  const readAskedKeys = (): Set<string> => {
    if (askedKeysRef.current) return askedKeysRef.current
    let seed: string[] = []
    try { seed = JSON.parse(localStorage.getItem(ASKED_STORE) ?? '[]') } catch { seed = [] }
    askedKeysRef.current = new Set(Array.isArray(seed) ? seed : [])
    return askedKeysRef.current
  }
  const markAsked = (key: string) => {
    const set = readAskedKeys()
    set.add(key)
    try { localStorage.setItem(ASKED_STORE, JSON.stringify([...set])) } catch { /* asked-again is the safe failure */ }
  }

  /**
   * What an edit costs, and whether to ask about it — computed from the SAME
   * trial the confirm will apply, never from a second guess at what the edit
   * would do.
   */
  // `reasoned` carries what the reason question needs to be asked: which verb
  // it was and which exercise, plus whether the request already SAID why. Only
  // swap and remove set it — the other kinds have no reason question.
  type EditAdvice = {
    verdict: Tradeoff; key: string; scope: EditContext['scope']
    reasoned?: { kind: ReasonedEditKind; exerciseName: string; reasonGiven: boolean }
  }
  /**
   * THE SAME QUESTION, ABOUT FOOD. Ashley's 14 Sep ruling built for exercise;
   * this is the meal half. See meal-tradeoff.ts for why protein leads and why
   * the calorie direction depends on the goal.
   *
   * READS THE DAY OFF `mealPlan`, which the chat already holds, and the new
   * macros off the built PAYLOAD rather than off the card's rows. The payload
   * carries the VERIFIED option — the numbers verifyProposal re-measured — and
   * the rows are formatted strings built FROM those numbers. Parsing "142g"
   * back out of a row would be the three-views-of-one-number trap in a new
   * costume.
   */
  const MEAL_KINDS: Record<string, MealEditKind> = {
    propose_meal_swap: 'meal_swap',
    propose_meal_food_remove: 'meal_food_remove',
    propose_meal_food_replace: 'meal_food_replace',
    propose_meal_food_resize: 'meal_food_resize',
    propose_meal_addition: 'meal_addition',
    propose_meal_food_add: 'meal_food_add',
    propose_custom_meal: 'custom_meal',
  }

  const adviseMealEdit = (
    proposalKind: string,
    payload: Record<string, unknown>,
    foodName?: string,
  ): EditAdvice | null => {
    const kind = MEAL_KINDS[proposalKind]
    if (!kind) return null
    const slot = String((payload as { slot?: unknown }).slot ?? '').toLowerCase()
    const option = (payload as { option?: { macros?: MacroTargets } }).option
    if (!slot || !option?.macros) return null

    const sum = (rows: { calories: number; protein: number; carbs: number; fat: number }[]) =>
      rows.reduce((a, r) => ({
        calories: a.calories + r.calories, protein: a.protein + r.protein,
        carbs: a.carbs + r.carbs, fat: a.fat + r.fat,
      }), { calories: 0, protein: 0, carbs: 0, fat: 0 })

    const items = mealPlan.map(m => ({ slot: m.meal.toLowerCase(), it: m.items[0] })).filter(x => !!x.it)
    const dayBefore = sum(items.map(x => x.it))
    // The edited slot leaves at its old numbers and comes back at its new ones.
    // A slot that is not currently on the plan (an ADDITION) simply has nothing
    // to subtract, which is the correct arithmetic rather than a special case.
    const leaving = items.find(x => x.slot === slot)?.it
    const dayAfter = {
      calories: dayBefore.calories - (leaving?.calories ?? 0) + option.macros.calories,
      protein: dayBefore.protein - (leaving?.protein ?? 0) + option.macros.protein,
      carbs: dayBefore.carbs - (leaving?.carbs ?? 0) + option.macros.carbs,
      fat: dayBefore.fat - (leaving?.fat ?? 0) + option.macros.fat,
    }

    // WHICH BLOCK, off the live plan — the same derivation the exercise side
    // uses, so the two "once per block" counters roll over together.
    const block = mesocycle.find(w => w.week_number === activeSession.liveWeek)?.block_number ?? 1
    const key = mealAskKey({ kind, slot, foodName }, block)

    // ONLY MEAL ASKS FROM THIS BLOCK COUNT. Counting every asked key would let
    // three exercise questions trigger the meal repetition sentence, which
    // would be the app drawing a conclusion about somebody's eating from
    // something they did in the gym.
    const prefix = `${block}:meal`
    const priorCostlyChangesThisBlock = [...readAskedKeys()].filter(k => k.startsWith(prefix)).length

    const ctx: MealEditContext = {
      goal: (profile.fitness_goal ?? 'hypertrophy') as FitnessGoal,
      targets: macros, dayBefore, dayAfter, kind, slot, foodName,
      priorCostlyChangesThisBlock,
    }
    return { verdict: assessMealEdit(ctx), key, scope: 'permanent' }
  }

  const adviseEdit = (ctx: EditContext, reasoned?: EditAdvice['reasoned']): EditAdvice => {
    const block = ctx.before.find(w => w.week_number === ctx.weekNumber)?.block_number ?? 1
    return { verdict: assessEdit(ctx), key: askKey(ctx, block), scope: ctx.scope, reasoned }
  }
  /** The ask for banning a lift: only where it is this week's main lift somewhere (edit-tradeoff's case 2). */
  const banAdvice = (exerciseName: string): EditAdvice | null => {
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    const day = week?.days.find(d => d.exercises.some(e => e.name.toLowerCase() === exerciseName.toLowerCase()))
    if (!week || !day || !exerciseName) return null
    return adviseEdit({ profile, before: mesocycle, after: mesocycle, weekNumber: week.week_number, dayName: day.day, kind: 'ban', scope: 'permanent', exerciseName, exclusions: exerciseExclusions })
  }
  /** The ask for a volume change: an ongoing cut is 'permanent', one week is 'today' (edit-tradeoff's cases 1 and 4). */
  const volumeAdvice = (p: { dayName: string; direction: 'lighter' | 'heavier'; weekNumbers: number[] }): EditAdvice | null => {
    const weekNumber = p.weekNumbers[0] ?? activeSession.liveWeek
    if (!mesocycle.some(w => w.week_number === weekNumber)) return null
    return adviseEdit({ profile, before: mesocycle, after: mesocycle, weekNumber, dayName: p.dayName, kind: p.direction === 'lighter' ? 'volume_lighter' : 'volume_heavier', scope: p.weekNumbers.length > 1 ? 'permanent' : 'today', exclusions: exerciseExclusions })
  }
  /** The running summary of chats older than the coach's window (chat-summary.ts); the phone's copy, then the profile's. */
  const chatSummaryRef = useRef<ChatSummary | null>(loadChatSummary(profile.id, profile.chat_summary))
  const summarising = useRef(false)
  /** Folds the messages that have left the window into the summary: one short coach call, checked before it is kept. */
  const maybeSummarise = async (all: ChatMessage[]) => {
    if (!profile.id || summarising.current) return
    const batch = messagesToSummarise(all.map(m => ({ role: m.role, content: m.content ?? '', created_at: m.created_at, status: m.status })), chatSummaryRef.current)
    if (batch.length === 0) return
    summarising.current = true
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-gemini`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'summarise', turns: batch.map(m => ({ role: m.role, content: m.content })), previous: chatSummaryRef.current?.text ?? null, context: { profile_id: profile.id } }),
      })
      const written = res.ok ? ((await res.json()) as { summary?: unknown }).summary : null
      const next = nextSummary(typeof written === 'string' ? written : null, batch, chatSummaryRef.current)
      if (!next.kept) { if (next.problem) console.warn('[chat] summary not kept:', next.problem); return }
      chatSummaryRef.current = next.summary
      saveChatSummaryLocally(profile.id, next.summary)
      const { error } = await supabase.from('fitness_profiles').update({ chat_summary: next.summary }).eq('id', profile.id)
      if (error && !isMissingColumnError(error, 'chat_summary')) console.error('[chat] summary not saved to the profile', error)
    } catch {
      // No signal or no coach: the previous summary stands and the next batch tries again.
    } finally {
      summarising.current = false
    }
  }
  // Older messages that have left the coach's window are folded into the summary once a reply has landed (never while
  // one is being written), checked before it is kept. maybeSummarise does nothing until a batch is due.
  useEffect(() => {
    if (isLoading) return
    const last = messages[messages.length - 1]
    if (last?.role === 'assistant' && last.status !== 'pending') void maybeSummarise(messages)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messages, isLoading])
  /** A clear waiting out its Undo window (handleClearChat): the delete runs on flush, Undo puts the messages back. */
  const clearUndo = useRef<{ flush: () => void; undo: () => void } | null>(null)
  const [clearedAt, setClearedAt] = useState<number | null>(null)
  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') clearUndo.current?.flush() }
    document.addEventListener('visibilitychange', onHide)
    return () => { document.removeEventListener('visibilitychange', onHide); clearUndo.current?.flush() }
  }, [])
  /** Clear-chat's armed state — see handleClearChat for why this is not a window.confirm. */
  const [clearArmed, setClearArmed] = useState(false)
  const clearArmTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (clearArmTimer.current) clearTimeout(clearArmTimer.current) }, [])
  const [showScrollPill, setShowScrollPill] = useState(false)
  const [hasMoreMessages, setHasMoreMessages] = useState(false)
  const [isLoadingOlder, setIsLoadingOlder] = useState(false)
  const [historyLoaded, setHistoryLoaded] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const isNearBottomRef = useRef(true)
  const isFirstRenderRef = useRef(true)

  const checkIfNearBottom = useCallback(() => {
    const el = scrollRef.current
    if (!el) return true
    return el.scrollHeight - el.scrollTop - el.clientHeight < 120
  }, [])

  // WHERE THE CHAT LAST SCROLLED ITSELF TO (9 Nov 2026). The scroll event from its own jump to the bottom can arrive
  // after the next message has already made the thread longer, and was then read as her scrolling away: the coach's
  // evening message stopped 201px short, its shortcut button under the composer and "Jump to latest" showing, two
  // runs in three of verify:coach-hello. An event that lands where the chat put it is the chat's own; she has not
  // moved, so she is still following. Any scroll of hers moves the position and is judged as before.
  const selfScrollTopRef = useRef<number | null>(null)
  // HOW TALL THE THREAD WAS WHEN THE CHAT LAST FOLLOWED IT TO THE BOTTOM (the chat walk, 18 Nov 2026, C2). The first
  // answer of a first conversation could land under the message box: when the typing dots are swapped for the answer
  // the thread gets a little shorter and then much longer, and the BROWSER moves the scroll position itself (it clamps
  // it, then re-anchors it). Those scroll events are nobody's finger. Read against the thread as it now is, they look
  // like "he is 230px from the bottom", so the chat stopped following. While the chat is following, a scroll event is
  // judged against the bottom it last followed to: if he is still there, the thread grew under him and he has not left.
  const followedHeightRef = useRef<number | null>(null)
  const scrollToBottom = useCallback((smooth = false) => {
    requestAnimationFrame(() => {
      // A jump queued before a long reply landed must not undo the stop at his message (anchorLongReply): by the time
      // this frame runs the chat may no longer be following the bottom.
      if (scrollRef.current && isNearBottomRef.current) {
        scrollRef.current.scrollTo({
          top: scrollRef.current.scrollHeight,
          behavior: smooth ? 'smooth' : 'instant',
        })
        if (!smooth) selfScrollTopRef.current = scrollRef.current.scrollTop
        followedHeightRef.current = scrollRef.current.scrollHeight
      }
    })
  }, [])

  /** Stops the window at his message when the reply under it is taller than the window. True when it did. */
  const anchorLongReply = useCallback((): boolean => {
    const el = scrollRef.current
    const groups = el ? [...el.querySelectorAll<HTMLElement>('[data-testid="chat-group"]')] : []
    const last = groups[groups.length - 1], before = groups[groups.length - 2]
    if (!el || last?.dataset.role !== 'assistant' || before?.dataset.role !== 'user') return false
    const top = before.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 8
    if (el.scrollHeight - top <= el.clientHeight) return false
    el.scrollTo({ top, behavior: 'instant' })
    // NOT marked as the chat's own bottom-following scroll: handleScroll would read that as "still at the bottom" and
    // the next resize would follow the bottom again, past the start of the answer.
    selfScrollTopRef.current = null
    isNearBottomRef.current = false
    setShowScrollPill(true)
    return true
  }, [])

  // Fix #6: ResizeObserver-based scroll instead of setTimeout/useEffect[messages]
  useEffect(() => {
    const content = contentRef.current
    if (!content) return
    const observer = new ResizeObserver(() => {
      // NOT WHILE THE CHAT IS HIDDEN (the testers' report, 4 Dec 2026, S2 #12): the tab stays mounted behind the others,
      // so a resize fired with the chat 0px tall, anchorLongReply read "taller than the window", scrolled to -8 and
      // marked the chat as left by him. Opened, it never followed down: a long chat opened at its OLDEST message.
      if (!scrollRef.current || scrollRef.current.clientHeight === 0) return
      // A LONG REPLY STARTS AT HIS MESSAGE, NOT AT ITS END (17 Nov 2026). Replies now appear all at once ("All at
      // once"), so following the bottom jumped straight past his question and the start of the answer. When the reply
      // to his message is taller than the window, the window stops at his message, the answer below it, and "Jump to
      // latest" offers the rest.
      if (isNearBottomRef.current && anchorLongReply()) return
      if (isNearBottomRef.current) {
        scrollToBottom()
        setShowScrollPill(false)
      } else if (!isFirstRenderRef.current) {
        setShowScrollPill(true)
      }
    })
    observer.observe(content)
    // THE WINDOW AS WELL AS WHAT IS IN IT (whole-app QA walk, 7 Nov 2026): when the composer grows to three lines, or
    // a bar appears above it, the scroller gets shorter while the thread stays the same size, so nothing fired and the
    // newest message (and its shortcut button) slid under the composer.
    const scroller = scrollRef.current
    if (scroller) observer.observe(scroller)
    return () => observer.disconnect()
  }, [scrollToBottom, anchorLongReply])

  useEffect(() => {
    if (isFirstRenderRef.current && messages.length > 0 && historyLoaded) {
      isFirstRenderRef.current = false
      scrollToBottom()
      setShowScrollPill(false)
    }
  }, [messages.length, historyLoaded, scrollToBottom])

  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (el && selfScrollTopRef.current !== null && Math.abs(el.scrollTop - selfScrollTopRef.current) < 1) {
      isNearBottomRef.current = true
      setShowScrollPill(false)
      return
    }
    selfScrollTopRef.current = null
    const atLiveBottom = checkIfNearBottom()
    // Still where the chat last followed to, while it was following: the thread grew under him (see followedHeightRef).
    // The follow already queued for that growth takes him to the new bottom.
    const atFollowedBottom = !!el && isNearBottomRef.current && followedHeightRef.current !== null
      && followedHeightRef.current - el.scrollTop - el.clientHeight < 120
    isNearBottomRef.current = atLiveBottom || atFollowedBottom
    if (atLiveBottom) setShowScrollPill(false)
  }, [checkIfNearBottom])

  // THE DATA THE COACH READS FOR ITSELF, re-read whenever it changes.
  //
  // Split from the conversation load below on 5 Sep 2026. All four used to sit
  // on [profile.id], which in a tab that never unmounts means "once, ever":
  // log a set on Exercise, come back and ask what you lifted, and the answer
  // came from whatever was true when the app started.
  //
  // loadChatHistory is deliberately NOT here — re-running it would refetch and
  // re-render the conversation itself every time a set was logged.
  useEffect(() => {
    if (profile.id) {
      loadFavorites()
      loadWorkoutLogs()
      loadTodaySteps()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, dataVersion, ownWriteVersion, activeSession.logs.length])

  useEffect(() => {
    if (profile.id) {
      loadChatHistory()
      // The lazy sweep expireOldPendingActions was written for — its own doc
      // comment says "call on chat mount / load", and nothing ever did, so
      // proposals past their ten-minute window sat as `pending` in the
      // database indefinitely. claimPendingAction checks the deadline itself,
      // so this was never a correctness hole; it is hygiene, and it keeps the
      // stored status matching what the card now shows. Best-effort: a failed
      // sweep must not stop the chat loading.
      void expireOldPendingActions(profile.id).catch(() => {})
    }
  }, [profile.id])

  // Proactive material for the coach — the same aggregator the Dashboard
  // tab uses (weight trend, recent PRs, streak, "what's left" adherence
  // note), reused rather than re-derived so the numbers the coach mentions
  // always match what the user sees on Dashboard. Feeds both buildContext
  // (so the model can volunteer the one relevant unasked thing) and the
  // one-time initial-greeting upgrade below.
  const [proactiveData, setProactiveData] = useState<DashboardData | null>(null)
  // Home's read has answered, or failed: the coach's own turn waits for it once, never for ever.
  const [homeSettled, setHomeSettled] = useState(false)
  useEffect(() => {
    if (!profile.id) return
    let live = true
    supabase.from('chat_messages').select('action_data, created_at')
      .eq('profile_id', profile.id).eq('role', 'assistant').not('action_data', 'is', null)
      .order('created_at', { ascending: false }).limit(300)
      .then(({ data, error }) => {
        if (!live || error) return
        setTaughtLessons(taughtFromRows((data ?? []) as { action_data?: unknown; created_at?: string }[]))
      })
    return () => { live = false }
  }, [profile.id])
  /** null = not yet known; set by loadChatHistory once the chat_messages count for this profile is confirmed. */
  const [isFirstEverChat, setIsFirstEverChat] = useState<boolean | null>(null)
  /** The one message currently mid-typewriter-reveal — set only for a reply that JUST arrived from sendMessage, never for restored history/cache (see TypewriterMarkdown.tsx). */
  const [animatingMessageId, setAnimatingMessageId] = useState<string | null>(null)

  // How recent sessions FELT — the affect signal (see session-feel.ts for why
  // it exists and Ashley's 2 Sep 2026 ruling that the coach asks for it in
  // chat rather than a button on the summary dialog). Loaded the same way
  // proactiveData is, and for the same reason: it is a database read, so it
  // cannot happen inside buildContext's synchronous body.
  //
  // Re-runs when the session date or the logged-set count changes, so
  // finishing a workout makes the unreviewed-session line appear without a
  // remount, and answering the question makes it disappear.
  const [feelContext, setFeelContext] = useState<FeelContext | null>(null)
  useEffect(() => {
    if (!activeSession.ready || !profile.id) return
    let cancelled = false
    loadFeelContext(profile.id, activeSession.date)
      .then(c => { if (!cancelled) setFeelContext(c) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [activeSession.ready, activeSession.date, activeSession.logs.length, profile.id])

  // WHAT TODAY HOLDS, for the coach's context and the first-run introduction. The live week's days come from the
  // same resolution buildContext uses further down; the week strip's own day
  // states supply "was yesterday missed", so the chat can never disagree with
  // the strip about that.
  const openerWeek = getActiveMesocycleWeek(planCreatedAt ?? profile.created_at, getAppNow(profile.id), mesocycle.length > 0 ? mesocycle.length : 4)
  // ONE LIVE-WEEK DEFINITION (the lead's review, S8): the Exercise card's own (plan-week.ts liveWeekPlanOf).
  const liveWeekDays = liveWeekPlanOf(shownPlan, openerWeek, exercisePlan).days
  // A DATE'S OWN PLAN WEEK, as Home and the strip read it (27 Oct 2026). The coach's day cards looked a date up in
  // `exercisePlan`, which is the plan's FIRST week: after a change of training days from week 3, "I missed
  // Wednesday" found no session on a day the strip was calling missed, and a day the new week left free still
  // offered its old session.
  const planForDate = (date: string): WorkoutDay[] => planDaysForDate(date, activeSession.date, liveWeekDays, shownPlan, planCreatedAt ?? profile.created_at).days
  // HAS THE PLAN ARRIVED. Both sources empty means neither has loaded yet —
  // not that there is no plan, which cannot happen: App keeps a trainee
  // without one in onboarding, so anyone who reaches this screen has one.
  // The opener needs this because "no session today" and "we don't know yet"
  // were the same value until 7 Sep, and the second was being announced as a
  // rest day.
  const planKnown = liveWeekDays.length > 0
  // Safe to hand a fresh array each render: the hook refetches on profile and
  // date only and uses the plan synchronously for classification.
  // The refresh token is the SAME one the other readers use, so a move the
  // chat has just confirmed is in `trainingWeek.moves` by the next turn —
  // resolveMoveTarget reads those to keep two sessions off one day, and a
  // stale list would let it propose the day it just filled.
  const trainingWeek = useTrainingWeek(profile.id, activeSession.date, liveWeekDays, planCreatedAt ?? profile.created_at, dataVersion + ownWriteVersion, shownPlan)
  // THE DAYS AHEAD, TODAY TO TODAY+6 (device test 29 Nov 2026, B1): on a Sunday every weekday but today in the Monday
  // week is behind him, so "Thursday" read over it was LAST Thursday. Each date in its own plan week, the Exercise
  // strip's own read; the day resolver and the next-session walk take both windows.
  const aheadWeek = useTrainingWeek(profile.id, activeSession.date, liveWeekDays, planCreatedAt ?? profile.created_at, dataVersion + ownWriteVersion, shownPlan, activeSession.date)
  const dayCells = useMemo(() => [...trainingWeek.days, ...aheadWeek.days.filter(d => !trainingWeek.days.some(c => c.date === d.date))], [trainingWeek.days, aheadWeek.days])
  const movesAround = useMemo(() => [...trainingWeek.moves, ...aheadWeek.moves.filter(m => !trainingWeek.moves.some(x => x.fromDate === m.fromDate && x.toDate === m.toDate))], [trainingWeek.moves, aheadWeek.moves])
  // A WEEKLY WORKOUT'S "INSTEAD" DAYS FOLLOW THE PLAN (the lead's second review, N9): when the plan changes (a rebuild, a
  // change of training days), a future day it stood in for whose session has changed or gone gets its plan day back; his
  // workout stays on it as a workout of his own (designer-swaps.ts). Nothing happens for anyone without such a day.
  // Changes whenever the plan does (a swap, a removal, a rebuild): the coach's turn is asked again.
  const planRevisionRef = useRef(0)
  const planRevision = useMemo(() => ++planRevisionRef.current, [mesocycle, shownPlan, exercisePlan])
  const planShape = useMemo(() => JSON.stringify(mesocycle.map(w => (w.days ?? []).map(d => [d.day, d.focus]))), [mesocycle])
  // ONLY ONCE THE MOVES ARE READ (H7, 19 Dec 2026): a day a session was moved onto reads as its plain plan day until the
  // week's moves arrive, so a recheck run before then would clear a valid mark on a moved day.
  const movesRead = trainingWeek.readOk === true && aheadWeek.readOk === true
  useEffect(() => {
    if (!profile.id || mesocycle.length === 0 || !movesRead) return
    const id = profile.id
    void recheckDesignerSwaps(id, activeSession.date, d => {
      const r = sessionForDate({ date: d, plan: planForDate(d), moves: movesAround })
      return dayHasSession(r.day) ? r.day!.focus : null
    }, (d, a, w) => clearSwapIfNamed(id, d, a, w), getAppNow(id)).then(cleared => { if (cleared.length > 0) onLogsUpdated?.() })
    // planForDate and movesAround follow the plan; the plan's shape (and the moves being read) is what decides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planShape, profile.id, movesRead])

  // THE SAME READ HOME MAKES, WITH THE SAME INPUTS (1 Nov 2026). This passed no `moves`, so a moved session
  // read differently here from Home; and it re-read only when the day, the logs or a write changed, so a plan
  // that landed late, a rebuild or a change of days left the coach on its earlier read (status "unknown",
  // the wrong session). Home re-reads on the plan arrays and on its moves; so does this, by the same key.
  const chatMovesKey = trainingWeek.moves.map(m => `${m.fromDate}>${m.toDate}`).join('|')
  useEffect(() => {
    if (!activeSession.ready || !profile.id || !macros) return
    let cancelled = false
    loadDashboardData({
      profile, cardProfile: poolProfile, adaptationsKnown, macros, exercisePlan, mesocycle: shownPlan, planCreatedAt, moves: trainingWeek.moves,
      todayLogs: activeSession.logs, liveWeek: activeSession.liveWeek,
      dayName: activeSession.dayName, todayStr: activeSession.date,
      now: getAppNow(profile.id),
    }).then(d => { if (!cancelled) setProactiveData(d) }).catch(() => {}).finally(() => { if (!cancelled) setHomeSettled(true) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSession.ready, activeSession.date, activeSession.logs.length, profile.id, dataVersion, ownWriteVersion, exercisePlan, shownPlan, planCreatedAt, chatMovesKey])

  /**
   * WHAT WAS TRAINED TODAY, as the strip counts it (1 Nov 2026). `workoutLoggedToday` was
   * `workoutLogHistory.includes(today)`, and that history carries warm-up rows, so one ticked warm-up
   * told the coach "Workout Logged Today: Yes" on a day the strip calls missed. `trainedToday` is the
   * fact the reply check reads (today-claim.ts): working sets, a session the strip calls done, part-done
   * or swapped for an activity, or cardio logged today. One reader for the context and the check.
   */
  const trainedTodayFacts = (todayStr: string) => {
    const todayCell = trainingWeek.days.find(d => d.date === todayStr)
    const workoutLoggedToday = (todayCell?.workingLogs?.length ?? 0) > 0
    const trainedToday = workoutLoggedToday
      || (!!todayCell && (todayCell.state === 'done' || todayCell.state === 'partial' || todayCell.state === 'swapped'))
      || cardioLogHistory.split('\n').some(l => l.startsWith(`${todayStr}: `))
    return { workoutLoggedToday, trainedToday }
  }

  const yesterdayDate = (() => {
    const d = new Date(`${activeSession.date}T12:00:00`)
    d.setDate(d.getDate() - 1)
    return getLocalDateString(d)
  })()
  // ONLY OFF A WEEK READ THIS TIME (22 Dec 2026): a failed read, or an older kept copy, cannot say a session did not happen.
  const missedYesterday = !trainingWeek.readOk
    ? null
    : missedYesterdayFrom(trainingWeek.days, yesterdayDate, liveWeekDays)

  // COMING BACK AFTER A BREAK (layoff.ts) — the same measurement today's card makes, from
  // the last working session BEFORE today, so the opener, the coach's plan text and the
  // card all describe the same break. A failed read is no break: nothing is claimed.
  const [breakStatus, setBreakStatus] = useState<LayoffStatus>(NO_LAYOFF)
  // Whether that read landed (item 2): only the calibration ramp asks; a failed read stays "no break" everywhere else.
  const [breakKnown, setBreakKnown] = useState(false)
  useEffect(() => {
    setBreakKnown(false)
    if (!profile.id) return
    let cancelled = false
    getLastWorkingSessionDate(profile.id, activeSession.date)
      .then(last => { if (!cancelled) { setBreakStatus(layoffStatus(last, activeSession.date)); setBreakKnown(true) } })
      .catch(() => { if (!cancelled) setBreakStatus(NO_LAYOFF) })
    return () => { cancelled = true }
  }, [profile.id, activeSession.date, dataVersion])

  // Today's session, and how it is named, hoisted out of composeOpener so the
  // opener (the first bubble) and coach-nudge.ts (everything after it) describe
  // the same day in the same words. Two copies of this lookup is exactly how
  // the two mechanisms would start disagreeing about what today is.
  // TODAY, WITH MOVES TAKEN INTO ACCOUNT. Same source as the week strip's
  // arrow and the Exercise tab's banner (trainingWeek.moves), so the three
  // never disagree about which day holds this session.
  const todayResolved = sessionForDate({ date: activeSession.date, plan: liveWeekDays, moves: trainingWeek.moves })
  const todayMovedTo = todayResolved.movedTo
  const todayMovedFrom = todayResolved.movedFrom
  const todayPlan = todayMovedTo
    ? undefined
    : todayResolved.day && todayResolved.day.exercises.length > 0 ? todayResolved.day : undefined
  const movementsOf = (d: WorkoutDay) => sessionMovements(d.exercises)

  // -------------------------------------------------------------------------
  // THE ONE LOOKUP EVERY EXERCISE-GRAIN EDIT GOES THROUGH (H15, 9 Oct 2026).
  //
  // The context this component sends tells the coach the truth — "Friday
  // (TODAY): Monday's Chest & Triceps, MOVED HERE" — so the coach says
  // "Friday". Every builder below then looked "Friday" up in the plan's raw
  // weekday rows, found Friday's own empty one, and answered "Friday is a rest
  // day — there's nothing on it to swap." Two readers of one fact.
  //
  // They now ask the same seven cells the header was written from. What comes
  // back is the plan row to WRITE (`day`, keyed by `day.day`) and the weekday
  // to SAY (`sayDay`), and those are different words on a moved-in session.
  // A day swapped for another activity, rested on purpose, marked missed or
  // emptied by a move is edited all the same (28 Nov 2026), with a note on the card about the mark.
  // -------------------------------------------------------------------------
  /** The lifts on the day the chat names, and how to say it: the same resolution every edit uses (editDayFor). */
  const liftsOnDay = (dayArg: string): { names: string[]; sayDay: string } => {
    const todaysWeek = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    const on = todaysWeek ? editDayFor(dayArg, todaysWeek) : null
    return on && on.ok ? { names: on.day.exercises.map(e => e.name), sayDay: on.sayDay } : { names: [], sayDay: dayArg }
  }
  /** A day already lived is not replanned; what helps is logging it (the session-kind card's own words, shared). */
  const dayGoneRefusal = (sayDay: string) => `${sayDay} has been and gone, so its plan stays as it is. If you trained that day, tell me what you did and I'll log it.`
  type EditDay =
    | { ok: true; day: WorkoutDay; sayDay: string; ref: SessionRef; say: (text: string) => string; week: MesocycleWeek; weekNumber: number }
    | { ok: false; reason: string }
  const editDayFor = (dayArg: string, week: MesocycleWeek, opts: { followMove?: boolean; restRow?: boolean } = {}): EditDay => {
    const ref = sessionRefForDayArg(dayArgInHisWords(dayArg, saidThisTurn.current, activeSession.date), {
      todayDate: activeSession.date,
      cells: dayCells,
      weekNumber: activeSession.liveWeek,
      followMove: opts.followMove,
    })
    if ('refusal' in ref) return { ok: false, reason: ref.refusal }
    // A DAY GONE BY IS NOT REPLANNED (the lead's review S2): "last Thursday" resolves to its date, and a swap, removal,
    // addition, reorder, dose, shorten, rebuild or volume change written there would rewrite a day already lived.
    // Said plainly, with the thing that does help: logging what he did.
    if (ref.date < activeSession.date) return { ok: false, reason: dayGoneRefusal(ref.sayDay) }
    const target = editTarget(ref)
    if (!target.ok) return { ok: false, reason: target.refusal }
    // A REST DAY USUALLY HAS NO ROW AT ALL (a plan keeps rows for its training days and the odd rest day carrying
    // optional cardio). For an exercise edit that is a refusal; for PUTTING something on the day it is the commonest
    // case there is, and "I couldn't find Saturday on your plan" was the answer to "put a run on Saturday" (the chat
    // walk of 18 Nov 2026). The caller that fills a rest day asks for the empty row it would fill.
    // THE WEEK THE DAY IS IN, NEVER TODAY'S (device test B1): "Thursday" said on a Sunday is next week's Thursday, and
    // its row, its trial and its write are that week's. The caller's week is the fallback for a ref with no week.
    const inWeek = mesocycle.find(x => x.week_number === target.weekNumber) ?? week
    const day = inWeek.days.find(d => d.day === target.planDayName) ?? (opts.restRow ? emptyRestRow(target.planDayName) : undefined)
    if (!day) return { ok: false, reason: `I couldn't find ${target.sayDay} on your plan.` }
    return { ok: true, day, sayDay: target.sayDay, ref, say: (text: string) => sayDayIn(text, ref), week: inWeek, weekNumber: inWeek.week_number }
  }
  /** He named no day but today (or none at all): the day the chat resolves is today's date. */
  const namesToday = (dayArg: string): boolean => {
    const ref = sessionRefForDayArg(dayArgInHisWords(dayArg, saidThisTurn.current, activeSession.date), { todayDate: activeSession.date, cells: dayCells, weekNumber: activeSession.liveWeek })
    return !('refusal' in ref) && ref.date === activeSession.date
  }
  /** This weekday a week on, straight from the plan: the strip's cells stop at six days ahead, and a lift trained once a
   *  week, its sets just done, next comes up on the seventh. */
  const aWeekFromToday = (): Extract<EditDay, { ok: true }> | null => {
    const d = new Date(`${activeSession.date}T12:00:00`)
    d.setDate(d.getDate() + 7)
    const date = getLocalDateString(d)
    const at = planDaysForDate(date, activeSession.date, liveWeekDays, shownPlan, planCreatedAt ?? profile.created_at)
    const inWeek = mesocycle.find(w => w.week_number === at.week)
    // (Nothing comes round on a day drawn as rest from her due date.)
    const row = restsForDueDate(profile.id, date) ? undefined : inWeek?.days.find(x => x.day === d.toLocaleDateString('en-US', { weekday: 'long' }))
    // Training on after the plan's end, every week is read as its last one: the row found is today's own, so there is no next.
    if (!inWeek || !row || inWeek.week_number === activeSession.liveWeek) return null
    const ref = sessionRefForPlanDay({ date, planDayName: row.day, session: row, weekNumber: inWeek.week_number })
    return { ok: true, day: row, sayDay: row.day, ref, say: text => sayDayIn(text, ref), week: inWeek, weekNumber: inWeek.week_number }
  }
  /** The first day after today, within the coming week, whose session holds this lift: resolved as every edit is. */
  const nextDayHolding = (exerciseArg: string, week: MesocycleWeek): { on: Extract<EditDay, { ok: true }>; exIndex: number } | null => {
    const ahead: Extract<EditDay, { ok: true }>[] = []
    // While the plan runs, nothing past its end is ahead: such a date is still read as its last week, a day already lived.
    const start = planCreatedAt ?? profile.created_at
    const ends = start && mesocycle.length > 0 ? addDays(getLocalDateString(new Date(start)), mesocycle.length * 7) : null
    for (let i = 1; i <= 7; i++) {
      const d = new Date(`${activeSession.date}T12:00:00`)
      d.setDate(d.getDate() + i)
      if (ends && activeSession.date < ends && getLocalDateString(d) >= ends) break
      const weekday = d.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
      const on = i === 7 ? aWeekFromToday() : editDayFor(weekday, week)
      if (on?.ok) ahead.push(on)
    }
    const hit = firstDayWith(exerciseArg, ahead.map(on => on.day))
    return hit && { on: ahead[hit.dayIndex], exIndex: hit.exIndex }
  }
  /**
   * THE NEXT TIME THE LIFT COMES ROUND, for a swap and for a new weight alike (one rule, 24 Dec 2026: "Swap it for something
   * easier" under the note after a session changed the session just finished). He named no day but today, and today has no
   * such lift, or its sets are in, or the session is finished: the next day that holds it. Done today and not on the coming
   * week, it says so. Null: the change is today's (or the day he named).
   */
  const nextTimeForLift = (dayArg: string, item: string, week: MesocycleWeek, on: EditDay, target: ReturnType<typeof resolveExerciseOnSession> | null): { done: boolean; next: ReturnType<typeof nextDayHolding>; refusal: string | null } | null => {
    if (!namesToday(dayArg)) return null
    const held = on.ok && target?.ok ? on.day.exercises[target.exIndex] : null
    const done = !!held && (activeSession.status === 'finished' || activeSession.setsFor(held.id ?? getExerciseId(held.name), held.name).length >= (Number(held.sets) || 1))
    if (!done && !liftMissingToday(on.ok, target)) return null
    // Done today, the lift is known by its whole name.
    const next = nextDayHolding(done ? held!.name : item, week)
    return { done, next, refusal: done && !next ? `Today's ${held!.name} is already done, and it isn't on the next week of your plan. Which day did you mean?` : null }
  }
  /** Today's reference — what a logged set is checked against, and what the coach is told is on today. */
  const todayRef: SessionRef | null = (() => {
    const cell = dayCells.find(d => d.date === activeSession.date)
    return cell ? sessionRefFromCell(cell, activeSession.liveWeek) : null
  })()
  /** A receipt says the day the person sees, whatever row the executor wrote to. */
  const sayReceipt = <R extends { landed: string[]; failed: { op: string; error: string }[] }>(receipt: R, payload: { dayName?: string; sayDay?: string }): R => {
    if (!payload.dayName || !payload.sayDay || payload.dayName === payload.sayDay) return receipt
    const names = { planDayName: payload.dayName, sayDay: payload.sayDay }
    return { ...receipt, landed: receipt.landed.map(l => sayDayIn(l, names)), failed: receipt.failed.map(f => ({ ...f, error: sayDayIn(f.error, names) })) }
  }

  // The next scheduled session after today, up to six days out. Hoisted for the
  // same reason todayPlan was: the opener, the unprompted message and the
  // coach's own context must not each walk the week their own way and then
  // disagree about which session is next.
  // THROUGH THE RESOLVER, not the plan's weekday row. This walked
  // `liveWeekDays.find(x => x.day === name)` until 12 Sep 2026, so on the day
  // Ashley moved her Sunday session to Monday it skipped Monday — a rest row
  // in the plan — and told the coach the next session was Tuesday's, two
  // clauses after the header had said the session was owed on Monday. The walk
  // itself now lives in chat-plan-context.ts where a gate can call it.
  const nextSessionAfterToday = () =>
    nextSessionAfter({ date: activeSession.date, plan: liveWeekDays, moves: movesAround, mesocycle: shownPlan, planCreatedAt: planCreatedAt ?? profile.created_at })

  // ---------------------------------------------------------------------------
  // THE COACH SPEAKING FIRST (his brief of 22 Dec 2026, "Coach messages that actually coach";
  // docs/plans/coach-messages-that-coach.md). ONE DECISION for the chat and the phone (coach-decide.ts): a real fact
  // behind every message, at the right time, at most one waiting, or silence. The app's side of it is coach-app.ts:
  // this screen is always mounted, so it is where the facts are worked out, sent ahead and said. Everything here runs
  // after the chat is on screen, and nothing waits for it.
  // ---------------------------------------------------------------------------
  // THE ONE ZONE SCALE (B5): "easy ran hard" reads the same zones as the summary and the cardio card.
  const zoneRead = useZoneBasisRead(profile.id, activeSession.date, !zonesBarred(profile.health_conditions), profile)
  const zoneScale = zoneRead.basis
  const zonesReading = zoneRead.state === 'reading'
  // Heart rate is never judged for someone with a health condition or pregnancy ticked (no maximum is passed).
  const effortGap = easyRanHard({
    logs: heartRecentCardio,
    plannedOn: date => { const a = trainingWeek.days.find(d => d.date === date)?.session?.plannedActivity; return a ? { activity: a.activity, targetRpe: a.targetRpe ?? null } : null },
    zoneScale,
    today: activeSession.date,
  })

  // THE WATCH'S ONCE-A-DAY MENTION (his ruling 28 Nov 2026, "Mention it once, in its daily message"): the workouts
  // Home offers under "From your watch", read once a day. It rides on the next message that goes, never one of its own.
  const watchOffersRef = useRef<Awaited<ReturnType<typeof readWatchOffers>>>([])
  const [watchMentionStore, setWatchMentionStore] = useState(() => readWatchMentioned(profile.id ?? ''))
  // The message waits for this read (as it waits for the heart read), so the mention is not lost to a race.
  const [watchRead, setWatchRead] = useState(false)
  useEffect(() => {
    if (!profile.id) return
    let live = true
    // A NEW DAY READS AGAIN (the review): yesterday's read never stands in for today's.
    setWatchRead(false)
    readWatchOffers(profile.id, activeSession.date)
      .then(o => { if (live) watchOffersRef.current = o })
      .catch(() => {})
      .finally(() => { if (live) setWatchRead(true) })
    return () => { live = false }
  }, [profile.id, activeSession.date])

  // THE CLOCK MOVES ON WHILE THE APP SITS OPEN: what may be said is asked again every ten minutes and on return.
  const [clockTick, setClockTick] = useState(0)
  /** Back in front, or a setting changed: something may have been written elsewhere, so the log is read again. Time passing is not that. */
  const [cameBack, setCameBack] = useState(0)
  useEffect(() => {
    const bump = () => { if (document.visibilityState === 'visible') setCameBack(t => t + 1) }
    const timer = setInterval(() => { if (document.visibilityState === 'visible') setClockTick(t => t + 1) }, 10 * 60 * 1000)
    document.addEventListener('visibilitychange', bump)
    // Profile, Reminders changed what may be said (coach-reach-out.ts).
    window.addEventListener('fitness-coach-settings', bump)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', bump); window.removeEventListener('fitness-coach-settings', bump) }
  }, [])
  // A TAPPED NOTIFICATION IS AN ANSWER (22 Dec 2026): from the service worker, the phone app or a cold start's address.
  useEffect(() => {
    if (!profile.id) return
    const profileId = profile.id
    const mark = () => {
      const id = takeTapped()
      if (id) void markMomentAnswered(profileId, 'tapped', id, getAppNow(profileId).getTime())
    }
    window.addEventListener(TAP_EVENT, mark)
    takeTapFromAddress()
    mark()
    return () => window.removeEventListener(TAP_EVENT, mark)
  }, [profile.id])

  // The indicator on the chat tab: a coach message they have not seen, and nothing else (chat-unread.ts). A finished
  // session or a missed day lights it only when there is a message about it.
  const activeAttention = attentionReasons({ messages })
  const [seenAttention, setSeenAttention] = useState<string | null>(() => (profile.id ? loadSeenAttention(profile.id) : null))
  useEffect(() => {
    // NOT BEFORE THE HISTORY IS IN (13 Nov 2026, Ashley: "I'm not getting proactive messages"). On a phone with
    // nothing stored, the seed ("what is on screen now has been read") ran on the EMPTY transcript before the history
    // arrived, so yesterday's reply then read as unread. Seeding on the loaded transcript is what the seed always meant.
    if (!historyLoaded) return
    setSeenAttention(prev => nextSeenAttention(prev, activeAttention, chatVisible))
  }, [activeAttention, chatVisible, historyLoaded])
  useEffect(() => {
    if (profile.id && seenAttention !== null) saveSeenAttention(profile.id, seenAttention)
  }, [profile.id, seenAttention])
  // Null means the seed in nextSeenAttention has not run yet (first render).
  // Nothing is unseen until there is something to compare against, which is
  // also what keeps the indicator from flashing on for one frame at mount.
  const hasAttention = seenAttention !== null && hasUnseenAttention(activeAttention, seenAttention)
  useEffect(() => {
    onAttentionChange?.(hasAttention)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAttention])

  // THE COACH DOES NOT SPEAK WHILE THE CHAT IS BEING RE-READ (his phone, 26 Nov 2026): refreshFromServer holds the count.
  const refreshingRef = useRef(0)
  const [refreshedTick, setRefreshedTick] = useState(0)

  /** The coach's own words for a fact, or null with why: the fact's sentence goes then (coach-says.ts). */
  const askCoachMoment: SpeakInput['write'] = async (finding, on) => {
    const fixed = (why: string) => ({ text: null as unknown as string, by: 'fixed' as const, why })
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    // THE WAIT IS A HARD LIMIT, not a hope that the network obeys a cancel.
    const late = new Promise<ReturnType<typeof fixed>>(done => { timer = setTimeout(() => { controller.abort(); done(fixed('timeout')) }, OPENER_COACH_WAIT_MS) })
    const ask = (async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-gemini`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'moment', moment: { finding, ...on, name: profile.display_name || null }, context: { profile_id: profile.id || '' } }),
          signal: controller.signal,
        })
        // A server from before this asks for a message and refuses (400): the fact's own sentence.
        if (!res.ok) return fixed(`http_${res.status}`)
        const data = await res.json().catch(() => null) as { text?: unknown; by?: unknown; why?: unknown } | null
        if (data?.by === 'coach' && typeof data.text === 'string' && data.text.trim()) return { text: data.text.trim(), by: 'coach' as const }
        return fixed(typeof data?.why === 'string' && data.why ? data.why : 'not given')
      } catch {
        return fixed(controller.signal.aborted ? 'timeout' : 'error')
      }
    })()
    const words = await Promise.race([ask, late])
    clearTimeout(timer)
    return words
  }

  // ONE TURN AT A TIME, and whatever changed meanwhile gets one more. One that has hung for a minute (a request the network
  // never answers) no longer holds the rest back; if it comes round after all, its reservation keeps it from being a second.
  const coachRunningRef = useRef<{ since: number } | null>(null)
  const coachPendingRef = useRef(false)
  const [coachAgain, setCoachAgain] = useState(0)
  /** When they usually train, in words, for the coach's own context. */
  const usualSaidRef = useRef<string | null>(null)
  /** The last message it sent first and why nothing has gone since, for "why have you gone quiet?". */
  const ownMessagesRef = useRef<string | null>(null)
  // What was known about one person never speaks for the next.
  useEffect(() => { usualSaidRef.current = null; ownMessagesRef.current = null; setSleepFlag(null); setRestingFlag(null) }, [profile.id])
  const coachTurnRef = useRef<() => Promise<void>>(async () => {})
  coachTurnRef.current = async () => {
    if (!profile.id) return
    if (coachRunningRef.current && Date.now() - coachRunningRef.current.since < COACH_TURN_LIMIT_MS) { coachPendingRef.current = true; return }
    const run = coachRunningRef.current = { since: Date.now() }
    const profileId = profile.id
    try {
      const [{ coachTurn }, { watchCaughtUp, watchHeardRevision }] = await Promise.all([import('@/lib/coach-app'), import('@/lib/watch-caught-up')])
      const now = getAppNow(profileId)
      const record = getActiveSessionRecord(profileId, activeSession.date)
      const redFlag = readRedFlag(profileId)
      const flagMode = redFlag ? unpromptedAfterRedFlag(redFlag, now.getTime()) : 'normal'
      const paused = !!profile.plan_paused_since
      // THE WATCH IS HEARD OUT FIRST: "yesterday isn't logged" while yesterday's sets are still on their way in is untrue, and
      // so are the facts sent ahead for the server. Not yet: the next tick asks again. A quiet turn (paused, a red flag) works
      // nothing out and must still reach the server with its quiet, so it never waits.
      if (!(await watchCaughtUp(profileId)) && !(paused || flagMode === 'quiet')) return
      const planned = proactiveData?.weekSessions ?? null
      // NEVER WHILE: the first-run introduction is showing, a reply is on its way, or the chat is being re-read.
      const speak: SpeakInput | null = isFirstEverChat !== false || isLoading || refreshingRef.current > 0 ? null : {
        openOffer: waitingOnAnswer(messages, activeSession.date, now.getTime(), getLocalDateString),
        introDone: true,
        // The birthday wish (his 9 Nov request), from the date of birth he picked; none for an age typed instead.
        birthdayToday: isBirthday(profile.date_of_birth, activeSession.date),
        redFlagCheckIn: redFlag && flagMode === 'checkin' ? {
          id: 'red_flag_checkin', kind: 'red_flag_checkin', subject: 'red-flag', state: String(redFlag.at), asks: true,
          data: { text: RED_FLAG_WORDS.checkin(greetName()) }, chips: RED_FLAG_WORDS.checkinChips,
        } as Finding : null,
        write: askCoachMoment,
        decorate: text => {
          if (!mayMentionToday(readWatchMentioned(profileId), activeSession.date)) return { text, commit: () => {} }
          const w = withWatchMention(text, watchOffersRef.current, readWatchMentioned(profileId).ids, activeSession.date)
          return { text: w.text, commit: () => { if (w.mention) { rememberWatchMention(profileId, w.mention.ids, w.mention.line, activeSession.date); setWatchMentionStore(readWatchMentioned(profileId)) } } }
        },
      }
      const result = await coachTurn({
        profileId, profile: poolProfile, mesocycle: shownPlan, exercisePlan, planCreatedAt: planCreatedAt ?? profile.created_at!, now,
        zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        today: { finished: activeSession.status === 'finished', finishedAtIso: record?.finishedAtIso ?? null, logs: activeSession.logs, prBaseline: record?.prSnapshotAtStart ?? null },
        adaptationsKnown,
        week: planned, recentBests: proactiveData?.recentPRs ?? [],
        proteinTargetG: proactiveData?.hasNutritionTargets ? proactiveData.proteinTarget : null,
        sleep: sleepFlag, resting: restingFlag, effortGap,
        foodQuiet: fatLossQuietNow(profileId, now.getTime()),
        quiet: paused || flagMode === 'quiet',
        quietUntil: redFlag && now.getTime() < redFlag.until ? new Date(redFlag.until).toISOString() : null,
        speak, readKey: `${coachReadKey}|${watchHeardRevision()}|${waitsForGp(profile) ? 'gp' : ''}`,
      })
      // ANOTHER PERSON BY NOW (a new plan, or another account, while this was being worked out): nothing of theirs is shown.
      if (recentLogsProfileRef.current !== profileId) return
      if (result.usualSaid) usualSaidRef.current = result.usualSaid
      if (result.ownMessages) ownMessagesRef.current = result.ownMessages
      const sent = result.sent
      if (!sent) return
      if (sent.moment === 'red_flag_checkin' && redFlag) writeRedFlag(profileId, { ...redFlag, checkedIn: true })
      setMessages(prev => (prev.some(m => m.id === sent.id) ? prev : [...prev, {
        id: sent.id, role: 'assistant' as const, content: sent.content, status: 'complete' as const, created_at: sent.createdAt,
        reminder: { moment: sent.moment, shortcut: sent.shortcut }, quickReplies: sent.chips.length > 0 ? sent.chips : undefined,
      }]))
      setQuickRepliesDismissed(false)
    } catch (err) {
      // The screen for it could not be fetched, say: nothing is said.
      console.warn('[coach] no turn', err)
    } finally {
      if (coachRunningRef.current === run) coachRunningRef.current = null
      if (!coachRunningRef.current && coachPendingRef.current) { coachPendingRef.current = false; setCoachAgain(n => n + 1) }
    }
  }
  // WHEN: on opening, when a session starts, finishes or has its last set logged, when the plan changes or a day is
  // moved or swapped, when anything is written, every ten minutes and on return. Not on every set of a running session.
  // `coachReadKey`: the part of it that means something may have been written, so the log is read again. The clock, the plan
  // redrawn and a reply on its way are not that: the turn then asks only what was said (coach-app.ts, one read a visit).
  const coachReadKey = [
    activeSession.date, activeSession.status, activeSession.status === 'running' ? '' : activeSession.logs.length,
    todayPlan ? todayPlan.exercises.every(e => activeSession.setsFor(e.id ?? getExerciseId(e.name), e.name).length >= e.sets) : '',
    chatMovesKey, trainingWeek.days.map(d => d.state).join(','), dataVersion, ownWriteVersion, cameBack,
  ].join('|')
  const coachKey = [coachReadKey, planRevision, mesocycle.length, clockTick, refreshedTick, coachAgain, isLoading].join('|')
  // HOME'S NUMBERS ARE WAITED FOR, NEVER REQUIRED (23 Dec 2026, the hostile read): with no body weight there are no targets,
  // so Home's read never runs, and one that failed never came back; either way the coach said nothing on this phone and
  // sent nothing ahead for the other. Without them the week, a best and protein are left out, and the rest goes on.
  const coachReady = !!profile.id && historyLoaded && isFirstEverChat !== null && (homeSettled || !macros)
    && !trainingWeek.loading && planKnown && heartLoaded && !zonesReading && watchRead && activeSession.ready && mesocycle.length > 0
  useEffect(() => {
    if (!coachReady) return
    const t = setTimeout(() => { void coachTurnRef.current() }, COACH_TURN_DELAY_MS)
    return () => clearTimeout(t)
  }, [coachReady, coachKey])

  /** "Got it" and the training-time answers are taken by the app: no coach turn. */
  const answerInApp = async (msg: ChatMessage, chip: string) => {
    setMessages(prev => prev.map(m => (m.id === msg.id ? { ...m, quickReplies: undefined } : m)))
    const profileId = profile.id
    if (!profileId || !msg.id) return
    const at = getAppNow(profileId).getTime()
    const told = TRAINING_TIME_CHIPS.find(c => c.chip === chip)
    if (msg.reminder?.moment === 'ask_time' && told) {
      const { mergeSwitches } = await import('@/lib/coach-app')
      if (!(await mergeSwitches(profileId, { training_time: { answer: told.answer, at: new Date(at).toISOString() } }))) {
        // Not saved: the answers come back to be tapped again, and it says so.
        setMessages(prev => [...prev.map(m => (m.id === msg.id ? { ...m, quickReplies: msg.quickReplies } : m)), { role: 'assistant' as const, content: didNotSave('That'), status: 'complete' as const, created_at: new Date(at).toISOString() }])
        return
      }
      setOwnWriteVersion(v => v + 1)
    }
    void markMomentAnswered(profileId, 'tapped', msg.id, at)
    // The buttons do not come back after a reload.
    const { data } = await supabase.from('chat_messages').select('action_data').eq('id', msg.id).maybeSingle()
    const held = (data as { action_data?: Record<string, unknown> | null } | null)?.action_data
    if (held) await supabase.from('chat_messages').update({ action_data: { ...held, chips: [] } }).eq('id', msg.id).eq('profile_id', profileId)
  }

  // One-shot finalization of the synchronous fallback greeting once we know
  // (a) whether this is a genuinely first-ever conversation (no prior
  // chat_messages rows — see isFirstEverChat, set by loadChatHistory) and,
  // opportunistically, (b) any recent-PR data. Only fires when the
  // conversation is still exactly the untouched opener (a fresh chat,
  // nothing sent yet) so this never clobbers restored history or a reply
  // already in flight. historyLoaded typically resolves faster than
  // proactiveData (a single chat_messages fetch vs. loadDashboardData's
  // several), so finalizing the instant historyLoaded flips true would
  // usually miss the PR line entirely — wait a short beat for proactiveData
  // too, but don't hang forever if it's slow or fails (a missed bonus line
  // is fine; a stuck opener is not).
  const openerFinalizedRef = useRef(false)
  const openerDeadlineRef = useRef<number | null>(null)
  useEffect(() => {
    // ONLY THE FIRST-RUN INTRODUCTION replaces the seeded greeting: an empty chat that is not a first one keeps it.
    if (openerFinalizedRef.current || !historyLoaded || !isFirstEverChat || messages.length !== 1) return
    if (messages[0].role !== 'assistant' || messages[0].content !== seededGreetingRef.current) return

    const finalize = () => {
      if (openerFinalizedRef.current) return
      openerFinalizedRef.current = true

      // Chat round 2, item 1 — a brand-new user meets someone, rather than
      // opening a tool. Several short messages instead of one block: who this
      // is, what it'll do for them (in plain language, NOT a feature list),
      // then one real opening question. Returning users (isFirstEverChat
      // false) skip the introduction entirely and get the specific-today
      // line on its own, exactly as before.
      //
      // ROUND 3 — Ashley: "clearly explain in the first few messages what it
      // does, how it can help and how the user can use it." The words and the
      // chips both live in first-run-intro.ts, with the reasoning for each;
      // this only turns them into ChatMsg rows. CHIPS SHOW RATHER THAN TELL,
      // which is what keeps the how-to-use-it half out of the prose.
      {
        const shape = planShapeFromMesocycle(shownPlan)
        const startDay = getLocalDateString(new Date(planCreatedAt ?? profile.created_at ?? getAppNow(profile.id)))
        const sinceStart = Math.max(0, daysBetween(startDay, activeSession.date))
        setMessages(buildFirstRunIntro(greetName(), firstRunSessionBrief(), shape ? { ...shape, daysSinceStart: sinceStart } : null).map(m => ({
          role: 'assistant' as const,
          status: 'complete' as const,
          ...m,
        })))
        return
      }

    }

    // Wait for what the opener reads — the dashboard aggregate, the feel
    // context, the week strip's states and THE PLAN — but never hang on them:
    // a missed detail is fine, a stuck opener is not.
    //
    // The plan was not on this list until 7 Sep, which is what made "it's a
    // rest day on your plan" the ordinary mobile-morning opener rather than a
    // rare one. It is the only input here whose absence changes what the
    // coach ASSERTS rather than how much detail it carries.
    //
    // The deadline is a fixed instant, not a fresh 2.5s per render. Each of
    // these five inputs arrives separately, and a timer restarted on every one
    // of them is a bound that slides — five staggered arrivals could hold the
    // opener for far longer than the number written here.
    if (openerDeadlineRef.current == null) openerDeadlineRef.current = Date.now() + OPENER_MAX_WAIT_MS
    if (proactiveData && feelContext && !trainingWeek.loading && planKnown) { finalize(); return }
    const t = setTimeout(finalize, Math.max(0, openerDeadlineRef.current - Date.now()))
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [historyLoaded, isFirstEverChat, proactiveData, feelContext, trainingWeek.loading, planKnown, messages])

  // Synchronous write-through mirror (see chat-cache.ts) — fires on every
  // messages change, so the cache is never behind what's rendered on screen
  // even if the corresponding Supabase write never completes.
  useEffect(() => {
    if (profile.id) saveChatCache(profile.id, messages)
  }, [profile.id, messages])

  // Fix #3: Last 20 messages, no date filter, includes id + status + created_at
  const loadChatHistory = async () => {
    if (!profile.id) return
    try {
      const { data, count } = await supabase
        .from('chat_messages')
        .select('id, role, content, action_data, status, created_at', { count: 'exact' })
        .eq('profile_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE)

      if (data && data.length > 0) {
        const loaded: ChatMessage[] = data.reverse().map(rowToMessage)
        // Never regress below what the localStorage-cache-restored state
        // already shows — the DB fetch can legitimately be behind if the
        // most recent write(s) hadn't landed yet (see chat-cache.ts). A
        // shorter DB result means it's missing something the user already
        // saw, not that the conversation actually shrank.
        // HOW EACH REQUEST ENDED SURVIVES THE RE-READ. The server rows carry
        // text only, so swapping them in used to forget that Thursday's card
        // was declined or timed out — and the coach was then shown its
        // "Want me to …?" as an open question. Carried across by message id
        // from what this phone already knew (the cache restored just above).
        setMessages(prev => {
          // A SHORTER SERVER PAGE STILL CARRIES WHAT IS NEW: a reminder or a reply
          // the server wrote while she was away is added, never dropped with the page.
          if (loaded.length < prev.length) return addServerMessages(prev, loaded)
          const known = new Map(prev.filter(m => m.id).map(m => [m.id, turnOutcomeOf(m)] as const))
          return loaded.map(m => {
            const outcome = m.id ? known.get(m.id) : null
            // 'open' is not carried: a card that was open when it was dropped
            // can no longer be answered, and nothing here knows how it ended.
            return outcome && outcome !== 'open' ? { ...m, outcome } : m
          })
        })
        setHasMoreMessages((count ?? 0) > PAGE_SIZE)
      }
      // An empty chat is a FIRST chat only for somebody who has not trained yet (isFirstChat): a chat
      // cleared in week 2 has no rows either, and was welcomed aboard. Asked only when the chat is empty.
      let trainingRows: number | null = 0
      if ((count ?? 0) === 0) {
        const head = { count: 'exact' as const, head: true }
        // A logged set always hangs off a session row, so sessions cover lifting; a walk or a run is a
        // cardio row of its own (the starting-out plan logs walks there).
        const [sessions, cardio] = await Promise.all([
          supabase.from('workout_sessions').select('id', head).eq('profile_id', profile.id),
          supabase.from('cardio_logs').select('id', head).eq('user_id', profile.id),
        ])
        trainingRows = sessions.error || cardio.error ? null : (sessions.count ?? 0) + (cardio.count ?? 0)
      }
      setIsFirstEverChat(isFirstChat(count ?? 0, trainingRows))
      setHistoryLoaded(true)
    } catch (err) {
      console.error('Failed to load chat history:', err)
      // A FAILED READ IS NOT A FIRST CHAT, and left unknown it silenced the coach for the whole visit: every
      // unprompted message waits on knowing. Read as returning; the opener and the hello still speak.
      setIsFirstEverChat(prev => prev ?? false)
      setHistoryLoaded(true)
    }
  }

  /**
   * READ THE CHAT AGAIN when she comes back to the app (6 Nov 2026): the coach's
   * server may have written a reminder or finished a reply while she was away,
   * and the chat stays mounted for the app's whole life. Only ever ADDS (see
   * chat-history-merge.ts), so an open card on screen is never lost to a re-read.
   */
  const lastRefreshRef = useRef(0)
  // THE COACH DOES NOT SPEAK WHILE THE CHAT IS BEING RE-READ (his phone, 26 Nov 2026: the 8:00 reminder "Ready for it?"
  // and, five minutes later when he opened the app, "Feeling good for it?" about the same session). Coming back to
  // the app both re-reads the chat and re-asks "is there something to say?"; the second ran first, on the chat as it
  // stood before the phone's reminder had been read in, so it did not know the session had been spoken for. The
  // count is held in a ref (read by the decision) and its end is a state change (so the decision runs again).
  const refreshFromServer = async (force = false) => {
    if (!profile.id || !historyLoaded) return
    const now = Date.now()
    if (!force && now - lastRefreshRef.current < 2000) return
    lastRefreshRef.current = now
    refreshingRef.current++
    try {
      const { data } = await supabase
        .from('chat_messages')
        .select('id, role, content, action_data, status, created_at')
        .eq('profile_id', profile.id)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE)
      if (!data || data.length === 0) return
      const loaded = data.reverse().map(rowToMessage)
      // FOLLOW A MESSAGE THAT ARRIVES WHILE HE IS AT THE BOTTOM, buttons and all (25 Nov 2026, found by
      // verify:coach-texts-you): a coach message written by the server and drawn while the chat was open stopped 53px
      // short (101px with its one-tap answers), its shortcut and its easy out under the message box. Its buttons draw
      // a beat after the bubble, so the follow is repeated as they land; only when he was at the bottom before.
      const wasAtBottom = isNearBottomRef.current || checkIfNearBottom()
      setMessages(prev => addServerMessages(prev, loaded))
      if (wasAtBottom) {
        for (const ms of [60, 350, 900]) {
          setTimeout(() => {
            const el = scrollRef.current
            if (!el || !isNearBottomRef.current && !checkIfNearBottom()) return
            isNearBottomRef.current = true
            el.scrollTo({ top: el.scrollHeight, behavior: 'instant' })
            selfScrollTopRef.current = el.scrollTop
            followedHeightRef.current = el.scrollHeight
            setShowScrollPill(false)
          }, ms)
        }
      }
    } catch (err) {
      console.error('Re-reading the chat failed:', err)
    } finally {
      // Read or failed, the decision may run again: a failed re-read must not silence the coach for the visit.
      refreshingRef.current = Math.max(0, refreshingRef.current - 1)
      setRefreshedTick(t => t + 1)
    }
  }
  const refreshRef = useRef(refreshFromServer)
  refreshRef.current = refreshFromServer
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshRef.current() }
    const onFocus = () => { void refreshRef.current() }
    const onHash = () => { if (window.location.hash === '#/tab/chat') void refreshRef.current() }
    // The service worker says a coach message just arrived (public/sw.js).
    const onWorker = (e: MessageEvent) => {
      if (!e.data || e.data.type !== 'coach-message') return
      if (e.data.tapped) noteTapped(e.data.messageId)
      void refreshRef.current(true)
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onFocus)
    window.addEventListener('hashchange', onHash)
    navigator.serviceWorker?.addEventListener?.('message', onWorker)
    // The phone app's own notifications say the same (native-push.ts, COACH_MESSAGE_EVENT).
    const onNative = () => { void refreshRef.current(true) }
    window.addEventListener('coach-message', onNative)
    return () => {
      window.removeEventListener('coach-message', onNative)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('hashchange', onHash)
      navigator.serviceWorker?.removeEventListener?.('message', onWorker)
    }
  }, [])

  const loadOlderMessages = async () => {
    if (!profile.id || isLoadingOlder) return
    setIsLoadingOlder(true)
    try {
      const oldestMsg = messages[0]
      const cursor = oldestMsg?.created_at
      if (!cursor) { setHasMoreMessages(false); setIsLoadingOlder(false); return }

      const { data } = await supabase
        .from('chat_messages')
        .select('id, role, content, action_data, status, created_at')
        .eq('profile_id', profile.id)
        .lt('created_at', cursor)
        .order('created_at', { ascending: false })
        .limit(PAGE_SIZE)

      if (data && data.length > 0) {
        const older: ChatMessage[] = data.reverse().map(rowToMessage)
        const scrollEl = scrollRef.current
        const prevHeight = scrollEl?.scrollHeight || 0
        setMessages(prev => [...older, ...prev])
        requestAnimationFrame(() => {
          if (scrollEl) {
            scrollEl.scrollTop = scrollEl.scrollHeight - prevHeight
          }
        })
        setHasMoreMessages(data.length === PAGE_SIZE)
      } else {
        setHasMoreMessages(false)
      }
    } catch (err) {
      console.error('Failed to load older messages:', err)
    } finally {
      setIsLoadingOlder(false)
    }
  }

  const loadWorkoutLogs = async () => {
    if (!profile.id) return
    // CARDIO THROUGH THE ONE READER, AND ON ITS OWN (H7, 9 Oct 2026). It was
    // one half of a Promise.all over two server-only reads: a log that had not
    // synced was not in it, and if the lifting read failed the coach was told
    // about no cardio at all. This takes the phone's view — including what is
    // still waiting here — and cannot be sunk by the read beside it. Re-run by
    // the cardio store's own broadcast (ownWriteVersion, above), so a walk
    // logged on the Exercise tab is in the next message's context.
    void cardioHistoryForCoach(profile.id, getLocalDateString(getAppNow(profile.id)), 14).then(setCardioLogHistory)
    void import('@/lib/health-heart').then(async m => {
      const picture = await m.readHeartPicture(profile.id!, getLocalDateString(getAppNow(profile.id)))
      setHeartContext(m.heartContextForCoach(picture))
      setHeartRecentCardio(picture.recentCardio)
      // TWO SHORT NIGHTS make the same offer (sleep-nights.ts). Read on the phone only, and only with its switch on.
      // A raised resting heart rate comes first where both are true: one offer of a lighter day, never two.
      let nights: SleepFlag | null = null
      if (isPhoneApp()) {
        try {
          const { readSleepPicture } = await import('@/lib/health-sleep')
          const { sleepContextForCoach } = await import('@/lib/sleep-nights')
          const now = getAppNow(profile.id)
          const sleep = await readSleepPicture(getLocalDateString(now), now)
          setSleepContext(sleep ? sleepContextForCoach(sleep) : '')
          nights = sleep?.flag ?? null
        } catch { /* the coach is told nothing about sleep */ }
      }
      setRestingFlag(picture.recovery ?? null)
      setSleepFlag(nights)
    }).catch(() => { /* the coach is told nothing about heart rate */ }).finally(() => setHeartLoaded(true))
    const pid = profile.id
    const seq = ++recentLogsSeqRef.current
    const current = () => seq === recentLogsSeqRef.current && recentLogsProfileRef.current === pid
    try {
      const recent = await getRecentLogsWithWarmups(pid, 14, activeSession.date)
      if (!current()) return
      recentLogsRef.current = recent
      recentLogsStateRef.current = 'read'
      setWorkoutLogHistory(formatLogsForAI(recent))
    } catch (err) {
      if (current()) recentLogsStateRef.current = 'failed'
      console.error('Failed to load workout logs:', err)
    }
  }

  /**
   * Today's step count, for the coach's context only.
   *
   * Read here as well as on the Exercise tab, which is fine and is what Home
   * already does: both go through getStepsForDate, so there is one source and
   * no second rule. What must NOT happen is a second WRITER — StepsRow and
   * the confirmed chat card both go through steps-store, and the gate pins it.
   *
   * Re-run after a chat log so the number the coach quotes next turn is the
   * one it just wrote, rather than the one it read on mount.
   */
  const loadTodaySteps = async () => {
    if (!profile.id) return
    try {
      const row = await getStepsForDate(profile.id, activeSession.date)
      setTodaySteps(row?.steps ?? null)
    } catch (err) {
      // A failed READ is not a failed write and must not shout. The coach
      // simply says nothing is logged yet, which is what it would say anyway.
      console.error('Failed to load today\'s steps for the coach:', err)
    }
  }

  const loadFavorites = async () => {
    if (!profile.id) return
    const { data } = await supabase
      .from('favorite_meals')
      .select('name, meal_slot, times_used')
      .eq('profile_id', profile.id)
      .order('times_used', { ascending: false })
      .limit(5)
    if (data) setFavorites(data)
  }

  // Fix #4: System prompt context assembled once per call, separate from conversation window
  // eatenByDay: read fresh by callGemini for this turn (H26); null = the log could not be read.
  // weekReview: this week and last, Monday to Sunday, as the strip counts them (run 7, M50); null = unread.
  const buildContext = (eatenByDay: string | null = null, weekReview: string | null = null, patterns: string[] = [], awareness: Record<string, string | null> = {}, liveLoads: LiveLoadFacts | null = null, cardRows: Exercise[] | null = null) => {
    const activeWeek = getActiveMesocycleWeek(planCreatedAt ?? profile.created_at, getAppNow(profile.id), mesocycle.length > 0 ? mesocycle.length : 4)
    // Split out from `.days` (not just `?.days || exercisePlan` inline) so
    // the week's own coach_note is still reachable below — that's where a
    // block-boundary hold (Step 4's load-hold, Step 5's volume-hold) and a
    // deload's own explanation already live, and until now neither ever
    // reached the chat: it could show the note in the plan/dashboard but
    // had no idea what to say if asked "why is my squat the same weight?"
    const activeMesoWeek = shownPlan.length > 0 ? shownPlan.find(w => w.week_number === activeWeek) : undefined
    const activeWeekData = activeMesoWeek?.days ?? exercisePlan

    // Every field the coach needs about the week lives in one place now
    // (chat-plan-context.ts) so a gate can call it. It used to be a template
    // literal right here, which is exactly how it went unnoticed that it
    // carried no prescribed weight while the Exercise tab showed that weight
    // on the next screen.
    const stepsSummary = buildCoachStepsSummary(todaySteps, profile)
    const injuriesSummary = buildCoachInjuriesSummary(profile, activeAdaptations, getAppNow(profile.id))
    // Same shape as steps_summary below, and the same shared source: reads
    // proactiveData rather than re-deriving it, so the coach's number and
    // the Dashboard's number cannot drift apart.
    const waterSummary = proactiveData ? buildCoachWaterSummary(proactiveData.waterMl, proactiveData.waterTargetMl) : null
    // WHICH DAY IT IS, ANSWERED RATHER THAN IMPLIED. Ashley, 7 Sep 2026: the
    // coach called Tuesday's bench "today's", then offered a finished Monday
    // session as something to head in for "this morning" at 6:33 PM. Every
    // fact it needed was in the app; none of it was joined up before being
    // sent. See CoachToday in chat-plan-context.ts.
    const nowForToday = getAppNow(profile.id)
    // The plan's own row for today stays the source of the FOCUS NAME even on
    // a day whose session moved away — the header below says where it went,
    // and a nameless "a session" would be worse than naming the one she moved.
    const todayRow = todayMovedFrom
      ? liveWeekDays.find(d => d.day === todayMovedFrom.dayName)
      : liveWeekDays.find(d => d.day === activeSession.dayName)
    const upcomingSession = nextSessionAfterToday()
    const exerciseSummary = buildCoachExerciseSummary({
      days: activeWeekData,
      // THE SEVEN DATED CELLS, already resolved through sessionForDate by the
      // hook the week strip is drawn from — so the coach's rows and the strip
      // cannot disagree about which day holds this session. Withheld while the
      // read is still in flight: `moves` is empty until it resolves, and a week
      // that claims no moves is the exact wrong answer this is here to stop.
      week: trainingWeek.loading ? null : trainingWeek.days,
      // TODAY'S WEIGHTS ARE THE CARD'S (S2): its rows when read this turn, else no weight on today's row.
      todayCardRows: cardRows,
      coachNote: noteForProfile(activeMesoWeek?.coach_note, profile) ?? undefined,
      breakLine: layoffCardLine(breakStatus),
      pendingLoadSuggestions,
      today: {
        dayName: activeSession.dayName,
        hour: nowForToday.getHours(),
        clock: nowForToday.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
        focus: todayRow?.focus ?? null,
        isGymSession: (todayRow?.exercises.length ?? 0) > 0,
        setsLogged: activeSession.logs.length,
        // THE SCREENS' COUNT (stage 3, 17 Nov 2026): the same dated cell and function the chat strip and Home draw, so
        // the coach's "N of M" cannot differ from the pill above it. Withheld while the week is still being read.
        screenCount: trainingWeek.loading ? null : (() => { const cell = todayScreenCell(trainingWeek.days, activeSession.date); return cell ? sessionSetCount(cell.session, cell.workingLogs) : null })(),
        setsPlanned: todayRow?.exercises.reduce((n, e) => n + (e.sets ?? 0), 0) ?? 0,
        // TODAY, JOINED (H23): each planned exercise with its logged working
        // sets, what was added, the finisher and today's cardio. The header's
        // "N of M" is taken from this when it is present, so it is working
        // sets on planned exercises — not every row against the plan, which is
        // what `setsLogged` above still is and why it is no longer what is said.
        work: summariseTodayWork({
          session: todayMovedTo ? null : todayRow ?? null,
          logs: activeSession.logs,
          // Today's own line from the cardio history the coach is sent just
          // below, so one walk is never worded two ways in one prompt.
          cardioLoggedToday: cardioLogHistory.split('\n').find(l => l.startsWith(`${activeSession.date}: `))?.slice(activeSession.date.length + 2) ?? null,
        }),
        // The session being CLOSED OUT, not merely logged against — the same
        // three-valued status the Exercise tab's start button reads, so the
        // coach and that button can never disagree about whether today is done.
        finished: activeSession.status === 'finished',
        next: upcomingSession
          ? { dayName: upcomingSession.dayName, focus: upcomingSession.focus, isTomorrow: upcomingSession.isTomorrow, lifts: upcomingSession.lifts }
          : null,
        movedTo: todayMovedTo ? { dayName: todayMovedTo.dayName } : null,
        movedFrom: todayMovedFrom ? { dayName: todayMovedFrom.dayName } : null,
        // WHAT SHE SAID ABOUT TODAY, off the strip's own cell (1 Nov 2026).
        declared: (() => {
          const cell = trainingWeek.days.find(d => d.date === activeSession.date)
          if (!cell) return null
          if (cell.state === 'rest_chosen') return { kind: 'rest_chosen' as const }
          if (cell.state === 'swapped') return { kind: 'swapped' as const, line: cell.swappedLine ?? cell.swappedForActivity ?? null }
          if (cell.markedMissed) return { kind: 'missed' as const }
          return null
        })(),
      },
    })

    // WHERE THEY ARE, not just what this week holds. The plan has carried
    // phase_label/block_number/is_deload all along and none of it reached the
    // coach, so it could recite what "Intensification" means and had no idea
    // the trainee was in it. lastChatAt is the newest message that already
    // existed before this turn — the signal for "the week turned over since
    // we last spoke".
    const lastChatAt = [...messages]
      .reverse()
      .find(m => m.created_at)?.created_at ?? null
    const phaseBrief = buildCoachPhaseBrief({
      activeWeek,
      totalWeeks: mesocycle.length > 0 ? mesocycle.length : 4,
      week: activeMesoWeek,
      planCreatedAt: planCreatedAt ?? profile.created_at ?? null,
      now: getAppNow(profile.id),
      lastChatAt,
    })

    // Ingredients included — see meal-ingredients.ts. Without them the coach
    // told Ashley "none of your scheduled meals actually contain almond
    // butter" while her breakfast held 13g of it.
    const mealSummary = buildCoachMealSummary(mealPlan)

    const favoritesSummary = favorites.length > 0
      ? favorites.map(f => `- ${f.name} (${f.meal_slot}, used ${f.times_used}x)`).join('\n')
      : ''

    // getAppNow, not `new Date()` — everything else the coach is told about
    // time already respects the dev clock, and this one call did not, so a
    // QA session that time-travelled had the coach quietly living on the
    // real calendar while the rest of the app moved.
    const now = getAppNow(profile.id)
    const currentTimeFormatted = now.toLocaleDateString('en-US', { weekday: 'long' }) + ' ' +
      now.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
    // THE LOCAL CALENDAR DATE, from the same helper every write in this app
    // uses. This was `now.toISOString().slice(0, 10)` — the UTC date —
    // compared against workoutLogHistory, whose dates are all stamped local.
    // The two disagree for part of every day in almost any timezone: in the
    // UK in summer anything logged between midnight and 1am filed under
    // yesterday; in New York the coach was already on tomorrow from 8pm and
    // saw no training logged; in Sydney it was wrong for the first ten hours
    // of every day. The visible symptom was the coach insisting you hadn't
    // trained when you had, or congratulating you when you hadn't.
    const todayStr = getSessionDateContext(profile.id).date
    const { workoutLoggedToday, trainedToday } = trainedTodayFacts(todayStr)

    const effectiveWeightKg = latestWeightKg != null && latestWeightKg > 0 ? latestWeightKg : profile.weight_kg
    // Null when a body metric is missing. The coach is then told the numbers
    // are unavailable rather than being handed a figure computed from a
    // guessed weight — it must not quote a calorie target it cannot stand
    // behind, and it must not invent one to fill the silence.
    // M58: the TDEE is worked out from the same weight as the target it sits beside, not the raw latest weigh-in.
    const targetBasisKg = targetWeightKg != null && targetWeightKg > 0 ? targetWeightKg : effectiveWeightKg
    const liveMetrics = resolveBodyMetrics({ ...profile, weight_kg: targetBasisKg })
    const liveBmr = liveMetrics ? computeBMR(liveMetrics) : null
    const liveTdee = liveMetrics ? staticTDEEFor(profile, liveMetrics) : null

    // WHERE EACH WEIGHT COMES FROM (30 Nov 2026, his "the bench press weights seem too light"): the coach invented a
    // "higher reps, shorter rest" block reason for a 3 x 6-8 bench at 120 s, because the app never told it the real one
    // (an estimate: no barbell bench in his history). Each loaded lift's dose and source, as today's card means it.
    const liftDoses = buildCoachLiftDoses({
      days: activeWeekData,
      todayDayName: todayMovedFrom ? todayMovedFrom.dayName : activeSession.dayName,
      calibrationWeek: !!activeMesoWeek?.isCalibrationWeek,
      live: liveLoads ?? { breakEases: easesWeights(breakStatus) },
      // Today's kg is the card's own answer (item 10): a stood-down first ramp is quoted at the weight the card shows.
      todayRows: cardRows,
    })

    return {
      lift_doses: liftDoses,
      // What a set told without a weight is logged at (today-card-weight.ts), and the plan week the server falls back to.
      today_card_weights: cardWeightsForChat(cardRows, activeSession.setsFor),
      belt_lifts: beltLiftNames(),
      live_week: activeSession.liveWeek,
      /**
       * HER LOCAL TIME, IN WORDS, from the one place that decides what part of
       * the day it is. Added 17 Sep 2026: the prompt section literally headed
       * TEMPORAL AWARENESS stated the time ONLY as `current_date`, a raw UTC
       * instant — an hour behind her clock in British summer, with no timezone
       * note and no time-of-day word anywhere in it. The two correct
       * statements were elsewhere and quieter than the two assertions that she
       * trains mornings.
       */
      current_part_of_day: partOfDay(now.getHours()),
      current_date: now.toISOString(),
      /**
       * TODAY, AS THE APP RECKONS IT — the same YYYY-MM-DD every screen and
       * every local write uses, dev-clock included.
       *
       * `current_date` above is an ISO timestamp, so splitting it on "T" gives
       * the UTC date, and the edge function was doing exactly that in five
       * places to stamp rows it wrote. In the UK in summer a set logged at
       * 00:30 filed under yesterday; in Sydney an evening session filed under
       * tomorrow. Same defect as the "10:00 PM" one, on the write side rather
       * than the prompt side, which makes it worse — that one misread a row,
       * this one creates a misdated one.
       */
      current_local_date: todayStr,
      // His offset from UTC, minutes east, so the server can tell a weigh-in typed for an earlier day (weigh-in-check.ts).
      utc_offset_minutes: -getAppNow(profile.id).getTimezoneOffset(),
      current_time_formatted: currentTimeFormatted,
      workout_logged_today: workoutLoggedToday,
      trained_today: trainedToday,
      /**
       * ALREADY ASKED TODAY (his live report, 4 Dec 2026): the hello asked "Feeling good for it?" at 5:49 and the coach
       * asked about his energy again at 6:34. When the coach or the hello has asked how he feels today, the coach is
       * told so (and its reply's exit door takes a repeat out). feeling-asked.ts.
       */
      /**
       * WHY EACH OF THIS WEEK'S EXERCISES IS IN HIS PLAN, the app's own reason (his live report, 4 Dec 2026: "Why is ankle
       * alphabet a warm up on my upper pull & Core day?" got an invented story about yesterday's squats). `specific` says
       * whether the reason is about HIM; without one the coach says it cannot see why (chat-gemini/why-in-plan-answer.ts).
       */
      why_in_plan: (() => {
        // EVERY DAY'S OCCURRENCE, each with that day's own reason (the lead's review: the same drill can be on two days
        // for two reasons), read off the profile the pool is built from so an ease-off's rehab drill has its reason.
        const out: { name: string; day: string; focus: string; reason: string | null; specific: boolean; cardio?: 'easy' | 'hard' }[] = []
        // AND EVERY CARDIO SESSION (the lead's CSCS ruling, 5 Dec 2026: "why is zone 2 walk in my plan?" got a reason the
        // app never gave): the plan's own reason for it, and whether it is easy aerobic work or hard (why-cardio.ts).
        const who = { ...poolProfile, starting_out: isStartingOut(poolProfile) }
        // TODAY AND THE NEXT SIX DAYS FIRST (the lead's second review), so the cap never drops the days he asks about.
        const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
        const todayAt = WEEKDAYS.indexOf(nowForToday.toLocaleDateString('en-US', { weekday: 'long' }))
        const fromToday = (d: { day: string }) => (WEEKDAYS.indexOf(d.day) - todayAt + 7) % 7
        for (const d of [...liveWeekDays].sort((a, b) => fromToday(a) - fromToday(b))) {
          for (const c of whyCardioInPlan(d, who, liveWeekDays)) if (out.length < 60) out.push({ ...c, day: d.day, focus: d.focus })
          for (const e of d.exercises) {
            if (out.length >= 60) break
            const entry = getExerciseEntry(e.name)
            const why = entry ? whyInYourPlanFor(entry, e, poolProfile) : null
            // A conditioning exercise with no reason about HIM (not his swap, not for a joint on his list) takes the goal's.
            if (entry && getVolumeRole(entry) === 'conditioning' && !why?.specific) { out.push({ ...whyConditioningExercise(e, d, who), day: d.day, focus: d.focus }); continue }
            out.push({ name: e.name, day: d.day, focus: d.focus, reason: why?.text ?? null, specific: why?.specific ?? false })
          }
        }
        return out
      })(),
      feeling_asked_today: (() => {
        const f = feelingAskedToday(messages, getLocalDateString(getAppNow(profile.id)), iso => getLocalDateString(new Date(iso)))
        return f ? { ...f, clock: new Date(f.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }) } : null
      })(),
      day_of_week: now.toLocaleDateString('en-US', { weekday: 'long' }),
      // Learnt from the log or answered, never the "morning" setup wrote for everybody; null until worked out.
      usual_training_time: usualSaidRef.current,
      own_messages: ownMessagesRef.current,
      profile_id: profile.id || '',
      profile: {
        age: profile.age,
        gender: profile.gender,
        height_cm: profile.height_cm,
        // Living targets (M0): current weight and live-computed BMR/TDEE,
        // not the frozen onboarding columns — the chat's numbers must match
        // the Nutrition tab exactly.
        weight_kg: effectiveWeightKg,
        activity_level: profile.activity_level,
        fitness_goal: profile.fitness_goal,
        // What the coach needs to judge equipment quality when IT picks a
        // replacement (pain swaps, "give me something different") — was
        // never sent, so a swap-preference rule referencing it would have
        // been dead prompt text. See EQUIPMENT-QUALITY AWARENESS below.
        equipment_access: profile.equipment_access,
        equipment_access_described: describeEquipmentAccess(profile.equipment_access),
        // THE KIT THE PLAN IS BUILT FROM, ALWAYS, AND WHAT IS NOT ON IT (live
        // test, 19 Oct 2026). This was null until they had said something, so
        // a Minimalist with no kit rows reached the coach as one sentence, a
        // remembered "flat bench" from an old chat won, and the coach offered a
        // seated press on a bench he does not have. Now the list is always
        // sent, with the kit NOT on it named, and the prompt says it wins.
        kit_said: (() => {
          const have = kitItemsFor(profile)
          const missing = KIT_ITEMS.filter(i => !have.includes(i))
          const said = (profile.kit_statements ?? []).length > 0
          return `${kitLine(have)}${said ? (kitOf(profile)?.exhaustive ? ' That is their whole kit: nothing else is planned for.' : '') : ' (from their equipment choice; they have not said more)'}${missing.length > 0 ? ` NOT on it: ${kitInWords(missing)}.` : ''}`
        })(),
        // REAL EXERCISE NAMES THAT FIT THEM (live test, 19 Oct 2026). The coach
        // has no catalogue, so it named "Seated Dumbbell Overhead Press", which
        // does not exist, and the swap failed. The names of the pool their plan
        // and swaps are built from (kit, injuries, ease-offs, style), a few per
        // movement, so a name it suggests is one the app can act on.
        exercises_that_fit: exercisesThatFit(poolProfile ?? profile, exerciseExclusions),
        // Also never sent — same shape as equipment_access above. Absent on
        // an activity-only profile (the starting-out walking plan has no
        // lifting-experience tier), so the prompt says so rather than
        // guessing 'novice'.
        training_experience: profile.training_experience,
        // The third of the same optional trio (types.ts groups all three
        // under one comment: no honest value on an activity-only profile).
        // Found in a systematic pass checking every UserProfile field
        // against this object: training_style is used all over this very
        // component (building the style-change proposal, computing the
        // split) and never once reaches the coach.
        training_style: profile.training_style,
        bmr: liveBmr,
        tdee: liveTdee,
      },
      session_duration_preference: profile.session_duration_preference,
      workout_split_preference: profile.workout_split_preference,
      display_name: profile.display_name || '',
      macros,
      // THE APP'S OWN PER-MEAL BUDGETS (Builder E8, 4 Dec 2026): the coach's prompt had a hard-coded 25/35/30/10 copy,
      // against his 24 Nov ruling (lunch = dinner). Sent from the function every meal screen sizes with; null with no targets.
      slot_budgets: macros ? computeSlotBudgets(macros, profile.meals_per_day, profile.include_snacks, skipsBreakfast(profile)) : null,
      dietary_preferences: mealRestrictionsOf(profile),
      concurrent_activities: profile.concurrent_activities || [],
      // A RUNNING GOAL TO OFFER (his 14 Nov 2026 "Move it to the coach"): setup no longer asks it of someone who loves
      // cardio, so the coach offers it, once, on their yes a card.
      offer_running_goal: profile.conditioning_preference === 'love' && !isRunningGoal(profile.running_goal),
      // WHAT A DOCTOR HAS SAID TO WATCH (health-conditions.ts, his 14 Nov 2026 ruling), in the app's own words.
      // A LIST THE APP COULD NOT READ IS "not known", never "none" and "not pregnant" (the lead's review of W3, item 8): the
      // coach treats it as cautious.
      gp_hold: gpHoldSay(profile),
      // Whether he has answered the health questions: what the coach may say when asked if the app checked his health.
      health_check: healthCheckFact(profile),
      health_conditions: healthConditionsKnown(profile) ? healthConditionsInWords(healthConditionsOf(profile)) : HEALTH_LIST_NOT_KNOWN,
      pregnant: healthConditionsKnown(profile) ? healthConditionsOf(profile).includes('pregnancy') : HEALTH_LIST_NOT_KNOWN,
      // HER WEEK, ON ITS OWN LINE (AI testers, 4 Dec 2026: the coach said "because you are at 28 weeks" to a woman of about
      // 25). It also rides in setup_answers, whose 1,500-character cut can drop it; null with no due date.
      pregnancy_week: isPregnant(profile) ? pregnancyWeeksOn(profile.due_date ?? null, todayStr) : null,
      // NO DUE DATE (his ruling 4 Dec 2026, "Assume later stage"): the plan assumes past 28 weeks; the coach may ask for
      // the date once, and the app tells it whether it already has (due-date-ask.ts). Null when not pregnant.
      due_date_known: isPregnant(profile) ? !!profile.due_date : null,
      due_date_asked: isPregnant(profile) && !profile.due_date ? dueDateAsked(messages) : null,
      // The allergy card, in words (allergies.ts): what is recorded, the pen, traces.
      allergies: allergiesOf(profile).map(allergyLine),
      // A plan pause (his "Add a pause"): the coach never asks about a session while it holds.
      plan_paused_since: profile.plan_paused_since ?? null,
      // THE RUNNING GOAL (running.ts), in the app's own words: the coach quotes this, never a pace (his 13 Nov ruling).
      // CARDIO DAYS AND THE APP'S RECOMMENDATION FOR HIS WEEK (5 Dec 2026, cardio-days-advice.ts): a prose answer uses
      // the app's number, never one of its own.
      cardio_days_line: cardioDaysContextLine(profile),
      // The training he enjoys (workout-types.ts): his picks, and why jump training is held back when it is.
      enjoyed_training_line: enjoyedTrainingContextLine(profile),
      // THE APP'S OTHER RECOMMENDATIONS (refusal-turn.ts): session length, training days, water, steps, meals a day.
      recommendations_line: recommendationsContextLine(profile),
      // THE APP'S CONDITIONING WEEK (the lead's CSCS ruling, 5 Dec 2026): a sport-conditioning question is answered with
      // this turn as written (the server returns it), and the coach's other replies use its days and numbers.
      conditioning_turn: conditioningTurn(profile, weekShapeFrom(shownPlan.find(w => w.week_number === activeSession.liveWeek))),
      conditioning_line: conditioningContextLine(profile, weekShapeFrom(shownPlan.find(w => w.week_number === activeSession.liveWeek))),
      running_goal: isRunningGoal(profile.running_goal)
        ? `${runningGoalLabel(profile.running_goal)}${profile.running_race_date ? `, race day ${raceDateWords(profile.running_race_date)}` : ''}${profile.running_base_minutes ? `; they said they run ${profile.running_base_minutes} minutes non-stop now` : ''}`
        : '',
      // weekly_schedule intentionally no longer sent (trace-report fix): the
      // edge function stopped reading it from context — it only ever fed a
      // field the update_workout_schedule tool wrote and nothing else read,
      // which could only desync from the mesocycle the Exercise tab renders.
      exercise_exclusions: exerciseExclusions,
      // Memory & goals (VISION-ARCHITECTURE.md §1) — display_text only
      // (never raw_phrase/ids): this is prompt context, not a data dump.
      // Lets the model avoid re-asking/re-recording something already
      // known, and consumes context facts (tone) — the ONLY place they're
      // ever read, matching the "class='context' is unreachable by
      // anything plan-affecting" structural barrier.
      active_facts: memoryFacts.map(f => f.display_text),
      active_goals: memoryGoals.map(g => g.display_text),
      context_facts: memoryContextFacts.map(c => c.display_text),
      // Grocery list (VISION-ARCHITECTURE.md §5.4) — a snapshot for "what's
      // on my list" Q&A, not live-synced to Tools-tab edits mid-conversation
      // (same snapshot-per-mount shape as mealPlan/meal_summary above).
      grocery_list_summary: groceryItems
        .filter(i => !i.checked)
        .map(i => `${i.quantity}${i.unit === 'g' || i.unit === 'ml' ? i.unit : ` ${i.unit}`} ${i.display_name}`)
        .join('\n'),
      training_days_count: profile.training_days.filter(d => d.available).length,
      // THE SWAP LIST FOR TODAY'S EXERCISES rides inside the summary (frontend-only reach, like the header): the
      // coach picks from the Exercise tab's own list instead of from memory (coach exam, 7 Nov 2026).
      exercise_summary: exerciseSummary && todayRow && !todayMovedTo
        ? [exerciseSummary, swapOptionsBlock(todayRow.exercises.map(e => e.name), { profile: poolIn(activeSession.liveWeek), exclusions: exerciseExclusions, soft: compileSoftExercisePreferences(memoryFacts), dayPatterns: dayLiftPatterns(todayRow.exercises.map(e => e.name)) })].filter(Boolean).join('\n\n')
        : exerciseSummary,
      steps_summary: stepsSummary,
      water_summary: waterSummary,
      injuries_summary: injuriesSummary,
      phase_brief: phaseBrief,
      // Empty string when there is nothing to say — which is also what stops
      // the coach asking twice: once record_session_feel writes `felt`, the
      // session is no longer "awaiting" and this line is gone from the brief.
      feel_brief: feelContext
        ? buildFeelBrief(feelContext.awaiting, feelContext.run)
        : buildFeelBrief(null, feelRun([])),
      meal_summary: mealSummary,
      empty_meals: emptyMealsForCoach(emptyMeals),
      upcoming_meal_summary: buildCoachUpcomingSummary(upcomingMeals ?? []),
      // THE RUNNING SUMMARY OF OLDER CHATS (17 Nov 2026): what has left the 20-message window, checked (chat-summary.ts).
      chat_summary: chatSummaryRef.current?.text ?? null,
      // PATTERNS THE APP SEES (coach-patterns.ts), worked out this turn with the eaten log.
      patterns_seen: patterns.length > 0 ? patterns.join('\n') : null,
      // LIFTS THE PLAN HELD (3 Dec 2026): the coach's reply door never lets it call one of these a plateau.
      held_lifts: heldByPlanLifts(recentLogsRef.current, prescriptionLookup(planForDate)),
      // HIS MAIN LIFTS (Builder E15): the coach's reply door never lets it suggest changing one he did not ask to change.
      main_lifts: [...new Set(liveWeekDays.flatMap(d => d.exercises.filter(e => e.tier === 'tier_1_primary').map(e => e.name)))],
      // WHAT THE OTHER SCREENS KNOW (readAwareness): each null when there is nothing to say.
      lift_feel: awareness.lift_feel ?? null,
      setup_answers: awareness.setup_answers ?? null,
      own_workouts: awareness.own_workouts ?? null,
      watch_waiting: awareness.watch_waiting ?? null,
      tightness_today: awareness.tightness_today ?? null,
      readiness_today: awareness.readiness_today ?? null,
      days_around: awareness.days_around ?? null,
      session_review: awareness.session_review ?? null,
      meal_markers: awareness.meal_markers ?? null,
      // WHAT THEY LOGGED AS EATEN, today and the seven days before (H26). The
      // flag says it was read, so the coach can tell "nothing logged" from
      // "could not see".
      eaten_by_day: eatenByDay,
      eaten_by_day_read: eatenByDay != null,
      week_review: weekReview,
      // THE WEIGHT HIS PROTEIN AND FAT ARE WORKED OUT FROM (18 Nov 2026, macro-calculator.ts): sent only when it is lower
      // than his weight, so the coach never works protein out per kilo of his full weight and contradicts the targets. Read off the
      // same weight the targets themselves use (targetBasisKg), so the two cannot disagree.
      nutrition_reference_weight_kg: (ref => (targetBasisKg != null && ref < targetBasisKg ? ref : null))(nutritionReferenceWeightKg(targetBasisKg ?? 0, profile.height_cm)),
      // THE STARTER TIER (slice 4b): false means he chose not to see calories or macros, so the coach quotes none.
      show_numbers: profile.show_numbers !== false,
      week_review_read: weekReview != null,
      favorites_summary: favoritesSummary,
      workout_log_history: workoutLogHistory,
      cardio_log_history: cardioLogHistory,
      heart_rate_context: heartContext,
      sleep_context: sleepContext,
      // THE FAT-LOSS TREND, the app's own reading (fat-loss-trend.ts): data only, never advice; absent when there is none.
      fat_loss_quiet: fatLossQuietNow(profile.id, Date.now()),
      fat_loss_context: fatLossTrend && !fatLossQuietNow(profile.id, Date.now()) ? fatLossContext(fatLossTrend) : null,
      // Proactive material (same Dashboard aggregator, see the
      // `proactiveData` effect above) — specific-or-silent by construction:
      // each field is only ever set when there's something real to report,
      // never a placeholder the model would have to paper over.
      weeks_on_plan: weeksOnPlanSentence(proactiveData?.weeksOnPlan ?? null),
      // CALORIES LEFT TODAY, as the strip and Nutrition say it (stage 3, 17 Nov 2026): the coach quotes this line and
      // never subtracts for itself (it had eaten and target apart, and did the arithmetic on a different read).
      today_calories: (() => { const eaten = screenEatenKcal(profile.id, activeSession.date, proactiveData?.caloriesEaten); return macros && macros.calories > 0 && eaten != null ? coachTodayCalories(macros.calories, eaten) : null })(),
      weight_trend_summary: proactiveData?.weightTrend && proactiveData.weightTrend.ratePerWeekKg != null
        ? `rolling average ${proactiveData.weightTrend.rollingAvgKg.toFixed(1)}kg, trending ${proactiveData.weightTrend.ratePerWeekKg >= 0 ? '+' : ''}${proactiveData.weightTrend.ratePerWeekKg.toFixed(2)}kg/week (${proactiveData.weightTrend.sampleCount} weigh-ins)${proactiveData.weightTrend.onTrackForGoal === false ? ', off track for their stated goal' : ''}`
        : null,
      // THE ONE "SINCE YOU STARTED" FIGURE (run 7, L49): Home said -1.4 kg and the coach worked out its own from a
      // weekly rate and the latest weight. It is now handed Home's number, from Home's function and inputs.
      weight_change_since_start: (() => {
        const kg = proactiveData ? changeSinceStart(proactiveData.startingWeightKg, proactiveData.weightSeries) : null
        return kg == null || proactiveData?.startingWeightKg == null ? null
          : `${kg > 0 ? '+' : ''}${kg.toFixed(1)} kg since they started (from ${proactiveData.startingWeightKg} kg to their latest weigh-in)`
      })(),
      recent_prs_summary: proactiveData && proactiveData.recentPRs.length > 0
        ? proactiveData.recentPRs.slice(0, 3).map(pr => `${recordPhrase(pr)} (${pr.date})`).join('; ')
        : null,
      adherence_note: proactiveData?.whatsLeftLine ?? null,
      // Chat round 2, item 4 — at most one, computed in code (never by the
      // model, which would invent one), and only on the first turn that can
      // carry it. accountability.ts returns null whenever the data doesn't
      // support something specific, which is what makes "specific-or-silent"
      // structural rather than an instruction.
      accountability_check_in: accountabilityCheckIn(),
      lesson_brief: lessonForThisTurn(activeWeek, activeMesoWeek),
    }
  }

  /**
   * THE LESSON FOR THIS TURN (coach-lessons.ts): at most one a day, never one
   * already taught, chosen from her own week. Remembers which was offered, so
   * the reply's marker is only believed when it names this one.
   */
  const lessonForThisTurn = (activeWeek: number, week: { is_deload?: boolean; isCalibrationWeek?: boolean } | undefined): string => {
    if (!taughtLessons) { offeredLessonRef.current = null; return '' }
    const now = getAppNow(profile.id)
    const todayStr = getLocalDateString(now)
    const cell = trainingWeek.loading ? undefined : trainingWeek.days.find(d => d.date === todayStr)
    const { trainedToday } = trainedTodayFacts(todayStr)
    const made = planCreatedAt ?? profile.created_at ?? null
    const ageDays = made ? (now.getTime() - new Date(made).getTime()) / 86_400_000 : Infinity
    const due = lessonDue({
      isDeload: !!week?.is_deload,
      isCalibrationWeek: !!week?.isCalibrationWeek,
      planIsNew: activeWeek === 1 && ageDays >= 0 && ageDays <= 3,
      sessionDueToday: cell?.state === 'due' && !trainedToday,
      trainedToday,
      restDayToday: cell?.state === 'rest' || cell?.state === 'rest_chosen' || cell?.state === 'recovery',
      recentBest: (proactiveData?.recentPRs.length ?? 0) > 0,
      weeksOnPlan: proactiveData?.weeksOnPlan?.onPlan ?? null,
      goal: profile.fitness_goal ?? null,
      weightFalling: (proactiveData?.weightTrend?.ratePerWeekKg ?? 0) < 0,
    }, taughtLessons, now)
    offeredLessonRef.current = due?.id ?? null
    return lessonBrief(due, taughtLessons)
  }

  /** Keep the record of a lesson the coach just taught, on screen at once. */
  const noteLessonTaught = (lesson: string | null) => {
    if (!lesson) return
    setTaughtLessons(prev => [{ id: lesson, at: getAppNow(profile.id).toISOString() }, ...(prev ?? [])])
    offeredLessonRef.current = null
  }

  /**
   * Chat round 2, item 4. Returns the one check-in for this conversation, or
   * null. Marks it used the moment it's handed out, so the next turn of the
   * same conversation gets null and the coach doesn't repeat itself.
   */
  const accountabilityCheckIn = (): string | null => {
    if (checkInUsedRef.current || !proactiveData) return null
    const lastWeighIn = proactiveData.weightSeries.length > 0
      ? proactiveData.weightSeries[proactiveData.weightSeries.length - 1]
      : null
    const daysSinceWeighIn = lastWeighIn
      ? Math.floor((Date.now() - new Date(lastWeighIn.date).getTime()) / 86400000)
      : null
    const line = pickAccountabilityCheckIn({
      hour: getAppNow(profile.id).getHours(),
      proteinEaten: proactiveData.proteinEaten,
      proteinTarget: proactiveData.proteinTarget,
      caloriesEaten: proactiveData.caloriesEaten,
      caloriesTarget: proactiveData.caloriesTarget,
      waterMl: proactiveData.waterMl,
      waterTargetMl: proactiveData.waterTargetMl,
      weeksOnPlan: proactiveData.weeksOnPlan,
      daysSinceWeighIn,
      sessionDueUnlogged: proactiveData.session.setsPlanned > 0 && proactiveData.session.setsLogged === 0,
      missedYesterday,
      setsLoggedToday: proactiveData.session.setsLogged,
      setsPlannedToday: proactiveData.session.setsPlanned,
      onTrackForGoal: proactiveData.weightTrend?.onTrackForGoal ?? null,
    })
    if (line) checkInUsedRef.current = true
    return line
  }

  /**
   * Is this meal of today's already logged as eaten? An edit to it then keeps the day's other dishes (Ashley, 2 Nov 2026,
   * "Same dishes"), the screen's rule. An unreadable ledger reads as not eaten: the edit re-plans, which is the old rule.
   */
  const slotEatenToday = async (slot: string): Promise<boolean> => {
    if (!profile?.id || !macros) return false
    try {
      const ledger = await getTodayLedger(profile.id, getSessionDateContext(profile.id).date, macros)
      return (loggedEventsBySlot(ledger.events)[slot as MealSlotName]?.length ?? 0) > 0
    } catch { return false }
  }

  /** Every meal of today's already logged as eaten. An unreadable ledger reads as none, as slotEatenToday does. */
  /** Today's eaten meals, or null when the log could not be read (never "nothing eaten" for "couldn't tell"). */
  const eatenTodayOrNull = async (): Promise<Set<MealSlotName> | null> => {
    if (!profile?.id || !macros) return null
    try {
      const logged = loggedEventsBySlot((await getTodayLedger(profile.id, getSessionDateContext(profile.id).date, macros)).events)
      return new Set((Object.keys(logged) as MealSlotName[]).filter(s => (logged[s]?.length ?? 0) > 0))
    } catch { return null }
  }
  /**
   * IS THIS DATE FREESTYLE, read as the screen reads it (the lead's review SHOULD 8): today's chosen meals WITH what is
   * already eaten (MealPlan's eatenNow), another day's dishes by name. Null when that day can't be read, so the card
   * never decides on an empty day it made up.
   */
  const freestyleOnDate = async (date: string): Promise<boolean | null> => {
    const { isFreestyleDay } = await import('@/lib/freestyle')
    if (date === activeSession.date) {
      if (!chosenMeals) return null
      const eaten = await eatenTodayOrNull()
      return eaten ? isFreestyleDay(chosenMeals, eaten) : null
    }
    const day = upcomingMeals?.find(u => u.date === date)
    if (!day) return null
    return isFreestyleDay(Object.fromEntries(Object.entries(day.meals ?? {}).map(([k, n]) => [k, { name: n }])))
  }
  const slotsEatenToday = async (): Promise<string[]> => {
    if (!profile?.id || !macros) return []
    try {
      const logged = loggedEventsBySlot((await getTodayLedger(profile.id, getSessionDateContext(profile.id).date, macros)).events)
      return Object.keys(logged).filter(s => (logged[s as MealSlotName]?.length ?? 0) > 0)
    } catch { return [] }
  }

  /** The knock-on trial for a meal card, or null when there is none to run or it failed (the card then says it could not check). */
  const mealKnockOn = async (payload: MealAdditionPayload) => {
    if (!onMealKnockOn) return null
    try { return await onMealKnockOn(payload.date, payload.slot, payload.option) }
    catch (err) { console.error('chat: the knock-on trial failed', err); return null }
  }

  /**
   * Returns true on a clean success, false on failure. replace_food,
   * replace_exercise, adjust_volume, and update_workout_schedule are gone
   * from this switch entirely — replace_food/replace_exercise are
   * categorically superseded by propose_meal_swap/propose_exercise_swap
   * (Part 3), and adjust_volume/update_workout_schedule's server-side
   * tools were already unconditionally declined before this round, making
   * their client branches dead weight rather than reachable-but-disabled
   * code. Neither the log_weight action's own doc note nor a correction-
   * string return path is needed anymore now that replace_food's mismatch-
   * surfacing logic left with it.
   */
  const applyPlanAction = async (action: PlanAction): Promise<boolean | string> => {
    if (!profile.id) return false

    if (action.type === 'log_weight') {
      // The edge function already wrote daily_metrics; the app just needs
      // to recompute living targets from the new latest weigh-in.
      await onWeightLogged?.()
      return true
    }

    if (action.type === 'ban_exercise') {
      // Vision-architecture patch round, fix 4: this used to write
      // exercise_exclusions here (from a fresh DB read) AND App.tsx's
      // handleBanExercise wrote it again moments later (from possibly-stale
      // exerciseExclusions React state), so the second write could clobber
      // the first. Single write path now: this branch only forwards the
      // action; handleBanExercise does the one fresh-read-then-write.
      onPlanUpdate(action)
      return true
    }

    if (action.type === 'log_workout_session') {
      // The edge function already wrote these sets into the unified store
      // (exercise_set_logs, session-linked) before this action arrived — the
      // pre-C0 client-side duplicate write is gone (single write path).
      // Just tell the exercise tab to refetch so the rows light up.
      onLogsUpdated?.()
      return true
    }

    if (action.type === 'swap_session_for_activity') {
      // DELIBERATELY STILL HERE, AND DATED. 15 Sep 2026 this tool moved onto
      // the propose->confirm rail, so the new edge function never emits this
      // action again. The OLD one, which is what production runs until
      // `npm run deploy:functions:prod -- chat-gemini` is run by hand, still
      // does — and the frontend merges on a push while that deploy is a
      // separate manual step, so there is a window where the two disagree.
      //
      // Deleting this branch during that window re-creates a defect this file
      // has already shipped once: applyPlanAction falls through to
      // `return false` and the user is told "Action failed — the change was
      // not applied" about a write that HAD landed. It is in BACKLOG under
      // that exact sentence.
      //
      // REMOVE IT in a follow-up commit once the function is deployed, not
      // before. It is a refresh and nothing else, so leaving it costs nothing.
      onLogsUpdated?.()
      return true
    }

    if (action.type === 'log_workout_set') {
      // Same single-write-path pattern as log_workout_session, just for one
      // set (chat-gemini/index.ts's log_workout_set handler). Fix 3
      // (vision-architecture patch round): this type was missing from the
      // PlanAction union, so applyPlanAction fell through to `return false`
      // below and the user was told "Action failed" about a write that had
      // already landed.
      onLogsUpdated?.()
      return true
    }

    return false
  }

  /**
   * VISION-ARCHITECTURE.md §2 — the edge function response shape is
   * extending across commits C9-C16 to also carry `pendingAction` (a
   * plan-mutation proposal, action_class='plan_mutation'), `receipt` (an
   * immediate append-only write already applied, e.g. natural-language
   * logging), or `offer` (D3: a non-imperative statement downgraded from a
   * proposal — a suggestion chip, no pending row, no Confirm button). None
   * of the new tools exist yet as of this commit, so these fields are
   * always undefined in practice until then — the type is ready ahead of
   * the server emitting it, same as imperative-classifier.ts/set-parse.ts
   * being built before anything calls them.
   */
  interface ChatApiResponse {
    /** The coach's short answer sits above this turn's offer: he asked a question (his "Answer, then offer"). */
    answer_first?: boolean
    reply: string
    action?: PlanAction
    // I1: the edge function returns INTENT only, never a pending_actions
    // row — that table has exactly one writer (the client). `proposal` is
    // the raw material for createPendingAction, not an already-created
    // row; processResponse is what actually inserts it and only then has
    // a real id to render a ProposalCard against.
    proposal?: {
      kind: string
      // propose_meal_swap: server can cheaply build the full shape (pool
      // data is a simple REST fetch, no client-only TS modules needed).
      scopeKey?: string
      preconditions?: Record<string, unknown>
      payload?: Record<string, unknown>
      preImage?: unknown
      diff?: import('@/lib/pending-actions-store').ProposalDiff
      // propose_exercise_swap: recomputing a load preview needs
      // mesocycle-edit.ts/load-prescription.ts, which only exist in the
      // client's module graph — the server sends raw validated args only,
      // and the client builds scopeKey/preconditions/payload/diff itself
      // (buildExerciseSwapProposal) before ever calling createPendingAction.
      rawArgs?: Record<string, unknown>
    }
    receipt?: ChatReceiptView
    offer?: { text: string }
    // Wire shape matches the log_workout tool schema's snake_case param
    // names verbatim (Gemini function-call args come back exactly as
    // declared) — mapped to WorkoutEntryInput's camelCase at the one
    // boundary that consumes it (resolveAndMaybeLog), not here.
    logWorkout?: { date: string | null; corrects_previous?: boolean; entries: { raw_text: string; exercise_phrase: string; sets_phrase: string }[] }
    moveLoggedSets?: { from_phrase: string; to_phrase: string }
    // Memory & goals (VISION-ARCHITECTURE.md §1 Part 2) — I1 holds: the
    // server never writes user_facts/user_goals/user_context_facts, it
    // forwards the validated tool args. resolveAndSaveMemory resolves
    // targets, checks a baseline, runs reconciliation, and only then writes.
    memoryIntent?: { tool: 'record_fact' | 'record_goal' | 'record_context_fact' | 'set_display_name'; rawArgs: Record<string, unknown> }
    // VISION-ARCHITECTURE.md §5.4 — the first IMMEDIATE-action chat door
    // with no confirmation card (append-only ⇒ execute + receipt + undo).
    // Same I1 shape as memoryIntent: the server never writes grocery_items.
    groceryIntent?: { tool: 'add_to_grocery_list' | 'check_off_grocery_item' | 'add_day_to_grocery_list' | 'remove_from_grocery_list'; rawArgs: Record<string, unknown> }
    // Same I1/IMMEDIATE shape again, for water_logs.
    waterIntent?: { tool: 'log_water'; rawArgs: Record<string, unknown> }
    // How a finished session felt (session-feel.ts). Same I1 shape once more:
    // the edge function validates the quote, the bucket and the date, and the
    // client writes — onto an existing row only, so an answer can never
    // conjure a workout that did not happen.
    feelIntent?: { tool: 'record_session_feel'; rawArgs: Record<string, unknown> }
  }

  /** How this turn's request ended, from the card it still carries or the note left when the card's view was dropped. */
  const turnOutcomeOf = (m: ChatMessage): TurnOutcome | null =>
    m.pendingAction ? outcomeOfCard(m.pendingAction.status, pendingWindowPassed(m.pendingAction.expiresAt)) : m.outcome ?? null

  // THE TURN'S FACTS, READ TOGETHER (his "make it fast", 17 Nov 2026). These were four reads one after another, and the
  // reply placeholder was saved before any of them started. Now the independent ones run at once, and sendMessage
  // starts them before it saves the placeholder, so the wait is the slowest read rather than the sum.
  /**
   * WHAT THE OTHER SCREENS KNOW, TOLD TO THE COACH (Builder D's builders, wired 28 Nov 2026): how each lift felt, the
   * setup answers it was not told, his own workouts, a watch workout waiting to be logged, and what feels tight today.
   * Each builder returns '' when there is nothing to say; the server prints a block only when it is non-empty.
   */
  /** TODAY'S SESSION AS DONE, read with the screens' own readers (session-review.ts). '' when no session is started. */
  /** Today's workout as the Exercise tab resolves it, and only while the tab's today is this date. */
  const resolveChatToday = (id: string, today: string) => {
    const isToday = today === activeSession.date
    const borrowed = isToday ? readBorrowedDay(id, today) : null
    const cell = trainingWeek.days.find(d => d.date === today)
    const stored = isToday ? resolveTodaysWorkout(borrowed ? undefined : cell, borrowed, null, liveWeekDays, borrowed ?? activeSession.dayName) ?? null : null
    // As the card draws it (P3b): his jump block and stations stood down where his hard stops now rule them out.
    const weekObj = shownPlan.find(w => w.week_number === openerWeek)
    const session = withTypesStoodDown(stored ?? undefined, profile, { blockIndex: Math.max(0, (weekObj?.block_number ?? 1) - 1), isCalibrationWeek: weekObj?.isCalibrationWeek === true, isDeload: weekObj?.is_deload === true }) ?? null
    return { isToday, borrowed, cell, session }
  }
  /**
   * TODAY'S ROWS AS HIS CARD SHOWS THEM (the lead's review of a4c98a7, S1): worked out HERE, each turn, with the card's own
   * calls (todays-card-weights.ts todaysCardRows), awaited within its budget; null when not read in time. The one
   * definition of today's planned weight for the session block and the exercise summary alike.
   */
  const readTodaysCardRows = async (today: string): Promise<Exercise[] | null> => {
    const id = profile.id
    if (!id) return null
    const { isToday, session } = resolveChatToday(id, today)
    if (!isToday || !session) return null
    const { todaysCardRows } = await import('@/lib/todays-card-weights')
    return todaysCardRows({ profileId: id, today, liveWeek: openerWeek, workout: session, liveWeekPlan: liveWeekDays, mesocycle: shownPlan, planCreatedAt: planCreatedAt ?? profile.created_at, currentWeek: shownPlan.find(m => m.week_number === openerWeek), profile: poolProfile, layoff: breakStatus }, { known: { layoff: breakKnown, adaptations: adaptationsKnown } }).catch(() => null)
  }
  const readSessionReview = async (id: string, today: string, cardRows: Exercise[] | null): Promise<string> => {
    // HIS OWN WORKOUTS that date, as own-workout.ts keeps them: their sets and cardio are never the plan's.
    const ownOn = (date: string): OwnDone[] => ownWorkoutsOn(id, date).map(w => ({
      name: w.name,
      summary: ownWorkoutSummary(w),
      lifts: w.items.flatMap(x => (x.kind === 'lift' ? [{ exerciseId: x.exerciseId, name: x.name, setNumbers: x.sets.filter(st => st.done).map(st => st.setNumber) }] : [])),
      cardio: w.items.flatMap(x => (x.kind === 'cardio' && x.done ? [{ activity: x.activity, minutes: x.minutes, clientId: x.clientId }] : [])),
    }))
    // A FAILED READ IS SAID, never read as "nothing": the cardio reader's cache answer, the effort's 'unread'.
    const cardioOn = (date: string) => readCardioLogsForDate(id, date).then(r => (r.source === 'cache' ? 'unread' as const : r.rows)).catch(() => 'unread' as const)
    // BESTS FROM THE DAY'S OWN LOGS against his bests before it (the PR cache the summary's baseline comes from).
    const bestsOn = (date: string, logs: ExerciseSetLog[]) => (isPRCacheLoaded(id) ? computeSessionPRs(getPRBaseline(id, date), logs) : null)
    // PLAN AND OWN BESTS APART (S6): his own workout's bests are never the plan session's.
    const bestsSplit = (date: string, logs: ExerciseSetLog[], own: OwnDone[]) => {
      const { plan, own: ownLogs } = splitDayLogs({ logs, own })
      return { prs: bestsOn(date, plan), ownPrs: ownLogs.length > 0 ? bestsOn(date, ownLogs) : null }
    }

    // TODAY, AS THE EXERCISE TAB RESOLVES IT: the strip's cell (moves), the borrowed day of Train anyway, and only
    // while the tab's today is this date (past midnight, LAST and NEXT still go).
    const { isToday, borrowed, cell, session: todaySession } = resolveChatToday(id, today)
    // THE LAST DAY HE TRAINED HIS PLAN before today, from the two weeks of sets the chat holds (own-workout-only days
    // passed over); its session is the strip's own cell this week, else that date's plan week with the moves known.
    const byDate = new Map<string, ExerciseSetLog[]>()
    for (const l of recentLogsRef.current) if (l.date < today) byDate.set(l.date, [...(byDate.get(l.date) ?? []), l])
    const lastDate = [...byDate.keys()].sort().reverse().find(d => trainedPlan({ logs: byDate.get(d) ?? [], own: ownOn(d) })) ?? null
    // THAT DAY'S "TRAIN ANYWAY" TOO (M1): a rest day trained on a borrowed session is that session, read as the card read it.
    const lastBorrowed = lastDate ? readBorrowedDay(id, lastDate) : null
    const lastCell = lastDate && !lastBorrowed ? trainingWeek.days.find(d => d.date === lastDate) : undefined
    const lastSession = !lastDate ? null
      : lastBorrowed ? planForDate(lastDate).find(d => d.day === lastBorrowed) ?? null
      : lastCell ? lastCell.session ?? null
      : sessionForDate({ date: lastDate, plan: planForDate(lastDate), moves: movesAround }).day
    const [effort, cardio, lastEffort, lastCardio] = await Promise.all([
      isToday ? readSessionEffortOrUnread(id, today) : Promise.resolve(null),
      isToday ? cardioOn(today) : Promise.resolve([] as CardioRow[]),
      lastDate ? readSessionEffortOrUnread(id, lastDate) : Promise.resolve(null),
      lastDate ? cardioOn(lastDate) : Promise.resolve([] as CardioRow[]),
    ])
    const week = shownPlan.find(m => m.week_number === openerWeek)
    // NEXT FROM THE SAME DATE AS TODAY (S7): past midnight the tab's today is yesterday, and "next" is after today's date.
    const next = nextSessionAfter({ date: today, plan: liveWeekDays, moves: movesAround, mesocycle: shownPlan, planCreatedAt: planCreatedAt ?? profile.created_at })
    const lastLogs = lastDate ? byDate.get(lastDate) ?? [] : []
    const ownToday = ownOn(today)
    const ownLast = lastDate ? ownOn(lastDate) : []
    const dateWords = (date: string) => `${weekdayLong(date)} ${dayAndMonth(date)}`
    return buildSessionReview({
      today: isToday ? {
        when: activeSession.dayName,
        session: todaySession,
        cell: borrowed ? null : cell ?? null,
        borrowedFrom: borrowed,
        logs: activeSession.logs,
        own: ownToday,
        status: activeSession.status,
        startedAtIso: activeSession.startedAtIso,
        card: readSessionSummary(id, today),
        ...bestsSplit(today, activeSession.logs, ownToday),
        shownRows: cardRows,
        effort,
        cardio,
      } : null,
      phase: week ? { label: week.phase_label ?? null, focus: week.phase_focus ?? null, deload: !!week.is_deload, calibration: !!week.isCalibrationWeek } : null,
      last: lastDate ? {
        when: dateWords(lastDate),
        session: lastSession,
        cell: lastCell ?? null,
        borrowedFrom: lastBorrowed,
        logs: lastLogs,
        own: ownLast,
        status: 'past',
        startedAtIso: null,
        card: null,
        ...bestsSplit(lastDate, lastLogs, ownLast),
        effort: lastEffort,
        cardio: lastCardio,
      } : null,
      next: next ? { dayName: next.dayName, focus: next.focus, isTomorrow: next.isTomorrow, lifts: next.lifts } : null,
      recentUnread: recentLogsStateRef.current === 'read' ? null : recentLogsStateRef.current,
      sports: profile.concurrent_activities ?? [],
      todayName: dayNameOf(today),
      tomorrowName: dayNameOf(addDays(today, 1)),
    })
  }

  const readAwareness = async (today: string, cardRows: Promise<Exercise[] | null> = Promise.resolve(null)): Promise<Record<string, string | null>> => {
    const or = (t: string) => t || null
    const id = profile.id
    if (!id) return {}
    const warm = normalizeWarmup(todayResolved.day?.warmup)
    const warmupNames = warm ? [...warm.general, ...warm.mobility].map(i => i.name) : []
    const tight = activeSession.tightAreas ?? []
    const offers = await readWatchOffers(id, today).catch(() => [])
    return {
      lift_feel: or(buildCoachLiftFeel(recentLogsRef.current)),
      setup_answers: or(buildCoachSetupAnswers(profile, today)),
      own_workouts: or(buildCoachOwnWorkouts({ workouts: loadOwnWorkouts(id), plans: ownPlans(id), today, scores: circuitScores(id) })),
      watch_waiting: or(buildCoachWatchWaiting(offers, today)),
      // TODAY'S READINESS CHECK-IN (readiness-record.ts): his answers and what came of them, or nothing.
      readiness_today: or(readiness?.coachLine() ?? ''),
      // THE APP'S NEXT DAYS (days-around.ts, phase 2): today and the next three, with heavy legs, his hard classes and any
      // clash, from the plan's own hard-day readers; each date's session as the screens resolve it (moves included).
      days_around: or(await import('@/lib/days-around').then(m => m.buildDaysAround([0, 1, 2, 3].map(i => {
        const date = addDays(today, i)
        const own = planDaysForDate(date, activeSession.date, liveWeekDays, shownPlan, planCreatedAt ?? profile.created_at)
        const week = shownPlan.find(w => w.week_number === own.week)
        // A day swapped for something else holds that, not the session it replaced (22 Dec 2026).
        const cell = trainingWeek.days.find(d => d.date === date && d.state === 'swapped')
        return { date, weekday: dayNameOf(date), day: cell ? null : sessionForDate({ date, plan: own.days, moves: movesAround }).day, deload: !!week?.is_deload,
          ...(cell ? { instead: `${cell.swappedLine ?? cell.swappedForActivity ?? 'something else'}${cell.swapLogged ? ', done' : ', still to do'} (in place of the plan's session)` } : {}) }
      }), profile.concurrent_activities)).catch(() => DAYS_AROUND_UNREAD)),
      tightness_today: or(buildCoachTightness(tight, tightnessWarmup(tight, profile.injuries ?? [], warmupNames, isPregnant(profile)))),
      // TODAY'S SESSION AS DONE (his live report 4 Dec 2026, "Rate todays completed workout"): planned against done, swaps,
      // extras, time, his 1-10, the phase, the session still to do and what comes next, from the screens' readers.
      // A THROW IS SAID (S4): one line, never a silent missing block.
      session_review: or(await readSessionReview(id, today, await cardRows).catch(() => SESSION_FACTS_UNREAD)),
      // WHAT EACH OF TODAY'S MEALS IS (his own, cooked for him, eating out, freestyle): Builder D's block, App's chosenMeals.
      // An unreadable eaten log sends no markers rather than markers built on "nothing eaten" (the lead's review, NICE).
      meal_markers: chosenMeals ? await eatenTodayOrNull().then(eaten => (eaten ? or(buildCoachMealMarkers(chosenMeals, eaten)) : null)) : null,
    }
  }

  const readTurnFacts = async (): Promise<{ eatenByDay: string | null; weekReview: ReturnType<typeof buildCoachWeekReview> | null; patterns: string[]; awareness?: Record<string, string | null>; liveLoads?: LiveLoadFacts | null; cardRows?: Exercise[] | null }> => {
    // THIS TURN'S EATEN LOG, read now rather than from a copy loaded earlier, so
    // a meal logged on Nutrition a moment ago is in it (H26).
    const eatenToday = getLocalDateString(getAppNow(profile.id))
    if (!profile.id) return { eatenByDay: null, weekReview: null, patterns: [] }
    // TODAY'S CARD ROWS, started with the other reads and awaited within their own budget (S1).
    const cardRows = readTodaysCardRows(eatenToday).catch(() => null)
    const [todayEaten, weekEaten, reviewWeeks] = await Promise.all([
      getEatenByDate(profile.id, eatenWindow(eatenToday)).catch(() => null),
      // THE WEEK'S AVERAGE (slice 4d), the same line Nutrition's Week view shows, on the end of the eaten summary so the
      // coach reads it without a new field: a day over is not a failure if the week lands, and nothing is cut to make up.
      macros ? getEatenByDate(profile.id, finishedDaysThisWeek(eatenToday)).catch(() => null) : Promise.resolve(null),
      // THE WEEK AS THE SCREENS COUNT IT (run 7, M50): this week and last, Monday to Sunday, each day in the
      // strip's own words, with that day's logged meals, read now for this turn.
      readTrainingWeeks(profile.id, eatenToday, liveWeekDays, shownPlan, planCreatedAt ?? profile.created_at, trainingWeek.moves).catch(() => null),
    ])
    const eatenSummary = buildCoachEatenSummary(todayEaten, eatenToday)
    const weekAvg = eatenSummary != null && weekEaten && macros ? weeklyAverage(weekEaten, eatenToday, macros) : null
    const eatenByDay = eatenSummary != null && weekAvg ? `${eatenSummary}\n${weeklyAverageLine(weekAvg)}` : eatenSummary
    const weekReview = reviewWeeks
      ? buildCoachWeekReview(reviewWeeks, await getEatenByDate(profile.id, weekReviewDates(reviewWeeks.lastWeek, eatenToday)).catch(() => null), eatenToday)
      : null
    // PATTERNS THE APP SEES (17 Nov 2026): a stuck lift, low protein on his last three logged days, "Too hard" piling up.
    // A STUCK LIFT IS READ FOR WHAT IT IS AND WHAT THE APP CAN DO (Builder E15, progression-options.ts): a deload week is
    // not a plateau, and the coach is given the app's real options by tool, never room to invent a scheme.
    const stuckReads = stuckLiftReads({
      sets: recentLogsRef.current, prescribed: prescriptionLookup(planForDate), today: eatenToday,
      weekKind: weekKindOf(shownPlan.find(m => m.week_number === openerWeek)),
      mainLift: name => liveWeekDays.some(d => d.exercises.some(e => e.name === name && e.tier === 'tier_1_primary')),
      lifter: lifterContextOf(profile),
      cardGoal: name => liveLoadsRef.current?.goals?.get(name),
    })
    const patterns = coachPatternLines({
      progression: stuckReads.map(progressionFactLine),
      stuck: stuckLifts(recentLogsRef.current, 3, prescriptionLookup(planForDate)),
      protein: macros ? lowProtein(todayEaten, eatenToday, macros.protein) : null,
      proteinTargetG: macros?.protein ?? 0,
      tooHard: tirednessBuilding(recentLogsRef.current, eatenToday),
    })
    // NEVER WAITED ON (the lead's review of round 7, S2 and the moved-edit blocker): the card's weights are read in the
    // background (liveLoadsRef, below) and a message takes whatever is in hand, so a slow read costs no message a
    // second. Nothing read yet means the coach is sent the plan's own sources.
    return { eatenByDay, weekReview, patterns, awareness: await readAwareness(eatenToday, cardRows).catch(() => ({})), liveLoads: liveLoadsRef.current, cardRows: await cardRows }
  }

  /** Today's card's own sources (his log, a lift eased after weeks away), read with the card's function. */
  const readLiveLoads = async (): Promise<LiveLoadFacts | null> => {
    const todayDay = todayMovedFrom ? todayMovedFrom.dayName : activeSession.dayName
    const row = liveWeekDays.find(d => d.day === todayDay)
    if (!profile.id || !row) return null
    const { todaysCardWeights, readEasySteps, cardGoalReps } = await import('@/lib/todays-card-weights')
    const cardInput = { profileId: profile.id, today: activeSession.date, liveWeek: openerWeek, workout: row, liveWeekPlan: liveWeekDays, mesocycle: shownPlan, planCreatedAt: planCreatedAt ?? profile.created_at, currentWeek: shownPlan.find(m => m.week_number === openerWeek), profile: poolProfile, layoff: breakStatus }
    const w = await todaysCardWeights(cardInput)
    // The number his card names for each stuck lift, so the coach never works out another.
    const stuck = stuckLifts(recentLogsRef.current, 3, prescriptionLookup(planForDate)).map(s => s.name)
    const goals = stuck.length > 0 ? await cardGoalReps(cardInput, stuck).catch(() => undefined) : undefined
    return { ...liveLoadFactsFromCard(w, easesWeights(breakStatus), readEasySteps(profile.id, activeSession.date)), ...(goals ? { goals } : {}) }
  }
  // READ IN THE BACKGROUND, kept for the next message: when the chat opens, when today or the break status changes,
  // and again after each reply (the card may have moved: a set logged, a weight changed). A read that never answers
  // leaves the last good one in place.
  const liveLoadsRef = useRef<LiveLoadFacts | null>(null)
  const refreshLiveLoads = () => { readLiveLoads().then(f => { if (f) liveLoadsRef.current = f }).catch(() => {}) }
  useEffect(() => {
    liveLoadsRef.current = null
    refreshLiveLoads()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.id, activeSession.date, openerWeek, breakStatus.band, shownPlan])

  const callGemini = async (userMessage: string, placeholderId?: string, facts?: ReturnType<typeof readTurnFacts>, replyTo: ReplyRef | null = null, toolRefused: { tool: string; args: Record<string, unknown>; why: string } | null = null): Promise<ChatApiResponse> => {
    // Fix #4: Only send conversation turns (last 20), context goes separately as system prompt
    // EVERY TURN SAYS WHEN IT WAS SAID — see stampTurnTime. History is
    // restored with no date filter, so this morning's conversation is replayed
    // into this evening's; undated, the coach's own 8am "this morning" reads
    // as the sentence immediately before this one.
    const historyNow = getAppNow(profile.id)
    // ...AND HOW IT ENDED (H22.1). A card's lead is "Want me to …?" for ever,
    // and a refusal is an ordinary sentence, so yesterday's closed request
    // read as an open one. The outcome goes on first, the time around it.
    const stampTurn = (m: ChatMessage) => stampTurnTime(m.role === 'assistant' ? stampTurnOutcome(m.content, turnOutcomeOf(m)) : m.content, m.created_at, historyNow)
    const sendable = messages.filter(m => m.status === 'complete' || m.status === undefined)
    // A REPLY (22 Nov 2026): the turn he is answering is marked where it sits, or put back at the start when it is
    // older than what is sent. Never pasted into his own words (chat-reply.ts).
    const history = historyWithReply(
      sendable,
      // The first row is the seeded greeting and is left out, UNLESS it carries buttons or is an unprompted message (the
      // lead's review, 4 Dec 2026): then it is the question his tap answers ("A bit tired" with nothing before it).
      sendable.slice(sendable[0]?.role === 'assistant' && ((sendable[0].quickReplies?.length ?? 0) > 0 || !!sendable[0].reminder) ? 0 : 1).slice(-PAGE_SIZE).map(m => ({ source: m, turn: { role: m.role, content: stampTurn(m) } })),
      replyTo,
      PAGE_SIZE,
      stampTurn,
    )

    const { eatenByDay, weekReview, patterns, awareness, liveLoads, cardRows } = await (facts ?? readTurnFacts())
    // ...and read again for the NEXT message, in the background (a set may have been logged since).
    refreshLiveLoads()

    const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-gemini`
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 45000)
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: userMessage,
        history,
        context: buildContext(eatenByDay, weekReview, patterns, awareness ?? {}, liveLoads ?? null, cardRows ?? null),
        // THE ROW THIS REPLY GOES IN (6 Nov 2026): the coach's server saves the
        // reply there itself and texts her phone if she has left the app, so a
        // reply is never lost to a closed page. It writes only into this row.
        placeholder_id: placeholderId ?? null,
        ...(toolRefused ? { tool_refused: toolRefused } : {}),
        // THE PHOTO, ONCE (his "Read it, then discard"): not saved anywhere; the server reads it for this turn only.
        ...(sendingPhotoRef.current ? { image: sendingPhotoRef.current } : {}),
      }),
      signal: controller.signal,
    })
    sendingPhotoRef.current = null
    clearTimeout(timeout)

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}))
      const errorType = errData.error_type || 'unknown'
      const userMsg = errData.user_message || ''
      if (errorType === 'ai_upstream') {
        throw { message: 'The AI service is temporarily unavailable.', retryable: true, userInput: userMsg }
      }
      if (errorType === 'content_filter') {
        return { reply: errData.reply || 'That triggered a content filter. Try rephrasing.', action: undefined }
      }
      // NEVER THE SERVER'S OWN ERROR TEXT (1 Nov 2026, whole-app test #16): `error` is written for a log, and a
      // crash put "Cannot read properties of undefined" in her chat. It goes to the console; she gets a sentence.
      console.error('chat: the coach returned', response.status, errData.error ?? '(no error text)')
      throw { message: COACH_ERROR_LINE, retryable: true, userInput: userMsg }
    }

    const data = await response.json()
    // A HEALTH OR EATING-VERY-LITTLE TURN QUIETS THE FAT-LOSS TREE FOR 48 HOURS (fat-loss-quiet.ts): the server marks the
    // turn, this phone keeps the quiet and sends it with every turn while it runs; Nutrition's offer goes at once.
    if (data && data.fatLossQuiet === true && profile.id) startFatLossQuiet(profile.id, Date.now())
    // An EMPTY string is a legitimate reply — log_workout returns "" on
    // purpose (D1: the client's own client-authored copy replaces it once
    // it decides RECEIPT vs CLARIFICATION). Only a missing/non-string reply
    // is malformed; the old `!data.reply` truthiness check rejected "" and
    // fell back to the local canned response, silently skipping the whole
    // logWorkout payload — caught in browser verification.
    if (typeof data.reply !== 'string') {
      throw new Error('Invalid response from AI')
    }
    return {
      reply: data.reply, answer_first: data.answer_first === true, action: data.action, proposal: data.proposal, receipt: data.receipt, offer: data.offer, logWorkout: data.logWorkout,
      // Bug fix: memoryIntent was validated server-side (M1-M5) and read by
      // processResponse below, but never actually threaded through here —
      // every memory save silently fell through to the offer/action path
      // instead. groceryIntent follows the identical shape.
      memoryIntent: data.memoryIntent, groceryIntent: data.groceryIntent, waterIntent: data.waterIntent,
      feelIntent: data.feelIntent,
    }
  }

  // Helper: persist user message to Supabase (fire-and-forget). The message
  // is already showing on screen from local state, so a failed insert here
  // is invisible in the moment -- it only surfaces later, as a message that
  // vanishes from the transcript on the next reload. Logged so a genuine
  // pattern (an RLS policy, a network run of bad luck) is traceable instead
  // of silent, same convention as onMealSwapApplied's pool re-read.
  const persistUserMessage = (text: string, sent: { id?: string; replyTo?: ReplyRef | null } = {}) => {
    if (!profile.id) return
    // Whatever he sends answers the coach's newest unprompted message of the last 12 hours (measurement, slice 1).
    void markMomentAnswered(profile.id, 'replied', null, getAppNow(profile.id).getTime())
    supabase.from('chat_messages').insert({
      // THE ID THE SCREEN ALREADY SHOWS, and a reply's quote with it (22 Nov 2026, chat-reply.ts), so a reply to this
      // message finds it, and the quote still reads after a reload.
      ...(sent.id ? { id: sent.id } : {}),
      profile_id: profile.id,
      role: 'user',
      content: text,
      status: 'complete',
      ...(sent.replyTo ? { action_data: replyActionData(sent.replyTo) } : {}),
    }).then(({ error }) => {
      if (error) console.error('persistUserMessage: insert failed -- this message will not survive a reload', error)
    })
  }

  // Helper: insert placeholder for assistant response, returns its DB id
  const insertPlaceholder = async (): Promise<string | undefined> => {
    if (!profile.id) return undefined
    const { data } = await supabase
      .from('chat_messages')
      .insert({
        profile_id: profile.id,
        role: 'assistant',
        content: '',
        status: 'pending',
      })
      .select('id')
      .maybeSingle()
    return data?.id
  }

  // Helper: update placeholder row with final content. If this fails the
  // placeholder row is stuck at status 'pending' with empty content forever
  // -- a ghost "..." message that reappears every reload, because nothing
  // else ever revisits this row. Logged for the same reason as above.
  const finalizePlaceholder = (placeholderId: string | undefined, content: string, status: 'complete' | 'failed', action?: PlanAction, lesson: string | null = null) => {
    if (!placeholderId || !profile.id) return
    supabase.from('chat_messages').update({
      content,
      status,
      // A lesson taught in this message is recorded on it (coach-lessons.ts).
      action_data: actionDataWithLesson(action, lesson),
    }).eq('id', placeholderId).then(({ error }) => {
      if (error) console.error('finalizePlaceholder: update failed -- this placeholder will show as stuck pending on reload', error)
    })
  }

  /** Client-authored copy for a proposal turn — D1 means the model's own text for this turn is never rendered, only this. */
  const describeProposalClientSide = (pendingAction: ChatPendingActionView): string => {
    // THE COACH'S OWN SENTENCE, when the builder wrote one. Ashley, 8 Sep 2026,
    // on a move card under "Want me to move that session?": "it doesnt give me
    // any sort of message it just gives a straight up swap confirmation." The
    // builder that resolved the day is the only code that knows it, so it
    // writes the line; everything below is the fallback for kinds without one.
    // Still client-authored (D1): the model never writes this bubble.
    if (pendingAction.diff.lead) return pendingAction.diff.lead
    const rows = pendingAction.diff.rows
    if (rows.length === 0) return "Here's a change I can make:"
    if (pendingAction.kind === 'propose_injury_recovered') return "Here's the injury update:"
    // Not "swap X for Y" — nothing is being replaced, and the default
    // headline below would read the slot name as the thing being lost.
    if (pendingAction.kind === 'propose_meal_addition') return `I can add **${rows[0].after}** to your ${rows[0].before}:`
    // The inverse promise of the addition headline: their food, their
    // amounts, and the day bends around it rather than the other way.
    // A MEAL COOKED FOR HIM (11 Nov 2026): the amounts are the coach's ordinary portions, never "as you have it".
    if (pendingAction.kind === 'propose_custom_meal' && /cooked for you$/.test(rows[0].field)) return `Here's my estimate of **${rows[0].after}**:`
    if (pendingAction.kind === 'propose_custom_meal') return `Here's **${rows[0].after}**, exactly as you have it:`
    if (pendingAction.kind === 'propose_meal_food_add') return `I can add **${rows[0].after}** to your ${rows[0].before}, at the amount you said:`
    // CHANGING ONE FOOD, THREE WAYS. Each names the food and nothing else —
    // what it costs is on the rows underneath, in the app's own numbers, and
    // saying it twice in different words is how the two come to disagree.
    if (pendingAction.kind === 'propose_meal_food_remove') return `I can take **${rows[0].before}** out — here's what goes with it:`
    if (pendingAction.kind === 'propose_meal_food_replace') return `I can put **${rows[0].after}** in place of ${rows[0].before}:`
    if (pendingAction.kind === 'propose_meal_food_resize') return `I can make that **${rows[0].after}**:`
    // Asks; never announces. The write happens on the tap, so the wording has
    // to be a question right up until it does.
    if (pendingAction.kind === 'propose_meal_log') return `Log this to your ${rows[0].field}?`
    // The rationale IS the offer here ("that's all five I've got — want me to
    // find new ones?"), so repeating a headline above it would say it twice.
    if (pendingAction.kind === 'propose_meal_pool_refresh') return pendingAction.diff.rationale ?? 'Want me to find you some new options?'
    if (pendingAction.kind === 'propose_injury_adaptation' || pendingAction.kind === 'propose_injury_as_lasting' || pendingAction.kind === 'propose_equipment_adaptation') {
      const count = rows.length
      return `I can adjust ${count} exercise${count === 1 ? '' : 's'} across your plan:`
    }
    if (pendingAction.kind === 'propose_volume_change') return "Here's the change to that session:"
    if (pendingAction.kind === 'propose_cardio_session') return "Here's that session on your plan:"
    if (pendingAction.kind === 'propose_session_shorten') return "Here's that session cut down to fit:"
    if (pendingAction.kind === 'propose_session_rebuild') return "Here's a different session, with your main lift kept:"
    if (pendingAction.kind === 'propose_session_kind_today') return "Here's today as a different kind of session:"
    if (pendingAction.kind === 'propose_schedule_change') return "Here's the new week:"
    if (pendingAction.kind === 'propose_session_length') return "Here's your plan at the new session length:"
    if (pendingAction.kind === 'propose_running_goal') return "Here's your week with running in it:"
    if (pendingAction.kind === 'propose_style_change') return "Here's your plan in the new style:"
    if (pendingAction.kind === 'propose_goal_change') return "Here's your plan and your food for the new goal:"
    if (pendingAction.kind === 'propose_concurrent_activity') return "Here's the week built around it:"
    if (pendingAction.kind === 'propose_rest_day') return 'Want me to mark that as a rest day?'
    if (pendingAction.kind === 'propose_train_today') return 'Want me to put that session on today?'
    if (pendingAction.kind === 'propose_own_workout') return 'Want me to set it up?'
    if (pendingAction.kind === 'propose_lift_effort') return 'Want me to note that?'
    if (pendingAction.kind === 'propose_missed_session') return 'Want me to mark that session as missed?'
    if (pendingAction.kind === 'propose_session_activity_swap') return 'Want me to swap that day over?'
    if (pendingAction.kind === 'propose_circuit_log') return 'Want me to log this workout?'
    if (pendingAction.kind === 'propose_circuit_score') return 'Want me to save this score?'
    if (pendingAction.kind === 'propose_cardio_log') return 'Want me to log that?'
    if (pendingAction.kind === 'propose_eating_out') return 'Want me to mark that meal as eating out?'
    if (pendingAction.kind === 'propose_fat_loss_change') return 'Want me to make that change?'
    if (pendingAction.kind === 'propose_session_move') return 'Want me to move that session?'
    const intentVerb = INTENT_PROPOSAL_VERB[pendingAction.kind]
    if (intentVerb) return `Want me to ${intentVerb} **${rows[0].after}**?`
    const headline = rows[0]
    return `I can swap **${headline.before}** for **${headline.after}**:`
  }


  /**
   * VISION-ARCHITECTURE.md §2.4 — builds propose_exercise_swap's diff
   * CLIENT-side (the server only validated + classified via D2 and sent
   * raw args back; recomputing a load preview needs mesocycle-edit.ts,
   * which doesn't exist in the edge function's module graph). Returns null
   * on anything that doesn't resolve against the LIVE plan — that's an
   * honest "I can't propose this" rather than a card with fabricated
   * before/after values.
   *
   * The load preview is deliberately a note, not a number: precisely
   * mirroring recomputeLoad's logged-history-then-prescribeLoad
   * composition here would duplicate real logic (progression-engine
   * lookups, isMainLiftSlot's private heuristic) for a value that gets
   * superseded the instant the swap actually executes anyway (C8's
   * executeExerciseSwap already calls the real recomputeLoad at confirm
   * time) — showing an approximate number pre-confirm risks being wrong
   * in a way "recomputed when applied" never is.
   */
  /**
   * @returns the built proposal, or a REASON it could not be built.
   *
   * Reasons, not null. This used to return null from five different places —
   * no day argument, no such day, no such exercise, no such replacement, no
   * mesocycle — and every one of them surfaced as the single sentence "I
   * couldn't find that on your current plan", which is the message Ashley kept
   * getting for exercises that were plainly on it (8 Sep 2026). Resolution now
   * lives in swap-target.ts, tolerantly, and what comes back says which part
   * did not resolve.
   */
  /**
   * THE LAST DAY AN EXERCISE CHANGE REACHES, for the hard stops' from-28-weeks rules (the lead's review, 28 Nov 2026):
   * just today's session, the end of this plan week; the whole block, its last day (the plan's last day when it is the
   * last block). Read like generation, which judges a block at its last week.
   */
  const editReachesUntil = (scope: SwapScope, weekNumber: number = activeSession.liveWeek): string => {
    // A day-only change reaches a day of the next seven at most (the days the chat edits), so a week ahead covers it.
    if (scope !== 'permanent') return addDays(activeSession.date, 6)
    // THE BLOCK'S OWN LAST DAY, from the one function A's sheets ask (block-swap-until.ts), so card and screen agree,
    // and the block of the WEEK THE EDIT IS IN (the lead's review M2): a Whole-block change for next week's day in the
    // next block is held to that block's end, as the screen's sheets are (eref.weekNumber).
    return lastDayOfBlock(mesocycle, weekNumber, planCreatedAt ?? profile.created_at)
  }

  const buildExerciseSwapProposal = async (rawArgs: Record<string, unknown>, userSaid = ''): Promise<{
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: ExerciseSwapPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
    advice: EditAdvice
  } | { ok: false; reason: string }> => {
    const dayArg = String(rawArgs.day ?? '')
    const oldItem = String(rawArgs.old_item ?? '')
    const newItem = String(rawArgs.new_item ?? '')
    if (mesocycle.length === 0) return { ok: false, reason: NOT_LOADED_YET }
    if (!oldItem) return { ok: false, reason: whichOne('exercise', 'change') }
    if (!newItem) return { ok: false, reason: `What would you like instead of ${oldItem}?` }

    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return { ok: false, reason: WEEK_NOT_LOADED }

    // An absent day means TODAY. "Swap this exercise" names no day at all, and
    // demanding one was the commonest way into the dead end.
    let on = editDayFor(dayArg, week)
    let target = on.ok ? resolveExerciseOnSession({ exerciseArg: oldItem, sayDay: on.sayDay, planDayName: on.day.day, exercises: on.day.exercises }) : null
    // THE NEXT TIME THE LIFT COMES ROUND (his device check, 29 Nov 2026): "swap my squats" said on a rest day answered
    // "I couldn't find Sunday on your plan". When he named no other day and today has no such lift, the swap goes to the
    // next day in the coming week that holds it, and the card says which, with its date. "Which day?" only when no day
    // ahead holds it.
    let aheadOn: string | null = null
    // Only when the lift is MISSING today (the lead's review of round 6, SHOULD 5): a name that fits two of today's lifts,
    // or a near-copy of one, is asked about today ("which one?"), never answered on another day.
    const later = nextTimeForLift(dayArg, oldItem, week, on, target)
    if (later) {
      if (later.refusal) return { ok: false, reason: later.refusal }
      const next = later.next
      if (next) {
        on = next.on
        target = { ok: true, dayName: next.on.day.day, exIndex: next.exIndex, exerciseName: next.on.day.exercises[next.exIndex].name }
        aheadOn = dayAndDate(next.on.ref.date)
      } else if (!on.ok) {
        return { ok: false, reason: `${oldItem} isn't on today or the next week of your plan. Which day did you mean?` }
      }
    }
    if (!on.ok) return on
    if (!target || !target.ok) return { ok: false, reason: target ? target.message : whichOne('exercise', 'change') }
    const day = on.day

    const exIndex = target.exIndex
    const oldEx = day.exercises[exIndex]

    // The REPLACEMENT gets the same tolerance: "Lateral Raise" for "Lateral
    // Raises" was a dead end too. resolveExerciseName is the resolver the set
    // parser already uses, so the chat means the same thing by a name however
    // it arrives.
    await ensureNearCopies()
    const newResolved = resolveExerciseName(newItem, day.exercises.map(e => e.name))
    const coachEntry = newResolved.resolution === 'resolved' ? getExerciseEntry(newResolved.exerciseName) : undefined
    // WHEN SHE NAMED NOTHING, THE SWAP LIST CHOOSES (coach exam, 7 Nov 2026): a pick the list does not hold (kit she
    // lacks, an injury, her avoid list) or an unloaded one for a loaded lift becomes the list's first. Her own
    // named choice is never touched.
    const pick = coachEntry
      ? coachSwapPick({ picked: coachEntry.name, outgoing: oldEx.name, userSaid, profile: poolIn(on.weekNumber), exclusions: exerciseExclusions, soft: compileSoftExercisePreferences(memoryFacts), dayPatterns: dayLiftPatterns(day.exercises.map(e => e.name)) })
      : null
    const newEntry = pick ? getExerciseEntry(pick.name) : undefined
    // A name the catalogue does not have is ANSWERED (runs 7-10, H33): the nearest names and the alternatives his
    // kit and injuries allow, each a tap, and a tap to change the kit. Never "try another name".
    if (!newEntry) {
      return { ok: false, reason: swapNameFallback({ typed: newItem, oldExercise: oldEx.name, resolution: newResolved, profile: poolIn(on.weekNumber), exclusions: exerciseExclusions, dayPatterns: dayLiftPatterns(day.exercises.map(e => e.name)) }).text }
    }
    // A NEAR-COPY HE NAMES GOES IN, WITH A NOTE (his ruling 28 Nov 2026, "Yes, with a note"; it reverses 3 Nov's
    // "Searchable, log-only" for swapping): priced from the lift it is a version of, the card naming the plan's own
    // choice (nearCopyNote, the screen's own sentence). The hard stops below still apply to it.
    const copyNote = nearCopyNote(newEntry)
    // SWAP FOR ANYTHING, WITH THE WHY (advise-then-allow fix 17, 28 Nov 2026): his own named choice is no longer held
    // to the generator's pool. The hard stops stay stops, by the same lookup the coach's add uses: a move his injuries
    // list rules out, the pregnancy rules, his never-again list. Outside his kit, style or level it is said on the card.
    // The card offers both scopes, so it is judged at the farther one; confirm judges the one he tapped.
    const stop = swapHardStop(newEntry, poolProfile, exerciseExclusions, editReachesUntil('permanent', on.weekNumber))
    if (stop) return { ok: false, reason: stop }
    const fitWarnings = swapFitWarnings(newEntry, poolProfile, exerciseExclusions)
    // Only about a replacement HE chose: when the swap list's first stood in for the coach's pick, he chose nothing.
    const patternNote = !pick || pick.replaced || !replacementNamed(userSaid, newEntry.name, oldEx.name) ? null : swapPatternAdvice(oldEx.name, newEntry.name, on.sayDay)

    const scope: SwapScope = rawArgs.scope === 'permanent' ? 'permanent' : 'today'
    const payload: ExerciseSwapPayload = {
      weekNumber: on.weekNumber,
      dayName: day.day,
      sayDay: on.sayDay,
      ...(on.ref.date !== activeSession.date ? { date: on.ref.date } : {}),
      exIndex,
      oldExerciseName: oldEx.name,
      newExerciseName: newEntry.name,
      scope,
    }

    // WHAT IT COSTS THE WEEK, BEFORE THE TAP — added 14 Sep 2026 on Ashley's
    // go-ahead, closing the one surface CLAUDE.md named as still silent.
    //
    // THE TRIAL IS THE SOURCE, and it is the same call confirm makes. Deriving
    // a balance cost from the old and new exercise without running it would be
    // a second implementation of what the settle tail does, and a card that
    // disagrees with what confirm produces is worse than a card that says
    // nothing — which is exactly why this was left silent rather than guessed.
    //
    // AWAITING IS WHY THIS IS NOW POSSIBLE. The old note said the builder was
    // synchronous and a faithful trial needs the async load recompute. Both
    // true; what did not follow is that the card had to stay quiet. The one
    // dispatch site is already async and already awaits two sibling builders.
    //
    // THE TRIAL IS READ, NEVER SAVED. It produces a whole mesocycle and two
    // sentences are taken off it. The payload stays the swap's DESCRIPTION;
    // confirm does the real work against the live plan.
    const trial = await swapExerciseInMesocycle({
      mesocycle, profile, currentWeekNumber: on.weekNumber,
      dayName: day.day, exIndex, newExercise: newEntry, scope, planCreatedAt: planCreatedAt ?? profile.created_at,
    })
    const impact = describeEditImpact(
      on.week, trial.find(w => w.week_number === on.weekNumber), day.day,
    )
    // WHAT THE INCOMING LIFT IS PRESCRIBED, READ OFF THE TRIAL (device test B1): the card said "Sets × reps: 3×10
    // unchanged" while the swap wrote the incoming lift's own reps. A change is a row; only a real match is unchanged.
    const incoming = trial.find(w => w.week_number === on.weekNumber)?.days.find(d => d.day === day.day)?.exercises[exIndex]
    const oldDose = `${oldEx.sets}×${oldEx.reps}`
    const dose = incoming ? `${incoming.sets}×${incoming.reps}` : oldDose
    // WHAT IT COSTS THE GOAL, off the same trial. describeEditImpact says what
    // the WEEK's balance did; this says what the person's training loses.
    const advice = adviseEdit({
      profile, before: mesocycle, after: trial, weekNumber: on.weekNumber,
      dayName: day.day, kind: 'swap', scope, exerciseName: oldEx.name, newExerciseName: newEntry.name,
      exclusions: exerciseExclusions,
    }, {
      kind: 'swap',
      exerciseName: oldEx.name,
      // The tool has always accepted a `reason` and nothing ever asked for
      // one. A blank string counts as absent — a model that fills the field
      // with nothing has told us nothing.
      reasonGiven: typeof rawArgs.reason === 'string' && rawArgs.reason.trim().length > 0,
    })

    return {
      ok: true,
      advice,
      scopeKey: `${profile.id}:propose_exercise_swap:${day.day}:${exIndex}:${on.weekNumber}`,
      preconditions: { day: day.day, exIndex, currentExerciseName: oldEx.name },
      payload,
      preImage: mesocycle,
      diff: {
        lead: aheadOn
          ? `${oldEx.name} is next on ${aheadOn}. Want me to swap it for **${newEntry.name}** there?`
          : ask(`swap **${oldEx.name}** for **${newEntry.name}**`),
        rows: [{ field: 'Exercise', before: oldEx.name, after: newEntry.name }],
        unchanged: [`${on.sayDay}'s other ${day.exercises.length - 1} exercise${day.exercises.length - 1 === 1 ? '' : 's'}`, ...(dose === oldDose ? [`Sets × reps: ${oldDose}`] : [])],
        implications: [
          // THE WEIGHT STAYS DEFERRED, and that part of the old note was right:
          // the trial's weights are real, but confirm re-runs against the live
          // plan, and quoting a number here that confirm could supersede is the
          // thing this card was correct to refuse.
          ...(patternNote ? [{ severity: 'warn' as const, text: patternNote }] : []),
          ...(copyNote ? [{ severity: 'info' as const, text: copyNote }] : []),
          ...fitWarnings.map(text => ({ severity: 'warn' as const, text })),
          // One change on the offer (the swap); a dose that moves with it is said beside it, never left "unchanged".
          ...(dose === oldDose ? [] : [{ severity: 'info' as const, text: `Sets × reps: ${oldDose} → ${dose} for ${newEntry.name}.` }]),
          { severity: 'info', text: 'Load recomputed for the new movement once you confirm.' },
          ...(impact.balancing ? [{ severity: 'info' as const, text: impact.balancing }] : []),
          ...(impact.cost ? [{ severity: 'warn' as const, text: impact.cost }] : []),
        ],
        // The coach's reason was about ITS pick; when the list's first replaced it, the card says why this one.
        rationale: pick?.replaced
          ? `First on your swap list for ${oldEx.name}: it fits your kit and injuries.`
          : typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        editable: [{ field: 'scope', options: ['today', 'permanent'], ...(justDayLabel(on.ref.date, activeSession.date) ? { labels: { today: justDayLabel(on.ref.date, activeSession.date)! } } : {}) }],
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_exercise_add's card — "add some face pulls on Thursday".
   *
   * THE MODEL NAMES A MOVEMENT; THIS RESOLVES IT, AND THAT IS THE SAFETY STEP.
   * `getConstrainedPool` is what applies equipment, injuries, style and skill,
   * so a name that is not in it — a hallucinated exercise, or a real one this
   * person is filtered out of — fails closed with a sentence rather than
   * entering the plan. The screen's sheet reaches the same pool for its ranked
   * list, so both surfaces answer "can I be prescribed this" identically.
   *
   * UNPRICED, DELIBERATELY. This builder is synchronous, like swap's, and for
   * the reason recorded there: previewing a weight that confirm supersedes
   * anyway would duplicate real logic to be approximately wrong.
   * `executeExerciseAdd` prices it for real. The two things the card DOES
   * state — the new length and the balance cost — do not read the weight, so
   * they are exact.
   */
  /**
   * Builds propose_exercise_dose's card (advise, then allow, item 12; his ruling 28 Nov 2026): one exercise's sets, reps
   * or weight, through the screen's own functions (exercise-dose.ts). The card is the trial: its numbers are what the
   * function wrote, its notes are the function's advice, and a refusal (a hard stop) is said in words, never a card.
   * Judged at the farther scope the card offers (the whole block), as a swap is; confirm re-runs at the one tapped.
   */
  const buildExerciseDoseProposal = async (rawArgs: Record<string, unknown>, userSaid = ''): Promise<{
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: ExerciseDosePayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string }> => {
    const item = String(rawArgs.exercise ?? '').trim()
    if (mesocycle.length === 0) return { ok: false, reason: NOT_LOADED_YET }
    if (!item) return { ok: false, reason: whichOne('exercise', 'change') }
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return { ok: false, reason: WEEK_NOT_LOADED }
    const dayArg = String(rawArgs.day ?? '')
    let on = editDayFor(dayArg, week)
    let target = on.ok ? resolveExerciseOnSession({ exerciseArg: item, sayDay: on.sayDay, planDayName: on.day.day, exercises: on.day.exercises }) : null
    // THE NEXT TIME THE LIFT COMES ROUND, as a swap finds it (23 Dec 2026, "Drop it to 97.5kg" tapped under the coach's own
    // message on a day without that lift, or once its sets were in): no other day named, so the next session holding it.
    // More sets or other reps once today's are in is still today's: only a new weight moves on.
    const later = nextTimeForLift(dayArg, item, week, on, target)
    const movesOn = !!later && (!later.done || (rawArgs.weight_kg != null && rawArgs.sets == null && rawArgs.reps == null))
    if (movesOn && later!.refusal) return { ok: false, reason: later!.refusal }
    const next = movesOn ? later!.next : null
    if (next) {
      on = next.on
      target = { ok: true, dayName: next.on.day.day, exIndex: next.exIndex, exerciseName: next.on.day.exercises[next.exIndex].name }
    }
    if (!on.ok) return on
    if (!target || !target.ok) return { ok: false, reason: target ? target.message : whichOne('exercise', 'change') }
    const day = on.day
    const ex = day.exercises[target.exIndex]
    const { readRepRange } = await import('@/lib/exercise-dose')
    const setsArg = Number(rawArgs.sets)
    const sets = Number.isFinite(setsArg) && setsArg > 0 ? Math.round(setsArg) : undefined
    const reps = typeof rawArgs.reps === 'string' || typeof rawArgs.reps === 'number' ? readRepRange(String(rawArgs.reps)) : null
    if ((typeof rawArgs.reps === 'string' || typeof rawArgs.reps === 'number') && !reps) return { ok: false, reason: `How many reps for ${ex.name}: a number, or a range like 8-10?` }
    const kgArg = Number(rawArgs.weight_kg)
    const kg = Number.isFinite(kgArg) && kgArg > 0 ? kgArg : undefined
    // NO NUMBER, THE SAME RULE AS THE COACH'S SERVER (dose-ask.ts; exam run of 3 Dec 2026): pain is triaged first;
    // otherwise the lift's own source, then what he lifted. Never a card with nothing to set.
    // PAIN ALWAYS WINS, numbers or not (the lead's re-check): which kind first, nothing changed.
    const route = doseNoNumberRoute(rawArgs, userSaid)
    if (route === 'triage') return { ok: false, reason: PAIN_TRIAGE_QUESTION }
    if (sets == null && !reps && kg == null) {
      // His words hold a number the coach did not send: ask for exactly what he wants, never his history.
      if (route === 'card') return { ok: false, reason: `What would you like for ${ex.name}: more or fewer sets, different reps, or another weight?` }
      const source = coachLoadSourceWords(coachLoadSourceKey(ex, !!on.week.isCalibrationWeek), ex)
      return { ok: false, reason: `${ex.name}'s weight is ${source}. What have you been lifting on it, and for how many reps?` }
    }
    // ONLY NUMBERS HE SAID (the lead's review SHOULD 5; the evidence rule in code, not only the prompt): a number the
    // coach sends that his message does not hold is asked about, never written.
    const saidNumber = (n: number) => numberInHisWords(n, userSaid)
    const unsaid = [...(sets != null ? [sets] : []), ...(reps ? [reps.low, reps.high] : []), ...(kg != null ? [kg] : [])].filter(n => !saidNumber(n))
    if (unsaid.length > 0) return { ok: false, reason: `What numbers do you want for ${ex.name}? Tell me the sets, reps or weight and I'll set exactly those.` }
    // NO SCOPE SAID: Just today, as a swap (SHOULD 8); the card still offers the whole block.
    const scope: SwapScope = rawArgs.scope === 'permanent' ? 'permanent' : 'today'
    // THE NUMBER HIS CARD SHOWS (the lead's review; A's todaysCardWeights, the one the Exercise row draws with): on
    // today, after progression and a break's easing; on another day, the plan's.
    let fromKg = ex.suggested_load_kg ?? undefined
    let easedNote: string | null = null
    if (on.ref.date === activeSession.date && kg != null) {
      const { todaysCardWeights, liveRowExercise } = await import('@/lib/todays-card-weights')
      const w = await todaysCardWeights({ profileId: profile.id, today: activeSession.date, liveWeek: on.weekNumber, workout: day, liveWeekPlan: on.week.days, mesocycle, planCreatedAt: planCreatedAt ?? profile.created_at, currentWeek: on.week, profile: poolProfile, layoff: breakStatus }).catch(() => null)
      if (w) {
        const { rampTodayOf } = await import('@/lib/ramp-today')
        fromKg = liveRowExercise(ex, { progressedLoads: w.loads, progressedAddedLoads: w.added, layoff: breakStatus, profile: poolProfile,
          ramp: rampTodayOf(w.rampEased, breakKnown, poolProfile, adaptationsKnown) }).rowEx.suggested_load_kg ?? fromKg
        const n = w.notes[ex.name]
        // Eased after a break, or this ONE lift eased after weeks away from it (staleEased; the lead's review, NICE).
        if (n && (breakStatus.band !== 'none' || n.staleEased)) easedNote = `Your card had eased it after time off (${n.note}). If last time felt easy, going back is fine; if not, one session at the eased weight first is the safer step.`
      }
    }
    // Another day is said by its date everywhere on the card: "Wednesday", said on a Wednesday, is next week's.
    const justDay = justDayLabel(on.ref.date, activeSession.date)
    const payload: ExerciseDosePayload = { weekNumber: on.weekNumber, dayName: day.day, sayDay: on.sayDay, exIndex: target.exIndex, exerciseName: ex.name, sets, reps, kg, fromKg, easedNote, scope }
    // JUDGED AT EACH SCOPE IT OFFERS (SHOULD 7): Just today must pass its own stops; a stop that binds only later in the
    // block (from 28 weeks pregnant, say) takes Whole block off the card, with the reason, instead of refusing today.
    const trial = await planExerciseDose(mesocycle, poolProfile, { ...payload, scope: 'today' }, editReachesUntil('today'))
    if (!trial.ok) return { ok: false, reason: on.say(trial.refusal) }
    const blockTrial = await planExerciseDose(mesocycle, poolProfile, { ...payload, scope: 'permanent' }, editReachesUntil('permanent', on.weekNumber))
    const blockNote = blockTrial.ok ? null : `Whole block isn't offered: ${on.say(blockTrial.refusal)}`
    if (blockNote) payload.scope = 'today'
    const after = trial.mesocycle.find(w => w.week_number === on.weekNumber)?.days.find(d => d.day === day.day)?.exercises[target.exIndex]
    const rows: { field: string; before: string; after: string }[] = []
    // EACH NUMBER WITH ITS UNIT (a bare "3 → 8" reads as anything; the decline then says "Keep 3 sets").
    if (after && after.sets !== ex.sets) rows.push({ field: 'Sets', before: `${ex.sets} sets`, after: `${after.sets} sets` })
    if (after && after.reps !== ex.reps) rows.push({ field: 'Reps', before: `${ex.reps} reps`, after: `${after.reps} reps` })
    if (after && after.suggested_load_kg !== fromKg) rows.push({ field: 'Weight', before: fromKg != null ? `${fromKg} kg` : ex.suggested_load ?? '', after: after.suggested_load ?? `${after.suggested_load_kg} kg` })
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_exercise_dose:${day.day}:${ex.name}:${on.weekNumber}`,
      preconditions: { day: day.day, exerciseName: ex.name },
      payload,
      preImage: mesocycle,
      diff: {
        lead: ask(`change **${ex.name}** on ${justDay ? dayAndDate(on.ref.date) : on.sayDay}`),
        rows,
        // THE COST FIRST (advise, then allow): the screen's own sentences, then what the scope means.
        implications: [
          ...trial.advice.map(text => ({ severity: 'warn' as const, text: on.say(text) })),
          ...(blockNote ? [{ severity: 'warn' as const, text: blockNote }] : []),
          { severity: 'info' as const, text: blockNote ? `${justDay ?? 'Just today'} changes that session only.` : `${justDay ?? 'Just today'} changes that session only; whole block moves every later week of this block by the same step, so a lighter week stays lighter.` },
        ],
        reversible: true,
        editable: [{ field: 'scope', options: blockNote ? ['today'] : ['today', 'permanent'], ...(justDay ? { labels: { today: justDay } } : {}) }],
      },
    }
  }

  // ---------------------------------------------------------------------------
  // ITEM 1 OF THE ADVISE-THEN-ALLOW HANDOVER (28 Nov 2026): four settings the screen could change and the coach could
  // not, each through Builder D's planner and the SAME controller or save the screen uses, passed in by App. The card is
  // the planner's own trial; Apply is the screen's own write; a refusal is the planner's sentence, in words.
  // ---------------------------------------------------------------------------
  type RouteCard = { scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; preImage?: MesocycleWeek[]; diff: import('@/lib/pending-actions-store').ProposalDiff }
  const NOT_WIRED = "That one is on your Profile for now; I can't change it from here yet."
  const ROUTE_UNDO_STALE = "That changed again since, so I've left it as it is now."
  const buildRouteCard = async (kind: string, rawArgs: Record<string, unknown>, userSaid: string): Promise<RouteCard | { refusal: string }> => {
    if (kind === 'propose_meals_elsewhere') {
      if (!mealsElsewhere) return { refusal: NOT_WIRED }
      const days = Array.isArray(rawArgs.days) ? rawArgs.days.map(d => (typeof d === 'number' ? d : String(d))) : []
      // An unknown mode is asked about, never read as "set" (the lead's review, NICE): "set" replaces his days.
      const mode = rawArgs.mode === 'add' || rawArgs.mode === 'remove' || rawArgs.mode === 'set' ? rawArgs.mode : rawArgs.mode == null ? 'set' : null
      if (!mode) return { refusal: 'Do you want those days instead of the ones you have, or as well?' }
      const req = { slot: String(rawArgs.slot ?? ''), days, mode } as const
      const plan = mealsElsewhere.plan(req)
      if (!plan.ok) return { refusal: plan.reason }
      return {
        scopeKey: `${profile.id}:propose_meals_elsewhere:${plan.slot}`,
        preconditions: { slot: plan.slot },
        payload: { req, shown: plan },
        diff: { lead: plan.lead, rows: [plan.row], implications: [{ severity: 'info', text: plan.note }], reversible: true },
      }
    }
    if (kind === 'propose_freestyle_day') {
      if (!freestyle) return { refusal: NOT_WIRED }
      const { planFreestyle, freestyleDateFor } = await import('@/lib/coach-routes/freestyle')
      // THE SCREEN'S OWN READING of the date asked for, worked out before the card (an unreadable day is said, not guessed).
      const asked = freestyleDateFor(String(rawArgs.day ?? ''), freestyle.dates)
      const known = asked ? await freestyleOnDate(asked) : null
      if (asked && known === null) return { refusal: "I couldn't read that day's meals just now, so nothing has changed. Try again in a moment." }
      const isFreestyleOn = (date: string) => date === asked ? !!known : false
      const plan = planFreestyle({ day: String(rawArgs.day ?? ''), want: rawArgs.want === 'plan' ? 'plan' : 'freestyle' }, { dates: freestyle.dates, isFreestyleOn })
      if (!plan.ok) return { refusal: plan.reason }
      return {
        scopeKey: `${profile.id}:propose_freestyle_day:${plan.date}`,
        preconditions: { date: plan.date },
        payload: { plan },
        diff: { lead: plan.lead, rows: [plan.row], implications: [], reversible: true },
      }
    }
    if (kind === 'propose_cardio_days') {
      const { planCardioDays, readCardioDays, CARDIO_DAYS_REFUSALS } = await import('@/lib/coach-routes/cardio-days')
      const said = typeof rawArgs.days === 'number' ? rawArgs.days : String(rawArgs.days ?? '')
      // HIS WORDS FIRST, before any answer about the plan ("you have none already" off a nought he never said).
      const asked = readCardioDays(said)
      // HIS NUMBER, NEVER THE MODEL'S (the lead's review MUST 2): the count must be in his message ("none" or "no cardio"
      // for nought), or the app asks rather than rebuild his plan around a figure he never said.
      // Nought only as "none", "zero" or "no (more) cardio" ("No, more cardio days" is not nought); and two counts in
      // his words ("two or three") are asked about, never read as the one the coach picked (the re-review, NICE).
      const heSaidIt = asked === null ? false : asked === 0 ? /\b(none|zero)\b|\bno (more )?cardio\b|\b0\b/i.test(userSaid) : numberInHisWords(asked, userSaid)
      const counts = [1, 2, 3, 4, 5, 6, 7].filter(n => numberInHisWords(n, userSaid))
      // A NUMBER THAT IS NOT HIS IS ANSWERED, NEVER MET WITH A BARE QUESTION (his report 5 Dec 2026, "I want to lose fat
      // and also improve my cardio for muay thai. How can I best do that?" got only "How many cardio days a week?"): the
      // app answers from his week and offers its recommended count first (cardio-days-advice.ts, the lead's CSCS ruling).
      if (asked === null || !heSaidIt || counts.length > 1) return { refusal: cardioDaysTurn(profile, userSaid) }
      const plan = planCardioDays(profile, said)
      if (!plan.ok) return { refusal: plan.reason === CARDIO_DAYS_REFUSALS.count ? cardioDaysTurn(profile, userSaid) : plan.reason }
      // A RUNNING GOAL PLANS HIS RUNS, so cardio days change nothing while it is on (MUST 3): said, never a rebuild that
      // the card calls "set aside" while Apply rebuilds anyway.
      if (profile.running_goal) return { refusal: "While your running goal is on, it plans your runs and cardio days don't change your plan. Want to take the running goal off first?" }
      return {
        scopeKey: `${profile.id}:propose_cardio_days:${plan.requested}`,
        preconditions: { before: profile.cardio_days_per_week ?? 0, requested: plan.requested },
        payload: { cardioDays: plan.requested },
        preImage: mesocycle,
        // THE REBUILD ROAD (MUST 3, his 11 Oct ruling): finishRebuildCard runs the seeded trial and lists what it changes
        // (describeRebuild), and Apply confirms that seed. Profile's own offer words lead; the lowered-count note stays.
        diff: {
          lead: ask(`change your cardio days to ${plan.requested} a week`),
          rows: [{ field: plan.row.field, before: `${plan.row.before} a week`, after: `${plan.row.after} a week` }],
          implications: [
            { severity: 'warn', text: `${/[.?!]$/.test(plan.title) ? plan.title : `${plan.title}.`} ${plan.detail}` },
            ...plan.lines.filter(l => !/^(Cardio|Lifting):/.test(l)).map(text => ({ severity: 'info' as const, text })),
          ],
          reversible: true,
        },
      }
    }
    if (kind === 'propose_enjoyed_training') {
      // THE TRAINING HE ENJOYS (his ruling 15 Dec 2026): every type read from HIS words (coach-routes/enjoyed-training.ts),
      // then the rebuild road with Profile's own offer words (finishRebuildCard runs the seeded trial).
      const { planEnjoyedTraining } = await import('@/lib/coach-routes/enjoyed-training')
      const plan = planEnjoyedTraining(profile, rawArgs.add, rawArgs.remove, userSaid)
      if (!plan.ok) return { refusal: plan.reason }
      return {
        scopeKey: `${profile.id}:propose_enjoyed_training:${plan.picks.join('+') || 'none'}`,
        preconditions: { before: plan.before, picks: plan.picks },
        payload: { picks: plan.picks, before: plan.before },
        preImage: mesocycle,
        diff: {
          lead: ask(plan.title.replace(/\?$/, '').replace(/^./, c => c.toLowerCase())),
          rows: [plan.row],
          implications: [{ severity: 'warn', text: plan.detail }],
          reversible: true,
        },
      }
    }
    if (kind === 'propose_profile_answer') {
      // TEN PROFILE ANSWERS (Batch 2 item 3): the value from his words against Profile's own options, or what to ask.
      const { planProfileAnswer } = await import('@/lib/coach-routes/profile-answer')
      const plan = planProfileAnswer(profile, rawArgs.field, rawArgs.value, userSaid)
      if (!plan.ok) return { refusal: plan.reason }
      return {
        scopeKey: `${profile.id}:propose_profile_answer:${plan.field}`,
        preconditions: {},
        payload: { field: plan.field, patch: plan.patch, before: plan.before, lead: plan.lead, ...(plan.cuisines ? { cuisines: plan.cuisines } : {}) },
        diff: { lead: plan.lead, rows: plan.rows, reversible: true },
      }
    }
    if (kind === 'propose_water_target') {
      // THE AMOUNT IS HIS (Batch 2 item 2): read from his words, never the model's number; saved through Nutrition's own save.
      const { planWaterTarget } = await import('@/lib/coach-routes/water-target')
      const plan = planWaterTarget(profile.water_target_ml ?? null, userSaid)
      if (!plan.ok) return { refusal: plan.reason }
      return {
        scopeKey: `${profile.id}:propose_water_target`,
        preconditions: { ml: plan.ml },
        payload: { ml: plan.ml, before: plan.before },
        diff: { lead: plan.lead, rows: plan.rows, reversible: true },
      }
    }
    if (kind === 'propose_macro_split') {
      if (!onMacroSplitChange) return { refusal: NOT_WIRED }
      const { planMacroSplit } = await import('@/lib/coach-routes/macro-split')
      // AN EXACT FIGURE IS READ FROM HIS WORDS (MUST 2): the tool's enum turns "exactly 200 g protein" into a preset, so
      // a gram or percent figure in his message is pointed at the custom split, whatever the model chose.
      const { MACRO_SPLIT_REFUSALS, asksExactSplitFigure } = await import('@/lib/coach-routes/macro-split')
      if (asksExactSplitFigure(userSaid)) {
        return { refusal: MACRO_SPLIT_REFUSALS.custom }
      }
      const plan = planMacroSplit(profile, String(rawArgs.split ?? ''), profile.id ? targetsToday(profile.id) : undefined)
      if (!plan.ok) return { refusal: plan.reason }
      const before = { macro_split_preset: profile.macro_split_preset ?? null, macro_protein_per_kg: profile.macro_protein_per_kg ?? null, macro_fat_percent: profile.macro_fat_percent ?? null }
      return {
        scopeKey: `${profile.id}:propose_macro_split`,
        preconditions: { preset: plan.preset },
        payload: { patch: plan.patch, before, preset: plan.preset },
        diff: { lead: plan.lead, rows: plan.rows, implications: [{ severity: 'info', text: plan.note }], reversible: true },
      }
    }
    return { refusal: "I couldn't make that change." }
  }

  const buildExerciseAddProposal = async (rawArgs: Record<string, unknown>): Promise<{
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: ExerciseAddPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
    advice: EditAdvice
  } | { ok: false; reason: string }> => {
    const item = String(rawArgs.item ?? '')
    if (mesocycle.length === 0) return { ok: false, reason: NOT_LOADED_YET }
    if (!item) return { ok: false, reason: whichOne('exercise', 'add') }
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return { ok: false, reason: WEEK_NOT_LOADED }

    const on = editDayFor(String(rawArgs.day ?? ''), week)
    if (!on.ok) return on
    const day = on.day
    // `dayName` is the PLAN ROW from here down — the key every call below
    // writes to. Anything a person reads uses `on.sayDay`.
    const dayName = day.day

    // ANY EXERCISE IN THE CATALOGUE (his ruling 28 Nov 2026, "advise, then allow"): outside his kit, style or level it
    // is added with the warning on the card; an injury, the pregnancy rules or his never-again list stop it.
    // ONE HARD-STOP RULE ON EVERY PATH (the lead's review, 28 Nov 2026): the add lookup searches the catalogue, so a
    // machine version (477 of them, outside it) came back "couldn't find"; it is found by name here, and every entry
    // meets swapHardStop at the farthest day the card can reach (the from-28-weeks rules too).
    // A NEAR-COPY HE NAMES (his ruling 28 Nov 2026, "Yes, with a note"): found by its own name, with the screen's note
    // first; one he named exactly wins over a catalogue lift the words also reach.
    await ensureNearCopies()
    const byName = (() => { const r = resolveExerciseName(item, []); return r.resolution === 'resolved' ? getExerciseEntry(r.exerciseName) : undefined })()
    const exactCopy = byName?.log_only && byName.name.toLowerCase() === item.trim().toLowerCase() ? byName : undefined
    const looked = exactCopy ? null : resolveAdditionAnywhere(item, poolIn(on.weekNumber), exerciseExclusions, editReachesUntil('permanent', on.weekNumber))
    const viaName = (e: NonNullable<typeof byName>) => ({ entry: e, warnings: [...(nearCopyNote(e) ? [nearCopyNote(e)!] : []), ...swapFitWarnings(e, poolProfile, exerciseExclusions)] })
    const found = looked ? looked : byName ? viaName(byName) : null
    if (!found) return { ok: false, reason: `I couldn't find ${item} in the exercise list. What's it called, or what does it work?` }
    if ('stop' in found) return { ok: false, reason: found.stop }
    const addStop = swapHardStop(found.entry, poolProfile, exerciseExclusions, editReachesUntil('permanent', on.weekNumber))
    if (addStop) return { ok: false, reason: addStop.replace("so I won't swap it in", "so I won't put it in").replace('and I can swap it in', 'and I can add it') }
    const entry = found.entry
    const fitWarnings = found.warnings

    const scope: SwapScope = rawArgs.scope === 'permanent' ? 'permanent' : 'today'
    const trial = addExerciseToSession({
      mesocycle, profile, weekNumber: on.weekNumber,
      dayName, entry, load: null, scope,
    })
    if (!trial.changed) return { ok: false, reason: on.say(trial.refusal ?? `I couldn't add ${entry.name} to ${dayName}.`) }

    const afterWeek = trial.mesocycle.find(w => w.week_number === on.weekNumber)
    const afterDay = afterWeek?.days.find(d => d.day === dayName)
    const impact = describeEditImpact(on.week, afterWeek, dayName)
    // The header's own reader (18 Nov 2026): a session's length is its work, optional time named beside it.
    const wasMinutes = dayLengthParts(day).workMinutes
    const nowMinutes = afterDay ? dayLengthParts(afterDay).workMinutes : wasMinutes

    const advice = adviseEdit({
      profile, before: mesocycle, after: trial.mesocycle, weekNumber: on.weekNumber,
      dayName, kind: 'add', scope, exerciseName: entry.name,
      exclusions: exerciseExclusions,
    })

    return {
      ok: true,
      advice,
      scopeKey: `${profile.id}:propose_exercise_add:${dayName}:${entry.name}:${on.weekNumber}`,
      preconditions: { day: dayName, exerciseName: entry.name },
      payload: { weekNumber: on.weekNumber, dayName, sayDay: on.sayDay, exerciseName: entry.name, scope },
      preImage: mesocycle,
      diff: {
        lead: ask(`add **${entry.name}** to ${on.sayDay}`),
        rows: [
          { field: on.sayDay, before: `${day.exercises.length} exercises`, after: `${day.exercises.length + 1} exercises` },
          { field: 'Session length', before: `~${wasMinutes} min`, after: `~${nowMinutes} min` },
        ],
        unchanged: [`Everything else on ${on.sayDay}`],
        implications: [
          // Outside his kit, style or level: the screen search's own warning, first (28 Nov 2026).
          ...fitWarnings.map(text => ({ severity: 'warn' as const, text })),
          // HER RULING, 13 Sep 2026: the session gets longer and the app says
          // so. It does NOT quietly take something out to pay for the work she
          // asked for, and the card says that too, so nobody has to wonder.
          { severity: 'info', text: `The session gets longer — nothing else is taken out to make room. Its weight is set when you confirm; it starts conservative because you haven't done it in this plan yet.` },
          ...(impact.balancing ? [{ severity: 'info' as const, text: impact.balancing }] : []),
          ...(impact.cost ? [{ severity: 'warn' as const, text: impact.cost }] : []),
        ],
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        editable: [{ field: 'scope', options: ['today', 'permanent'] }],
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_exercise_ban's card — "never give me burpees again".
   *
   * THE LAST THING A SCREEN COULD DO THAT CHAT COULD NOT, wired 14 Sep 2026 on
   * Ashley's instruction. The server used to decline it and point at the ban
   * button in the exercise row's menu.
   *
   * THE CARD'S JOB IS THE BLAST RADIUS. A ban is not a removal: it reaches every
   * week of every block, and where no substitute exists the slot goes entirely.
   * That is invisible from a chat sentence, so the card counts the sessions it
   * would touch, across the whole plan, and says so BEFORE the tap — which is
   * more than the screen's own ban button does.
   *
   * NO SCOPE, deliberately. Every other exercise tool offers today/permanent;
   * offering it here would imply a ban could be narrow, and it cannot be.
   */
  const buildExerciseBanProposal = async (rawArgs: Record<string, unknown>): Promise<{
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: ExerciseBanPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string }> => {
    const item = String(rawArgs.item ?? '').trim()
    if (!item) return { ok: false, reason: whichOne('exercise', 'stop getting') }
    if (mesocycle.length === 0) return { ok: false, reason: NOT_LOADED_YET }

    // Resolved against the CATALOGUE, so the ban is recorded under the name the
    // app prescribes by rather than the one they typed — a fact keyed to
    // "burpee" would not match "Burpees" at the next regeneration.
    // THE PLAN FIRST, THE CATALOGUE SECOND — and that order is the whole fix.
    //
    // The first version handed the plan's names to resolveExerciseName as a
    // preference list and trusted the answer. Asking to ban "row" came back
    // "Rowing Machine" — a cardio machine nowhere near the Seated Cable Row on
    // the plan — because the catalogue has a closer-looking prefix match. That
    // would have recorded a permanent ban on the wrong exercise, which is the
    // worst outcome available to this path: silent, wide, and about the thing
    // they never asked for.
    //
    // "Never give me that again" is almost always about something they HAVE
    // been given, so a name that matches one exercise on the plan wins outright.
    // Two matches is a question, not a guess. Only when the plan matches nothing
    // does the catalogue get a say — that is the "I never want to see burpees"
    // case, where the point is to keep it out of FUTURE plans.
    const everyName = [...new Set(mesocycle.flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name))))]
    const needle = item.toLowerCase()
    // AN EXACT NAME WINS OUTRIGHT (verify:tradeoff-reach, 11 Dec 2026): "never give me Barbell Bench Press again" asked
    // "Did you mean Barbell Bench Press, Incline Barbell Bench Press?" because the longer name contains the shorter. He
    // named one exercise in full; only a partial word is a question.
    const exact = everyName.filter(n => n.toLowerCase() === needle)
    const onPlan = exact.length > 0 ? exact : everyName.filter(n =>
      new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(n.toLowerCase()))
    if (onPlan.length > 1) {
      return { ok: false, reason: `Did you mean ${onPlan.slice(0, 3).join(', ')}?` }
    }
    let name = onPlan[0]
    if (!name) {
      const resolved = resolveExerciseName(item, [])
      if (resolved.resolution === 'ambiguous') {
        return { ok: false, reason: `Did you mean ${resolved.candidates.slice(0, 3).map(c => c.name).join(', ')}?` }
      }
      name = resolved.resolution === 'resolved' ? resolved.exerciseName : item
    }
    if (exerciseExclusions.some(e => e.toLowerCase() === name.toLowerCase())) {
      return { ok: false, reason: `${name} is already on your never-again list — it won't come back.` }
    }

    // Count across the WHOLE plan, not this week: that is what a ban means.
    // ONE COUNT AND ONE SET OF SENTENCES for the coach's card and the screen's
    // confirm sheet (screen-ban.ts) — the screen gained its confirm on 9 Oct
    // 2026 and must not describe the same change in different words.
    // Sessions already trained keep it (runs 3-4, M35): counted with the same
    // guard the confirm writes through, so the card states what will happen.
    const isProtected = (await loadPlanEditContext(profile, mesocycle, planCreatedAt ?? profile.created_at)).banGuard(name)
    const radius = banBlastRadius(mesocycle, name, isProtected)
    const banLines = banConfirmLines(radius, banLoses(mesocycle, name, profile, exerciseExclusions, isProtected, planCreatedAt ?? profile.created_at))
    const sessions = radius.sessions
    if (sessions === 0) {
      // Still worth recording: it keeps the exercise out of FUTURE plans and
      // out of every swap suggestion, which is what they actually asked for.
      return {
        ok: true,
        scopeKey: `${profile.id}:propose_exercise_ban:${name}`,
        preconditions: { exerciseName: name },
        payload: { exerciseName: name, sessionsAffected: 0 },
        preImage: mesocycle,
        diff: {
          lead: ask(`stop giving you **${name}** for good`),
          rows: [{ field: 'On this plan', before: 'not scheduled', after: 'not scheduled' }],
          unchanged: ['Every session you already have'],
          implications: [
            { severity: 'info', text: banLines.info },
          ],
          rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
          reversible: true,
        },
      }
    }

    return {
      ok: true,
      scopeKey: `${profile.id}:propose_exercise_ban:${name}`,
      preconditions: { exerciseName: name },
      payload: { exerciseName: name, sessionsAffected: sessions },
      preImage: mesocycle,
      diff: {
        lead: ask(`stop giving you **${name}** for good`),
        rows: [
          { field: 'Sessions it appears in', before: `${sessions}`, after: '0' },
          { field: 'Weeks affected', before: `${radius.weeks} of ${radius.totalWeeks}`, after: 'all rebuilt' },
        ],
        unchanged: ['Every other exercise, and the shape of each session'],
        implications: [
          { severity: 'warn', text: banLines.warn ?? '' },
          { severity: 'info', text: banLines.info },
        ],
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_exercise_remove's card — "drop the leg press today".
   *
   * Deliberately NOT a swap with a null replacement: removal changes the
   * session's shape, so the diff says a slot is leaving rather than changing
   * hands, and the implications carry what the person cannot see — the load
   * passes re-running, what the week-level balancing will even out on other
   * days, and any imbalance it could NOT fix. Corrected 13 Sep 2026: this
   * used to say the weekly passes could not be re-run here. One of the two
   * could all along, and now does, on every edit.
   */
  const buildExerciseRemoveProposal = (rawArgs: Record<string, unknown>): {
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: ExerciseRemovePayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
    advice: EditAdvice
  } | { ok: false; reason: string } => {
    const item = String(rawArgs.item ?? '')
    if (mesocycle.length === 0) return { ok: false, reason: NOT_LOADED_YET }
    if (!item) return { ok: false, reason: whichOne('exercise', 'take out') }
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return { ok: false, reason: WEEK_NOT_LOADED }

    const on = editDayFor(String(rawArgs.day ?? ''), week)
    if (!on.ok) return on
    const day = on.day
    const target = resolveExerciseOnSession({ exerciseArg: item, sayDay: on.sayDay, planDayName: day.day, exercises: day.exercises })
    if (!target.ok) return { ok: false, reason: target.message }

    const scope: SwapScope = rawArgs.scope === 'permanent' ? 'permanent' : 'today'
    // THE LAST EXERCISE OF A SESSION HE ADDED takes the session off whole (5 Dec 2026): its own card says so.
    if (isAddedSession(day) && day.exercises.length === 1) return buildAddedSessionRemoveProposal(String(rawArgs.day ?? ''))
    const trial = removeExerciseFromSession({ mesocycle, profile, weekNumber: on.weekNumber, dayName: day.day, exIndex: target.exIndex, scope })
    // THE FLOOR'S REFUSAL NAMES THE DAY ON SCREEN. A moved session of three
    // exercises is refused here — "That would leave Friday with fewer than 3
    // exercises" — and the edit itself only knows the row's own name.
    if (!trial.changed) return { ok: false, reason: on.say(trial.refusal ?? "I couldn't take that one out.") }

    const impact = describeEditImpact(on.week, trial.mesocycle.find(w => w.week_number === on.weekNumber), day.day)
    const advice = adviseEdit({
      profile, before: mesocycle, after: trial.mesocycle, weekNumber: on.weekNumber,
      dayName: day.day, kind: 'remove', scope, exerciseName: target.exerciseName,
      exclusions: exerciseExclusions,
    }, {
      kind: 'remove',
      exerciseName: target.exerciseName,
      reasonGiven: typeof rawArgs.reason === 'string' && rawArgs.reason.trim().length > 0,
    })
    return {
      ok: true,
      advice,
      scopeKey: `${profile.id}:propose_exercise_remove:${day.day}:${target.exIndex}:${on.weekNumber}`,
      preconditions: { day: day.day, exIndex: target.exIndex, currentExerciseName: target.exerciseName },
      payload: { weekNumber: on.weekNumber, dayName: day.day, sayDay: on.sayDay, exIndex: target.exIndex, exerciseName: target.exerciseName, scope },
      preImage: mesocycle,
      diff: {
        lead: ask(`take **${target.exerciseName}** out of ${on.sayDay}`),
        // THE EXERCISE, NOT A COUNT (8 Nov 2026, QA round 3): "7 exercises → 6 exercises" named nothing, and the decline
        // read "Keep 7 exercises" where his 31 Oct "Mix" ruling has it name what he keeps ("Keep Leg Extensions").
        rows: [{ field: on.sayDay, before: target.exerciseName, after: '— removed' }],
        unchanged: [`Everything else on ${on.sayDay}`],
        implications: [
          // Below three exercises: said, then allowed (28 Nov 2026).
          ...(trial.note ? [{ severity: 'warn' as const, text: on.say(trial.note) }] : []),
          { severity: 'info', text: 'The session gets shorter. Weights on the rest of it are re-checked when you confirm.' },
          // Her ruling, 13 Sep 2026: the balancing may touch another day, and
          // the card says so before she confirms. Info, not warn — it is the
          // app doing its job, not a cost she is being asked to accept.
          ...(impact.balancing ? [{ severity: 'info' as const, text: impact.balancing }] : []),
          ...(impact.cost ? [{ severity: 'warn' as const, text: impact.cost }] : []),
        ],
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        editable: [{ field: 'scope', options: ['today', 'permanent'] }],
        reversible: true,
      },
    }
  }

  /**
   * WHERE "REMOVE IT" GOES TODAY (remove-route.ts): today's session, or a log his words name, or a question. `exercise`
   * is the session's exercise his words name, when they name one.
   */
  const removeRouteToday = async (item: string, said: string): Promise<{ route: 'session'; exercise: string | null } | { route: 'log' } | { route: 'ask'; ask: string }> => {
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    const on = week ? editDayFor('today', week) : null
    const day = on && on.ok && on.day.exercises.length > 0 ? on.day : null
    let logs: CardioLogView[] = []
    try { if (profile.id) logs = await getCardioLogsForDateMerged(profile.id, activeSession.date) } catch { /* nothing logged to offer */ }
    const route = removeRoute({ said, item, session: day ? { names: day.exercises.map(e => e.name), added: isAddedSession(day) } : null, logged: logs.map(l => l.activity_name ?? '') })
    if (route === 'session') {
      const exercise = day!.exercises.find(e => removeRoute({ said, item, session: { names: [e.name], added: false }, logged: [] }) === 'session')?.name ?? null
      return { route, exercise: exercise ?? (isAddedSession(day) ? null : day!.exercises[0].name) }
    }
    if (route === 'log') return { route }
    const options = [
      ...(day ? [isAddedSession(day) ? `the ${day.focus.replace(ADDED_SESSION_PREFIX, '')} session you added` : `something from today's ${day.focus}`] : []),
      ...logs.map(l => cardioLineAs(l, l.activity_name || 'Activity')),
    ]
    return { route, ask: options.length > 0 ? `Which one should come off today: ${options.join(', or ')}?` : "I can't see anything on today to take off." }
  }

  /** The day a rest-day request names, when its plan row is a session he added; null otherwise. */
  const addedSessionOnDate = (rawArgs: Record<string, unknown>): string | null => {
    const raw = typeof rawArgs.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawArgs.date) ? rawArgs.date : activeSession.date
    const day = sessionForDate({ date: raw, plan: planForDate(raw), moves: movesAround }).day
    if (!isAddedSession(day)) return null
    return raw === activeSession.date ? 'today' : new Date(`${raw}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
  }

  /**
   * A SESSION HE ADDED, TAKEN OFF WHOLE — his live report, 5 Dec 2026 ("There's no way to delete a workout off a day
   * without chat", and the chat could not either). The exercise-remove card and its Undo, carrying the whole session:
   * the day goes back to the rest day the plan had, and a rest he declared over it is cleared. With sets logged it is
   * refused in words naming Session history's Delete session (his 29 Nov ruling), never deleted here.
   */
  const buildAddedSessionRemoveProposal = (dayArg: string): ReturnType<typeof buildExerciseRemoveProposal> => {
    if (mesocycle.length === 0) return { ok: false, reason: NOT_LOADED_YET }
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return { ok: false, reason: WEEK_NOT_LOADED }
    const on = editDayFor(dayArg, week)
    if (!on.ok) return on
    const day = on.day
    if (!isAddedSession(day)) return { ok: false, reason: `${on.sayDay} has no session you added.` }
    const date = on.ref.date
    // LOGGED OR NOT, IT CAN GO (his ruling 5 Dec 2026, "You should be able to delete. Even if it has been logged.
    // Rather than undo."): with sets logged the card asks once, naming the count, and Apply deletes them with the session.
    const logged = date === activeSession.date ? activeSession.logs.filter(l => !l.is_warmup && !l.circuit).length : (dayCells.find(c => c.date === date)?.workingLogs?.length ?? 0)
    const trial = removeAddedSession({ mesocycle, weekNumber: on.weekNumber, dayName: day.day, scope: 'today' })
    if (!trial.changed) return { ok: false, reason: on.say(trial.refusal ?? "I couldn't take that session off.") }
    const name = day.focus.startsWith(ADDED_SESSION_PREFIX) ? day.focus.slice(ADDED_SESSION_PREFIX.length) : day.exercises.map(e => e.name).join(', ')
    const advice = adviseEdit({
      profile, before: mesocycle, after: trial.mesocycle, weekNumber: on.weekNumber,
      dayName: day.day, kind: 'remove', scope: 'today', exerciseName: name,
      exclusions: exerciseExclusions,
    }, { kind: 'remove', exerciseName: name, reasonGiven: true })
    return {
      ok: true,
      advice,
      scopeKey: `${profile.id}:propose_exercise_remove:${day.day}:added:${on.weekNumber}`,
      preconditions: { day: day.day, exIndex: 0, currentExerciseName: day.exercises[0]?.name ?? name },
      payload: { weekNumber: on.weekNumber, dayName: day.day, sayDay: on.sayDay, exIndex: 0, exerciseName: name, scope: 'today', wholeAddedSession: { date, restChosen: on.ref.kind === 'rest_chosen', working: logged } },
      preImage: mesocycle,
      diff: {
        lead: logged > 0 ? deleteAddedSessionQuestion(on.sayDay, name, logged) : ask(`take the **${name}** session you added off ${on.sayDay}`),
        rows: [{ field: on.sayDay, before: day.focus, after: 'Rest day, as your plan had it' }],
        unchanged: ['Your plan for every other day'],
        implications: [
          { severity: 'info', text: on.say(trial.note ?? `${on.sayDay} goes back to the rest day your plan had.`) },
          ...(logged > 0 ? [{ severity: 'warn' as const, text: 'The sets you logged in it are deleted with it. Undo puts them back.' }] : []),
        ],
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_exercise_reorder's card — "do the rows before the bench press".
   *
   * BOTH ENDS ARE NAMED, never counted: the tool takes before_item/after_item
   * and each resolves through the same matcher the swap trusts. A request the
   * model could not pin to a neighbour never reaches here — the prompt tells it
   * to ask instead — and if one arrives anyway it is refused in words.
   */
  const buildExerciseReorderProposal = (rawArgs: Record<string, unknown>): {
    ok: true
    advice: EditAdvice
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: ExerciseReorderPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string } => {
    const item = String(rawArgs.item ?? '')
    const beforeItem = String(rawArgs.before_item ?? '')
    const afterItem = String(rawArgs.after_item ?? '')
    if (mesocycle.length === 0) return { ok: false, reason: NOT_LOADED_YET }
    if (!item) return { ok: false, reason: whichOne('exercise', 'move') }
    if (!beforeItem && !afterItem) return { ok: false, reason: `Where should ${item} go — before or after which exercise?` }
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return { ok: false, reason: WEEK_NOT_LOADED }

    const on = editDayFor(String(rawArgs.day ?? ''), week)
    if (!on.ok) return on
    const day = on.day
    const onThisDay = { sayDay: on.sayDay, planDayName: day.day, exercises: day.exercises }
    const moving = resolveExerciseOnSession({ exerciseArg: item, ...onThisDay })
    if (!moving.ok) return { ok: false, reason: moving.message }
    const neighbour = resolveExerciseOnSession({ exerciseArg: beforeItem || afterItem, ...onThisDay })
    if (!neighbour.ok) return { ok: false, reason: neighbour.message }
    if (neighbour.exIndex === moving.exIndex) return { ok: false, reason: `${moving.exerciseName} and that are the same exercise — which one should move?` }

    // "Before X" means landing on X's index when coming from below it, and on
    // the index just under X when coming from above — the array's own
    // arithmetic, kept here rather than in the model's head.
    const toIndex = beforeItem
      ? (moving.exIndex < neighbour.exIndex ? neighbour.exIndex - 1 : neighbour.exIndex)
      : (moving.exIndex < neighbour.exIndex ? neighbour.exIndex : neighbour.exIndex + 1)
    const trial = moveExerciseInSession({ mesocycle, profile, weekNumber: on.weekNumber, dayName: day.day, fromIndex: moving.exIndex, toIndex, scope: 'today' })
    if (!trial.changed) return { ok: false, reason: on.say(trial.refusal ?? "I couldn't move that one.") }

    const order = trial.mesocycle.find(w => w.week_number === on.weekNumber)!.days.find(d => d.day === day.day)!.exercises.map(e => e.name)
    return {
      ok: true,
      // REACHED AT LAST (18 Nov 2026): the "main lift moved behind its accessories in a strength block" case was
      // written on 14 Sep and no caller ever passed kind 'reorder', so it could never fire.
      advice: adviseEdit({
        profile, before: mesocycle, after: trial.mesocycle, weekNumber: on.weekNumber,
        dayName: day.day, kind: 'reorder', scope: 'today', exerciseName: moving.exerciseName, exclusions: exerciseExclusions,
      }),
      scopeKey: `${profile.id}:propose_exercise_reorder:${day.day}:${moving.exIndex}:${on.weekNumber}`,
      preconditions: { day: day.day, exIndex: moving.exIndex, currentExerciseName: moving.exerciseName },
      payload: { weekNumber: on.weekNumber, dayName: day.day, sayDay: on.sayDay, fromIndex: moving.exIndex, toIndex, exerciseName: moving.exerciseName, neighbourName: neighbour.exerciseName, placement: beforeItem ? 'before' : 'after', scope: 'today' },
      preImage: mesocycle,
      diff: {
        lead: ask(`put **${moving.exerciseName}** ${beforeItem ? 'before' : 'after'} **${neighbour.exerciseName}**`),
        rows: [{ field: `${on.sayDay}'s order`, before: day.exercises.map(e => e.name).join(' → '), after: order.join(' → ') }],
        unchanged: ['Every weight, set and rep on the day'],
        implications: [{ severity: 'info', text: 'Order only — nothing about the work itself changes.' }],
        reversible: true,
      },
    }
  }

  /**
   * Which days are already trained, what is temporarily being eased off, and
   * what today is — read fresh for each card and each confirm, because a
   * session finished in between is trained. Every adaptation and rebuild below
   * is handed this and cannot run without it.
   */
  const loadEditContext = () => loadPlanEditContext(profile, mesocycle, planCreatedAt ?? profile.created_at)

  /**
   * EVERY REBUILD CARD IS READ OFF A TRIAL OF ITSELF (run 5, H28, 11 Oct 2026). The card used to say "Rebuilds 16
   * weeks from week 1 on. Anything you've already logged stays exactly as it is." before anything was worked out,
   * and the rebuild then started today, replaced the session in progress and handed back a swapped-out lift, none
   * of it on the card. Now: the start is the date she asked for ("next week", a date, else today); the rebuild runs
   * once here with a seed, the card lists what that run changed, and confirm runs the same seed, so the plan she
   * gets is the plan the card described. Applies to every coach rebuild: days, length, style, goal, second sport.
   */
  const finishRebuildCard = async (
    kind: string,
    built: { scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; preImage?: MesocycleWeek[]; diff: import('@/lib/pending-actions-store').ProposalDiff },
    rawArgs: Record<string, unknown>,
  ): Promise<{ built: typeof built } | { refusal: string }> => {
    const p = built.payload
    const after: UserProfile | null =
      kind === 'propose_schedule_change' ? { ...profile, training_days: (profile.training_days ?? []).map(d => ({ ...d, available: (p.trainingDays as string[]).some(w => w.toLowerCase() === d.day.toLowerCase()) })) }
      : kind === 'propose_session_length' ? { ...profile, session_duration_preference: p.sessionDuration as UserProfile['session_duration_preference'] }
      : kind === 'propose_running_goal' ? { ...profile, running_goal: (p.runningGoal as string | null) ?? null, running_race_date: (p.raceDate as string | null) ?? null, running_base_minutes: (p.baseMinutes as number | null) ?? null }
      : kind === 'propose_style_change' ? { ...profile, training_style: p.trainingStyle as UserProfile['training_style'] }
      : kind === 'propose_goal_change' ? { ...profile, fitness_goal: p.fitnessGoal as UserProfile['fitness_goal'] }
      : kind === 'propose_concurrent_activity' ? profileAfterConcurrentActivity(profile, p as unknown as Parameters<typeof profileAfterConcurrentActivity>[1])
      : kind === 'propose_cardio_days' ? { ...profile, cardio_days_per_week: p.cardioDays as number }
      : kind === 'propose_enjoyed_training' ? { ...profile, enjoyed_training: p.picks as string[] }
      : null
    if (!after) return { built }
    const start = resolveRebuildStart(rawArgs.starts, { liveWeek: activeSession.liveWeek, today: activeSession.date, planCreatedAt: planCreatedAt ?? profile.created_at, totalWeeks: mesocycle.length })
    if ('refusal' in start) return { refusal: start.refusal }
    const seedKey = `${built.scopeKey}:${start.fromDate}`
    const context = await loadEditContext()
    const trial = await rebuildFromCurrentWeek(after, exerciseExclusions, mesocycle, start.fromWeek, context, { fromDate: start.fromDate, seedKey, keep: rebuildKeepsLifts(kind === 'propose_style_change' ? 'training_style' : kind === 'propose_goal_change' ? 'fitness_goal' : null), loadCarries: rebuildLoadCarries(kind === 'propose_schedule_change' ? 'training_days' : kind === 'propose_session_length' ? 'session_duration_preference' : kind === 'propose_style_change' ? 'training_style' : kind === 'propose_goal_change' ? 'fitness_goal' : null) })
    if (!trial.ok || !trial.mesocycle) return { refusal: `I couldn't work that out on your plan just now (${trial.error ?? 'the rebuild failed'}), so nothing has changed. Try again in a moment.` }
    const lines = describeRebuild(mesocycle, trial.mesocycle, { start, planCreatedAt: planCreatedAt ?? profile.created_at, moves: context.calendar.moves, today: context.calendar.today })
    if (lines.length === 0) return { refusal: `That wouldn't change anything in your plan ${start.said} — the days it would touch are already trained or already like that.` }
    // The old "Rebuilds N weeks from week X on" line goes; anything else it said (a second sport's reason) stays.
    const kept = (built.diff.implications ?? [])
      .map(i => i.text.startsWith('Rebuilds ') ? { ...i, text: i.text.replace(/^Rebuilds \d+ weeks? from week \d+ on( so )?/, (_m, so) => (so ? 'So ' : '')).replace(SCOPE.historyKept, '').trim() } : i)
      .filter(i => /[a-z]/i.test(i.text))
    return {
      built: {
        ...built,
        scopeKey: `${built.scopeKey}:${start.fromDate}`,
        preconditions: { ...built.preconditions, startWeek: start.fromWeek, fromDate: start.fromDate },
        payload: { ...p, fromWeek: start.fromWeek, fromDate: start.fromDate, seedKey },
        diff: { ...built.diff, implications: [...lines.map(text => ({ severity: 'info' as const, text })), ...kept] },
      },
    }
  }

  /** "Thursday 15 Oct" — a card row is named by the day it is trained, so the rows read in date order. */
  const adaptationRowLabel = (slot: { weekNumber: number; dayName: string }, days: PlanDayOnDate[]): string => {
    const on = days.find(d => d.weekNumber === slot.weekNumber && d.dayName === slot.dayName)
    if (!on) return `${slot.dayName} (Week ${slot.weekNumber})`
    return `${slot.dayName} ${dayAndMonth(on.date)}`
  }

  /**
   * Mirrors buildExerciseSwapProposal's shape exactly, for the injury
   * adaptation middle tier (§3a). Converts duration_days into the plan rows
   * trained on those dates (plan-guard.ts) and runs substituteForInjury client-
   * side to build the real diff — same I1 reasoning as the swap proposal:
   * the server never touches the plan.
   */
  /** Why a temporary injury change made no card, said in its own words (run 5, H27) rather than "couldn't find that". */
  const injuryAdaptationRefusal = (rawArgs: Record<string, unknown>): string => {
    const area = String(rawArgs.affected_area ?? '')
    const days = Number(rawArgs.duration_days)
    if (!area || !days || days <= 0) return 'Tell me which area and roughly how many days, and I\'ll ease those days off.'
    const running = activeAdaptations.find(a => a.kind === 'injury' && a.injury_code === area && isAdaptationActive(a, getAppNow(profile.id)))
    if (running) return `I'm already easing off ${areaInWords(area)} until ${endsOn(running.expires_at)}. Want me to end it early, or keep it going?`
    return `Nothing in your plan over those days loads ${areaInWords(area)}, so there's nothing to change. If it's still bothering you next week, tell me and I'll look again.`
  }

  const buildInjuryAdaptationProposal = async (rawArgs: Record<string, unknown>): Promise<{
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: InjuryAdaptationPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null> => {
    const injuryCode = String(rawArgs.affected_area ?? '')
    const durationDays = Number(rawArgs.duration_days)
    if (!injuryCode || !durationDays || durationDays <= 0 || mesocycle.length === 0) return null

    // THE WINDOW IS DATES (test log H11, 9 Oct 2026). It used to be "every
    // plan week from the live one, for ceil(days / 7) weeks": said on a
    // Thursday, a 14-day change rewrote the four days of the week already
    // past, the finished session among them, and stopped three days short.
    const context = await loadEditContext()
    const targetDays = planDaysInWindow(mesocycle, context.calendar, durationDays)
    const weekNumbers = [...new Set(targetDays.map(d => d.weekNumber))]
    const startWeek = activeSession.liveWeek
    if (targetDays.length === 0) return null

    const result = await substituteForInjury({
      mesocycle, profile, injuryCode, targetDays, exclusions: exerciseExclusions, context,
    })
    if (result.touchedSlots.length === 0) return null

    // Same substitute-vs-rebuild decision as the lasting-injury card. Being
    // time-bounded doesn't make a gutted plan acceptable — two weeks of a
    // hollow programme is still two weeks of not training.
    const verdict = assessAdaptation(result, countSlots(mesocycle))
    const mode: 'substitute' | 'rebuild' = verdict.shouldRebuild ? 'rebuild' : 'substitute'
    const span = describeDateSpan(context.calendar.today, durationDays)

    const rows = mode === 'rebuild'
      ? [{
          field: span,
          before: `${verdict.dropped} exercise${verdict.dropped === 1 ? '' : 's'} you can't train right now`,
          after: 'rebuilt around it, same number of sessions',
        }]
      : result.touchedSlots.map(slot => ({
          field: adaptationRowLabel(slot, targetDays),
          before: slot.before,
          after: slot.after ?? '— removed (no safe alternative)',
          note: slot.note,
        }))
    const implications: { severity: 'info' | 'warn'; text: string }[] = [
      { severity: 'info', text: `Covers ${span}, then eases back in automatically. Anything you have already trained stays as it is.` },
    ]
    if (mode === 'rebuild') {
      implications.unshift({ severity: 'warn', text: `This rules out too much to patch exercise by exercise, so I'd rebuild those days around it rather than leave gaps — your original plan comes back automatically when it ends.` })
    } else if (result.touchedSlots.some(slot => slot.after === null)) {
      implications.push({ severity: 'warn', text: `Some movements had no safe alternative this round and were dropped rather than faked.` })
    }

    return {
      scopeKey: `${profile.id}:propose_injury_adaptation:${injuryCode}:${startWeek}`,
      preconditions: { injuryCode, startWeek, weekNumbers },
      payload: { injuryCode, durationDays, weekNumbers, startDate: context.calendar.today, exclusions: exerciseExclusions, mode, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`work around your ${injuryCode.replace('_', ' ')} for the next ${durationDays} days`),
        rows,
        implications,
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * A lasting injury (Part 1/2 of the injury-persistence fix) — unlike
   * buildInjuryAdaptationProposal, weekNumbers runs from the current week
   * to the END of the mesocycle (no span cap: there's no duration to bound
   * it by), and the proposal still builds even when touchedSlots is empty
   * — the injuries write is valuable on its own (protects a future
   * regeneration) even on a week where nothing currently conflicts.
   */
  const buildLastingInjuryProposal = async (rawArgs: Record<string, unknown>): Promise<{
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: LastingInjuryPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null> => {
    const injuryCode = String(rawArgs.affected_area ?? '')
    if (!injuryCode || mesocycle.length === 0) return null

    const startWeek = activeSession.liveWeek
    // From today to the end of the plan, by date — never the whole live week,
    // which holds the days already trained.
    const context = await loadEditContext()
    const targetDays = planDaysInWindow(mesocycle, context.calendar)
    const weekNumbers = [...new Set(targetDays.map(d => d.weekNumber))]
    if (weekNumbers.length === 0) return null

    const result = await substituteForInjury({
      mesocycle, profile, injuryCode, targetDays, exclusions: exerciseExclusions, context,
    })
    // Substituting slot by slot only works when the injury removes SOME
    // exercises. When it removes whole movement patterns there is nothing to
    // substitute into, and the "adjustment" is really a mass deletion — so
    // the card has to offer the rebuild, and say that's what it is.
    const verdict = assessAdaptation(result, countSlots(mesocycle))
    const mode: 'substitute' | 'rebuild' = verdict.shouldRebuild ? 'rebuild' : 'substitute'

    const rows = mode === 'rebuild'
      ? [{
          field: 'Your plan',
          before: `${verdict.dropped} of ${countSlots(mesocycle)} exercises can't be trained with this injury`,
          after: 'rebuilt around it, same number of sessions',
        }]
      : result.touchedSlots.map(slot => ({
          field: `${slot.dayName} (Week ${slot.weekNumber})`,
          before: slot.before,
          after: slot.after ?? '— removed (no safe alternative)',
          note: slot.note,
        }))
    rows.push({
      field: 'Injuries',
      before: profile.injuries.includes(injuryCode) ? injuryCode.replace('_', ' ') : 'not listed',
      after: `${injuryCode.replace('_', ' ')} — added`,
      note: undefined,
    })
    const implications: { severity: 'info' | 'warn'; text: string }[] = mode === 'rebuild'
      ? [
          { severity: 'warn', text: `This injury rules out too much of your current plan to patch it exercise by exercise — I'd rebuild the whole programme around it instead, keeping the same number of sessions and adding work that helps the joint.` },
          { severity: 'info', text: `It also goes on your injuries list, so future plans avoid it too — this does not revert on its own.` },
        ]
      : [
          { severity: 'info', text: `Adjusts your plan for the rest of this program AND adds this to your injuries, so future plans avoid it too — this does not revert on its own.` },
        ]
    if (mode === 'substitute' && result.touchedSlots.some(slot => slot.after === null)) {
      implications.push({ severity: 'warn', text: `Some movements had no safe alternative this round and were dropped rather than faked.` })
    }

    return {
      scopeKey: `${profile.id}:propose_injury_as_lasting:${injuryCode}:${startWeek}`,
      preconditions: { injuryCode, startWeek, weekNumbers },
      payload: { injuryCode, weekNumbers, exclusions: exerciseExclusions, mode, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`keep your plans clear of your ${injuryCode.replace('_', ' ')} from here on`),
        rows,
        implications,
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: false,
      },
    }
  }

  /**
   * The inverse of buildLastingInjuryProposal — removes a lasting injury.
   * Returns null when the area isn't actually in profile.injuries (falls
   * through to processResponse's generic "couldn't find that" fallback,
   * same as every other build*Proposal's null-return convention in this
   * file) rather than the model needing to already know the current list.
   */
  const buildInjuryRecoveredProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: InjuryRecoveredPayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } => {
    const now = getAppNow(profile.id)
    const runningAll = activeAdaptations.filter(a => isAdaptationActive(a, now))
    let injuryCode = String(rawArgs.affected_area ?? '')
    // "END THE TWO-WEEK KNEE ADJUSTMENT EARLY" names no recovery and sometimes no area the tool knows (run 5, H27,
    // 11 Oct 2026). With one temporary change running, that change is the one she means.
    const runningInjuries = runningAll.filter(a => a.kind === 'injury' && a.injury_code)
    if ((!injuryCode || !runningInjuries.some(a => a.injury_code === injuryCode)) && !profile.injuries.includes(injuryCode) && runningInjuries.length === 1) {
      injuryCode = runningInjuries[0].injury_code as string
    }
    if (!injuryCode) {
      return { refusal: runningInjuries.length > 1
        ? `You've got ${runningInjuries.length} temporary changes running (${runningInjuries.map(a => areaInWords(a.injury_code as string)).join(' and ')}). Which one should I end?`
        : "Nothing is being eased off right now and there's no injury on your list to take off, so there's nothing to end." }
    }

    // "TELL ME ANYTIME TO END IT EARLY" — the coach's own words when it sets a
    // temporary change up, and until 9 Oct 2026 nothing could (test log M24).
    // Saying an area has cleared while a temporary change for it is running
    // ends that change, through this same card.
    const running = runningInjuries.find(a => a.injury_code === injuryCode)
    if (running && !profile.injuries.includes(injuryCode)) {
      return {
        scopeKey: `${profile.id}:propose_injury_recovered:${injuryCode}`,
        preconditions: { injuryCode, adaptationId: running.id },
        payload: { injuryCode, endAdaptationId: running.id },
        diff: {
          lead: ask(`stop easing off ${areaInWords(injuryCode)} now`),
          rows: [{ field: 'Easing off', before: `until ${endsOn(running.expires_at)}`, after: 'ends today' }],
          implications: [
            { severity: 'info', text: `From today your sessions go back to the exercises they had before. Anything you have already trained, and anything you have changed yourself since, stays as it is.` },
          ],
          reversible: false,
        },
      }
    }
    if (!profile.injuries.includes(injuryCode)) {
      return { refusal: `Nothing is easing off ${areaInWords(injuryCode)} right now and it isn't on your injuries list, so there's nothing to end.` }
    }

    // On the list AND being eased off: both go on one card, and confirm ends the temporary change too (it was left
    // running here, so "it's cleared" took the area off the list and kept the plan avoiding it).
    return {
      scopeKey: `${profile.id}:propose_injury_recovered:${injuryCode}`,
      preconditions: { injuryCode, ...(running ? { adaptationId: running.id } : {}) },
      payload: { injuryCode, ...(running ? { alsoEndAdaptationId: running.id } : {}) },
      diff: {
        lead: ask(`take your ${injuryCode.replace('_', ' ')} off your injuries list`),
        rows: [{ field: 'Injuries', before: injuryCode.replace('_', ' '), after: 'removed' }],
        implications: [
          { severity: 'info', text: `Future plans stop avoiding this area.` },
          // THE SAME OFFER THE PROFILE TICK MAKES (H5, 9 Oct 2026). The card
          // used to end at "this won't undo any exercise already swapped out",
          // while the coach was telling the tester the plan "will immediately
          // bring back your full chest and shoulder volume". Taking it off the
          // list still changes no session by itself; the rebuild is asked for
          // next, and only happens on a yes.
          { severity: 'info', text: `This alone doesn't change any session. Once it's off the list I'll ask whether to rebuild your plan from today so the work it was leaving out comes back.` },
        ],
        reversible: false,
      },
    }
  }

  /** Mirrors buildInjuryAdaptationProposal exactly, for the equipment/travel adaptation (§3b). */
  /**
   * "I don't own bands" / "I've got a bench too" / "all I have is dumbbells
   * and a bench" — the kit list (Ashley, 9 Oct 2026: "Remember what they
   * say"). The trial is the controller App hands Profile's ticks too, so the
   * card prices the change exactly as the screen would. Nothing is written
   * until Confirm, and the confirm re-runs the trial against the live plan.
   *
   * THE ITEMS MUST BE IN HER OWN WORDS (kit-list.ts
   * `kitStatementInUserWords`): a model that adds a kettlebell nobody
   * mentioned, or hears "no bench" as a bench, is refused here, before any
   * card. `userSaid`, not the tool's quote, for the reason the cardio card
   * gives: the quote is the model's choice of words.
   */
  const buildKitChangeProposal = async (rawArgs: Record<string, unknown>, userSaid: string): Promise<{
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: Record<string, unknown>
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string }> => {
    const mode = String(rawArgs.mode ?? '')
    const items = (Array.isArray(rawArgs.items) ? rawArgs.items : []).filter(isKitItem)
    if (!['has', 'hasnt', 'only'].includes(mode) || items.length === 0) {
      return { refusal: `Which of these do you mean: ${KIT_ITEMS.map(i => KIT_ITEM_LABELS[i].toLowerCase()).join(', ')}?` }
    }
    const statement: KitStatement = { mode: mode as KitStatement['mode'], items }
    if (!kitStatementInUserWords(statement, userSaid)) {
      return { refusal: "Tell me in your own words which kit you have, or don't, and I'll update it." }
    }
    if (!kitController) return { refusal: "I can't change your kit from here just now — Profile → Equipment has the same ticks." }
    const plan = await kitController.plan([statement])
    if (plan.refusal) return { refusal: plan.refusal }
    const rows = [
      { field: 'Your kit', before: plan.kitBefore.length ? kitInWords(plan.kitBefore) : 'bodyweight only', after: plan.kitAfter.length ? kitInWords(plan.kitAfter) : 'bodyweight only' },
      ...plan.changedDays.slice(0, 6).map(d => ({
        field: d.date ? shortDate(d.date) : `${d.dayName} (Week ${d.weekNumber})`,
        before: d.before.filter(n => !d.after.includes(n)).join(', ') || '—',
        after: d.after.filter(n => !d.before.includes(n)).join(', ') || '— left out',
      })),
    ]
    const implications: { severity: 'info' | 'warn'; text: string }[] = [
      ...plan.summary.slice(1).map(text => ({ severity: 'info' as const, text })),
      ...(plan.changedDays.length > 6 ? [{ severity: 'info' as const, text: `…and ${plan.changedDays.length - 6} more day${plan.changedDays.length - 6 === 1 ? '' : 's'}.` }] : []),
      { severity: 'info', text: 'Every plan from now on is built from this kit. Profile → Equipment shows it as ticks, and you can change it there.' },
    ]
    return {
      scopeKey: `${profile.id}:propose_kit_change:${mode}:${items.join(',')}`,
      preconditions: { statement },
      payload: { statements: [statement], rawPhrase: userSaid.slice(0, 500) },
      diff: {
        lead: ask(`remember that — ${describeKitStatement(statement).replace(/^Kit: /, '')}`),
        rows,
        implications,
        reversible: false,
      },
    }
  }

  const buildEquipmentAdaptationProposal = async (rawArgs: Record<string, unknown>): Promise<{
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: EquipmentAdaptationPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } | null> => {
    const equipmentTier = String(rawArgs.equipment_tier ?? '') as UserProfile['equipment_access']
    const durationDays = Number(rawArgs.duration_days)
    // SAID, NOT SWALLOWED. Each of the returns below used to be a bare `null`,
    // and this branch — alone among its siblings — had no refusal of its own,
    // so all three fell through to the generic "I couldn't find that on your
    // current plan — it may have changed since you last looked". That sentence
    // is about a stale plan; none of these is. Test log H3, 9 Oct 2026: a
    // Minimalist-tier tester said he owned no bands, the model reached for
    // this tool with his own tier, nothing conflicted, and he was told the app
    // could not find it.
    if (!equipmentTier || !EQUIPMENT_OPTIONS.some(o => o.value === equipmentTier) || !durationDays || durationDays <= 0) {
      return { refusal: "Tell me what kit you'll have and for how many days, and I'll rebuild those days around it." }
    }
    if (mesocycle.length === 0) return null

    const startWeek = activeSession.liveWeek
    // THE DAYS, FROM DATES, STARTING TODAY (test log H17). It used to be whole
    // plan weeks from the live one, so "5 days" was every day of this week
    // including the ones already trained. WHEN a trip starts ("next week") is
    // still always today: that is an open question for the owner and is not
    // changed here. What is changed is that the card now says which dates it
    // covers, so a wrong start is visible before the tap.
    const context = await loadEditContext()
    const targetDays = planDaysInWindow(mesocycle, context.calendar, durationDays)
    const weekNumbers = [...new Set(targetDays.map(d => d.weekNumber))]
    if (targetDays.length === 0) return null
    const span = describeDateSpan(context.calendar.today, durationDays)

    const result = await substituteForEquipment({
      mesocycle, profile, equipmentTier, targetDays, exclusions: exerciseExclusions, context,
    })
    if (result.touchedSlots.length === 0) {
      // The same sentence the exercise row's kit step says for the same
      // finding (edit-reason.ts) — one answer on both surfaces.
      return {
        refusal: equipmentNothingToChange({
          sameTier: equipmentTier === profile.equipment_access,
          tierLabel: EQUIPMENT_OPTIONS.find(o => o.value === equipmentTier)?.label ?? String(equipmentTier),
          scope: `the next ${durationDays} day${durationDays === 1 ? '' : 's'}`,
        }),
      }
    }

    const rows = result.touchedSlots.map(slot => ({
      field: adaptationRowLabel(slot, targetDays),
      before: slot.before,
      after: slot.after ?? '— removed (not trainable with this equipment)',
      note: slot.note,
    }))
    const implications: { severity: 'info' | 'warn'; text: string }[] = [
      { severity: 'info', text: `Covers ${span}, starting today, then goes back to your normal plan automatically. Anything you have already trained stays as it is.` },
    ]
    if (result.touchedSlots.some(slot => slot.after === null)) {
      implications.push({ severity: 'warn', text: `A pattern genuinely can't be trained with this equipment this round — skipped, not faked.` })
    }

    return {
      scopeKey: `${profile.id}:propose_equipment_adaptation:${equipmentTier}:${startWeek}`,
      preconditions: { equipmentTier, startWeek, weekNumbers },
      payload: { equipmentTier, durationDays, weekNumbers, startDate: context.calendar.today, exclusions: exerciseExclusions, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`rebuild around ${(EQUIPMENT_OPTIONS.find(o => o.value === equipmentTier)?.label ?? equipmentTier).toLowerCase()} for the next ${durationDays} days`),
        rows,
        implications,
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * Audit §2.4 — builds propose_volume_change's diff against the LIVE plan.
   *
   * DIRECTION IN, MAGNITUDE OUT. The tool carries "lighter" or "heavier" and
   * nothing else; adjustDayVolume decides the step against the engine's own
   * floors, role ceilings and time budget. The preview here runs the REAL
   * adjuster on the real week — not an estimate of what it might do — so the
   * card's before/after is the change itself, and executeVolumeChange re-runs
   * the same function at confirm time in case the plan moved in between.
   *
   * Returns null when the day isn't on the plan, or when nothing can move:
   * "every exercise on Tuesday is already at its floor" is a real answer and
   * belongs in text, not on a Confirm button that would do nothing.
   */
  const buildVolumeChangeProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: VolumeChangePayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } | null => {
    const dayName = String(rawArgs.day ?? '').trim()
    const direction = rawArgs.direction === 'lighter' || rawArgs.direction === 'heavier' ? rawArgs.direction : null
    if (!dayName || !direction || mesocycle.length === 0) return null

    // THE WEEK THE DAY IS IN (the lead's review M1, device test B1): "make Thursday lighter just this week" said on a
    // Sunday is next week's Thursday, so the card, its trial and the weeks it writes start there, never at today's.
    const todaysWeek = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!todaysWeek) return null
    const on = editDayFor(dayName, todaysWeek)
    // A day that cannot be edited says WHY ("Tuesday is down as football…"),
    // rather than falling into the caller's "everything is at a limit".
    if (!on.ok) return { refusal: on.reason }
    const day = on.day
    const startWeek = on.weekNumber
    // SCOPE, ADDED 13 Sep 2026. Until now this tool always meant "from this
    // week to the end of the plan", which is the wrong answer to "I'm knackered
    // today" — and it was the only lightening control the app had. 'today'
    // narrows the set to the live week, so the same day next week is the full
    // session again, exactly as a 'today' swap or removal already behaves.
    //
    // ONGOING IS THE DEFAULT because that is what the tool did before the
    // parameter existed, so an older model turn that omits it keeps its old
    // meaning rather than quietly shrinking.
    const todayOnly = rawArgs.scope === 'today'
    // Deload weeks are excluded from the SET the proposal carries, not just
    // skipped at execute time — so the card never counts a week it won't touch.
    // ADVISE, THEN ALLOW (fix 7, 28 Nov 2026): a one-day change reaches a deload week too, with the reason first; a
    // lasting change still leaves deload weeks alone (volumeStepForWeek, the one rule confirm also reads).
    const weekNumbers = mesocycle
      .filter(w => w.week_number >= startWeek && (todayOnly || isVolumeAdjustable(w)))
      .filter(w => !todayOnly || w.week_number === startWeek)
      .map(w => w.week_number)
    if (weekNumbers.length === 0) return null

    const liveWeek = on.week

    const step = volumeStepForWeek(todayOnly ? liveWeek : { ...liveWeek, is_deload: false }, day, direction, profile, todayOnly ? 'today' : 'ongoing', on.sayDay)
    if (!step || !step.result.changed) {
      // A LASTING CUT STOPS AT THE FLOOR, and says the better option (one day under it) rather than "no room".
      if (!todayOnly && direction === 'lighter' && volumeStepForWeek(liveWeek, day, direction, profile, 'today', on.sayDay)?.result.changed) {
        return { refusal: `${on.sayDay}'s session is already at the fewest sets the plan uses, so I wouldn't cut it for good: it would stop training that work properly. If you're run down, I can take a set off each just for this week.` }
      }
      return null
    }
    const preview = step.result

    const rows = [{
      field: `${on.sayDay} — total sets`,
      before: String(preview.setsBefore),
      after: String(preview.setsAfter),
    }]
    const implications: { severity: 'info' | 'warn'; text: string }[] = [
      // THE REASON FIRST: a deload week, or a day already at the plan's fewest sets (the screen's own words).
      ...step.advice.map(text => ({ severity: 'info' as const, text })),
      {
        severity: 'info',
        text: todayOnly
          ? SCOPE.thisWeek(day.day)
          : `Applies from week ${startWeek} on. Weeks you've already trained don't change.`,
      },
    ]
    if (!todayOnly && mesocycle.some(w => w.week_number >= startWeek && !isVolumeAdjustable(w))) {
      implications.push({ severity: 'info', text: 'Your deload week is left alone — it\'s already lighter on purpose.' })
    }
    if (preview.blocked.length > 0) {
      const n = preview.blocked.length
      implications.push({ severity: 'warn', text: `${n} exercise${n === 1 ? '' : 's'} won\'t move — ${preview.blocked[0].reason}.` })
    }

    // WHAT THE WEEK DOES ABOUT IT — added 13 Sep 2026, when the volume change
    // started running the shared settling tail. Changing every eligible set on
    // one day is exactly what tips a week's pushing and pulling apart, and
    // until now this card said nothing about the week at all. Trialled through
    // the real tail rather than predicted: settleWeek is what confirm will run.
    if (liveWeek) {
      const trial = settleWeek(
        { ...liveWeek, days: liveWeek.days.map(d => (d.day === day.day ? preview.day : d)) },
        day.day,
        profile,
      )
      const impact = describeEditImpact(liveWeek, trial.week, day.day)
      if (impact.balancing) implications.push({ severity: 'info', text: impact.balancing })
      if (impact.cost) implications.push({ severity: 'warn', text: impact.cost })
    }

    return {
      scopeKey: `${profile.id}:propose_volume_change:${day.day}:${direction}:${startWeek}:${todayOnly ? 'today' : 'ongoing'}`,
      preconditions: { dayName: day.day, direction, startWeek, setsBefore: preview.setsBefore },
      payload: { dayName: day.day, sayDay: on.sayDay, direction, weekNumbers, scope: todayOnly ? 'today' : 'ongoing', reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`make ${on.sayDay} ${direction}${!todayOnly ? '' : on.ref.date === activeSession.date ? ' just for today' : ', just this once'}`),
        rows,
        implications,
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_session_shorten's card — "I've only got 25 minutes today".
   *
   * Trialled through the REAL shortenDayTo, never modelled: it is the only
   * thing that knows which lift is the main one, where the role floors are and
   * that a day never goes below three exercises, and the card has to say what
   * will actually happen rather than what was asked for. A day that cannot
   * reach 25 minutes says the closest it can get.
   */
  const buildSessionShortenProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: SessionShortenPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } | null => {
    const minutes = Number(rawArgs.minutes)
    // 0 is the shortest version (a floor that counts, his strategy of 13 Nov 2026); anything below is no request.
    if (!Number.isFinite(minutes) || minutes < 0) return null
    if (mesocycle.length === 0) return null
    const floor = minutes === SHORTEST_VERSION_MINUTES
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return null

    // An absent day means today — the commonest shape of the request ("I've
    // only got half an hour").
    const on = editDayFor(String(rawArgs.day ?? ''), week)
    if (!on.ok) return { refusal: on.reason }
    const day = on.day

    const trial = shortenOrFloor(on.week, day.day, profile, minutes)
    if (!trial.changed) return { refusal: on.say(trial.refusal ?? "I couldn't shorten that one.") }

    const after = trial.week.days.find((d: WorkoutDay) => d.day === day.day)!
    const settled = settleWeek(trial.week, day.day, profile)
    const impact = describeEditImpact(on.week, settled.week, day.day)

    const implications: { severity: 'info' | 'warn'; text: string }[] = [
      { severity: 'info', text: SCOPE.today(on.sayDay) },
    ]
    // SAY IT WHEN IT COULD NOT GET THERE, rather than showing a card headed
    // "25 min" for a session that takes 32.
    // PAST THE FLOOR (28 Nov 2026, advise then allow): what was kept and what waits, before the tap.
    if (trial.note) implications.push({ severity: 'warn', text: on.say(trial.note) })
    else if (!floor && trial.achievedMinutes > minutes) {
      implications.push({ severity: 'warn', text: `${minutes} minutes isn't reachable without cutting into your main lift — about ${trial.achievedMinutes} is the closest.` })
    }
    // SAY WHAT ACTUALLY COMES OFF when it is only the padding — otherwise the
    // card reads "75 → 58 min, 5 → 5 exercises" and leaves the reader to guess.
    if (trial.fillerMinutesRemoved > 0) {
      implications.push({ severity: 'info', text: trial.droppedExercises.length === 0 && trial.setsRemoved === 0
        ? `Only the optional mobility at the end comes off (${trial.fillerMinutesRemoved} min) — every exercise stays.`
        : `The optional mobility at the end (${trial.fillerMinutesRemoved} min) comes off first.` })
    }
    if (impact.balancing) implications.push({ severity: 'info', text: impact.balancing })
    if (impact.cost) implications.push({ severity: 'warn', text: impact.cost })

    return {
      scopeKey: `${profile.id}:propose_session_shorten:${day.day}:${on.weekNumber}`,
      preconditions: { day: day.day, exerciseCount: day.exercises.length },
      payload: { weekNumber: on.weekNumber, dayName: day.day, sayDay: on.sayDay, minutes, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(floor ? `do the short version of ${on.sayDay}, about ${trial.achievedMinutes} minutes` : `cut ${on.sayDay} down to about ${trial.achievedMinutes} minutes`),
        rows: [
          { field: 'Time', before: formatDayLength(dayLengthParts(day)), after: `~${trial.achievedMinutes} min` },
          { field: 'Exercises', before: String(day.exercises.length), after: String(after.exercises.length) },
        ],
        unchanged: trial.note ? [] : [`Your main lift — every set of it`],
        implications,
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_session_rebuild's card — "give me something different today".
   *
   * ASYNC, unlike its shorten sibling above, because the rebuild prices each
   * new slot off logged history. The one place that dispatches proposals is
   * already async and already awaits two sibling builders, so this costs
   * nothing — the same finding that let the swap card state its cost.
   *
   * TRIALLED THROUGH THE REAL REBUILD, never modelled: it is the only thing
   * that knows which lift is the main one, what is already elsewhere in the
   * week and which slots have no alternative. The card says what will actually
   * happen, including what will NOT change.
   */
  const buildSessionRebuildProposal = async (rawArgs: Record<string, unknown>): Promise<{
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: SessionRebuildPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } | null> => {
    if (mesocycle.length === 0) return null
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return null
    const on = editDayFor(String(rawArgs.day ?? ''), week)
    if (!on.ok) return { refusal: on.reason }
    const day = on.day

    const trial = await rebuildDayAroundMainLift({
      mesocycle, profile: poolProfile, weekNumber: on.weekNumber, dayName: day.day, exclusions: exerciseExclusions,
      planCreatedAt: planCreatedAt ?? profile.created_at,
    })
    if (!trial.changed) return { refusal: on.say(trial.refusal ?? "I couldn't rebuild that one.") }

    const implications: { severity: 'info' | 'warn'; text: string }[] = [
      { severity: 'info', text: SCOPE.today(on.sayDay) },
    ]
    // WHAT IT COULD NOT CHANGE, BEFORE THE TAP. Not after, and not silently.
    if (trial.kept.length > 0) {
      implications.push({
        severity: 'warn',
        text: `${trial.kept.map((k: { name: string }) => k.name).join(' and ')} ${trial.kept.length === 1 ? 'stays' : 'stay'} — nothing else fits ${trial.kept.length === 1 ? 'that slot' : 'those slots'} with your equipment and injuries.`,
      })
    }

    return {
      scopeKey: `${profile.id}:propose_session_rebuild:${day.day}:${on.weekNumber}`,
      preconditions: { day: day.day, exerciseCount: day.exercises.length },
      payload: { weekNumber: on.weekNumber, dayName: day.day, sayDay: on.sayDay, exclusions: exerciseExclusions, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`rebuild ${on.sayDay} around ${trial.mainLift ?? 'your main lift'}`),
        rows: trial.replaced.map((r: { from: string; to: string }) => ({ field: r.from, before: r.from, after: r.to })),
        unchanged: trial.mainLift ? [`${trial.mainLift} — same weight, same sets`] : [],
        implications,
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_session_kind_today's card — "let's do a cardio workout
   * today", "give me a functional workout today with sled push and box jumps".
   *
   * Ashley's ruling, 20 Oct 2026: "Drop it, today only." The WHOLE day changes,
   * main lift included. THE SAME TRIAL THE DAY MENU RUNS (planSessionKindToday)
   * and the same words (buildSessionKindTodayProposal), so the card cannot
   * offer a session the screen would not build or describe it differently.
   * The payload carries the offer itself: the confirm writes exactly what the
   * card listed, or nothing.
   *
   * TODAY ONLY, in code: a day that is not today is refused before any trial,
   * because her ruling is about today and the tool says so.
   */
  const buildKindTodayCard = async (rawArgs: Record<string, unknown>, userSaid = ''): Promise<{
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: SessionKindTodayPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } | null> => {
    if (mesocycle.length === 0) return null
    const kind = sessionKindFrom(rawArgs.kind)
    if (!kind) return { refusal: `Which kind of session — ${SESSION_KINDS.map(k => k.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' or $1')}?` }
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return null
    // "Make yesterday a cardio session": his words point back, so the coach's "Tuesday" is the one gone by (said-day.ts).
    const asked = dayArgInHisWords(typeof rawArgs.day === 'string' ? rawArgs.day.trim() : '', userSaid, activeSession.date).trim()
    const todayName = new Date(`${activeSession.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'long' })
    const movesAsked = Array.isArray(rawArgs.moves) ? rawArgs.moves.map(m => String(m)).filter(Boolean) : []
    if (asked && !/^today$/i.test(asked) && asked.toLowerCase() !== todayName.toLowerCase()) {
      // A LATER DAY THIS WEEK (advise, then allow, fix 8 (5); the screen's peek does the same): read in ITS OWN plan
      // week, off its week-strip cell, so a Thursday-start plan's Saturday lands in next plan week's row.
      // NEVER OFF A MAYBE (his 15 Sep 2026 ruling for putting a session on a day; the lead's review MUST 2): a hedge
      // about a day to come ("I might do some cardio Saturday") changes nothing, read against his WHOLE message.
      if (isHedged(userSaid)) return { refusal: "Sounds like a maybe — say the word when you've decided and I'll change that day." }
      const named = sessionRefForDayArg(asked, { todayDate: activeSession.date, cells: dayCells, weekNumber: activeSession.liveWeek })
      if ('refusal' in named) return { refusal: named.refusal }
      // "TOMORROW" ON THE WEEK'S LAST DAY is in the days ahead the chat now reads (device test B1), never "not in front of me".
      if (named.date < activeSession.date) return { refusal: dayGoneRefusal(named.sayDay) }
      const cell = dayCells.find(c => c.date === named.date)
      if (!cell || cell.planWeek == null) return { refusal: "I can't see that day's plan just now. Try again in a moment." }
      const ref = sessionRefFromCell(cell, cell.planWeek)
      const target = editTarget(ref)
      if (!target.ok) return { refusal: target.refusal }
      // A REST DAY HAS NO ROW: the empty one the chat fills for "put a run on Saturday" (the library then says the
      // recovery cost first, its own rest-day branch).
      const withRow = mesocycle.map(w => w.week_number !== ref.weekNumber || w.days.some(d => d.day === target.planDayName) ? w : { ...w, days: [...w.days, emptyRestRow(target.planDayName)] })
      const later = await planSessionKindToday({
        mesocycle: withRow, profile: poolProfile, weekNumber: ref.weekNumber, dayName: target.planDayName, kind, moves: movesAsked,
        exclusions: exerciseExclusions, loggedSets: 0, sayDay: ref.sayDay, planCreatedAt: planCreatedAt ?? profile.created_at,
      })
      if (!later.ok) return { refusal: sayDayIn(later.refusal, ref) ?? later.refusal }
      const w0 = buildSessionKindTodayProposal(later.offer, ref.sayDay)
      // ON A REST DAY there is nothing it is "instead of": the lead says what goes on the day.
      const restDay = !later.offer.added && (withRow.find(x => x.week_number === ref.weekNumber)?.days.find(d => d.day === target.planDayName)?.exercises.length ?? 0) === 0
      const w = restDay ? { ...w0, lead: ask(`put a ${later.offer.label.toLowerCase()} session on ${ref.sayDay}`) } : w0
      const why = typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined
      return {
        scopeKey: `${profile.id}:propose_session_kind_today:${target.planDayName}:${ref.weekNumber}`,
        preconditions: { day: target.planDayName, kind, date: ref.date },
        payload: { weekNumber: ref.weekNumber, dayName: target.planDayName, sayDay: ref.sayDay, date: ref.date, offer: later.offer, reason: why },
        preImage: mesocycle,
        diff: {
          lead: sayDayIn(w.lead, ref) ?? w.lead,
          rows: w.items.map(i => ({ field: i.name, before: '', after: i.dose })),
          // THE REASON FIRST, ON SHOW (a cost line always shows): the library's advice (a rest day's recovery cost).
          implications: w.notes.map(text => ({ severity: later.offer.asked.some(a => a.reason === text) || later.offer.advice.includes(text) ? 'warn' as const : 'info' as const, text: sayDayIn(text, ref) ?? text })),
          rationale: why,
          reversible: true,
        },
      }
    }
    const on = editDayFor('', week)
    if (!on.ok) return { refusal: on.reason }
    const moves = Array.isArray(rawArgs.moves) ? rawArgs.moves.map(m => String(m)).filter(Boolean) : []
    const plan = await planSessionKindToday({
      mesocycle, profile: poolProfile, weekNumber: on.weekNumber, dayName: on.day.day, kind, moves,
      exclusions: exerciseExclusions, loggedSets: activeSession.logs.filter(isPlanSet).length, planCreatedAt: planCreatedAt ?? profile.created_at,
    })
    if (!plan.ok) return { refusal: on.say(plan.refusal) }
    const words = buildSessionKindTodayProposal(plan.offer, 'today')
    const reason = typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined
    return {
      scopeKey: `${profile.id}:propose_session_kind_today:${on.day.day}:${on.weekNumber}`,
      preconditions: { day: on.day.day, kind },
      payload: { weekNumber: on.weekNumber, dayName: on.day.day, sayDay: on.sayDay, offer: plan.offer, reason },
      preImage: mesocycle,
      diff: {
        lead: on.say(words.lead),
        rows: words.items.map(i => ({ field: i.name, before: '', after: i.dose })),
        implications: words.notes.map(text => ({
          severity: plan.offer.asked.some(a => a.reason === text) ? 'warn' as const : 'info' as const,
          text: on.say(text),
        })),
        rationale: reason,
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_cardio_session's card — "Wednesday's my cardio day", yes.
   *
   * VALIDATES HERE, NOT AT CONFIRM. This is the bug Ashley hit on 15 Sep: a
   * card read "Want me to remember Wednesday cardio?", she tapped yes, and
   * only then did the app discover it had nowhere to put it — "Which meal slot
   * should that apply to? / Nothing was applied". `buildIntentProposal`
   * formats a label and never checks the args can be written. Every other
   * builder in this file returns null and shows no card at all. So does this.
   *
   * IT REFUSES A DAY THAT ALREADY TRAINS. plannedActivity means "this activity
   * is the WHOLE day"; putting one on a lifting day would hide the lifting
   * behind it on all three screens that now lead with the prescription.
   */
  const buildCardioSessionProposal = (rawArgs: Record<string, unknown>, userSaid: string): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: CardioSessionPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } | null => {
    // ASHLEY'S RULING, 15 Sep 2026, ENFORCED IN THE DIRECTION THAT COSTS
    // SOMETHING. A session goes on the plan only when she sounded definite.
    // Read against the WHOLE message, not the model's chosen quote — a quote
    // of "a bike ride Wednesday" out of "I might do a bike ride Wednesday"
    // would strip the hedge and pass a check that only read the quote.
    if (isHedged(userSaid)) {
      return { refusal: "Sounds like a maybe — say the word when you've decided and I'll put it in." }
    }

    const activity = String(rawArgs.activity ?? '').trim()
    const minutes = Number(rawArgs.minutes)
    const targetRpe = Number(rawArgs.target_rpe)
    if (!activity) return null
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 240) return null
    if (!Number.isFinite(targetRpe) || targetRpe < 1 || targetRpe > 10) return null
    if (mesocycle.length === 0) return null
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return null

    // THE CALENDAR SLOT, not the session: "cardio on Monday" after Monday's
    // lift moved to Friday is about Monday the day, so the move is not
    // followed (and that emptied Monday is refused in its own words, because
    // its plan row still holds the lift). A day a session moved ONTO resolves
    // to that session's row and is refused as the training day it now is —
    // looked up by weekday it read as free and the walk went on top of it.
    const on = editDayFor(String(rawArgs.day ?? ''), week, { followMove: false, restRow: true })
    if (!on.ok) return { refusal: on.reason }
    const day = on.day
    if (day.exercises.length > 0) {
      return { refusal: `${on.sayDay} already has a session on it — do you want this instead of that one, or on a different day?` }
    }

    // THE SAME SESSION ON THE SAME DAY IS NEVER OFFERED (6 Dec 2026, his live chat: "Assault Bike Rounds on Wednesday"
    // replacing the assault bike rounds already on Wednesday). It is already there; when he has a sport, the app's
    // conditioning week is offered instead. A different dose he asked for is a change, and the card says so.
    const same = sameSessionOnDay(day.plannedActivity, activity, userSaid)
    if (same.same && !same.change) {
      const there = alreadyPlannedLine(on.sayDay, prescriptionLine(day.plannedActivity!))
      const hasSport = (profile.concurrent_activities ?? []).some(activityCountsAsLoad)
      return { refusal: hasSport ? `${there}\n\n${conditioningTurn(profile, weekShapeFrom(week))}` : there }
    }
    const reason = typeof rawArgs.reason === 'string' && rawArgs.reason.trim() ? rawArgs.reason.trim() : undefined
    const wasRest = !day.plannedActivity
    // THE ROUNDS HE SAID YES TO (23 Nov 2026): the coach's own three numbers, else the intervals its last reply
    // prescribed when they fit the session, so the day gets a round timer and not a line of words.
    const lastCoachReply = [...messages].reverse().find(m => m.role === 'assistant' && m.content.trim())?.content ?? null
    const rounds = cardioSessionRounds(rawArgs, minutes, lastCoachReply, userSaid)
    const sessionMinutes = sessionMinutesFor(minutes, rounds)
    const line = `${prescriptionLine({ activity, duration: sessionMinutes, targetRpe })}${rounds ? `, ${blockShape(rounds)}` : ''}`

    return {
      scopeKey: `${profile.id}:propose_cardio_session:${day.day}:${on.weekNumber}`,
      preconditions: { day: day.day, hadActivity: !wasRest },
      payload: {
        weekNumber: on.weekNumber,
        dayName: day.day,
        activity,
        minutes: sessionMinutes,
        targetRpe,
        reason,
        rounds,
        // EVERY WEEK OF THE BLOCK, because "Wednesday is my cardio day" is a
        // standing statement, not a one-off. A single session is what
        // propose_session_activity_swap already does to one day.
        scope: 'permanent',
      },
      preImage: mesocycle,
      diff: {
        lead: ask(`put ${line} on ${day.day}`),
        rows: [
          { field: day.day, before: wasRest ? 'Rest' : day.focus, after: line },
        ],
        unchanged: ['Every other day of your week'],
        implications: [
          { severity: 'info', text: SCOPE.restOfBlock },
          ...(rounds ? [{ severity: 'info' as const, text: PLANNED_ROUNDS_WORDS.onTheCard }] : []),
          ...(wasRest ? [] : [{ severity: 'warn' as const, text: same.same ? `This changes the ${day.focus.toLowerCase()} already on ${day.day}.` : `This replaces the ${day.focus.toLowerCase()} that was on ${day.day}.` }]),
          // A HARD SESSION NEXT TO ONE OF HIS CLASSES SAYS SO (cardio-card-checks.ts): advise, then allow.
          ...(() => { const near = hardNextToClass(day.day, targetRpe, profile.concurrent_activities); return near ? [{ severity: 'warn' as const, text: near }] : [] })(),
        ],
        rationale: reason,
        reversible: true,
      },
    }
  }

  /** His words ask for more conditioning for his sport (sport-conditioning-ask.ts), read against his own sports. */
  const sportConditioningAsk = (said: string | null | undefined): boolean => {
    const sports = profile.concurrent_activities ?? []
    return asksSportConditioning(said ?? '', sports.map(a => a.name ?? '').filter(Boolean), sports.some(a => (a.days ?? []).length > 0))
  }

  /**
   * THE APP'S CONDITIONING WEEK AS ONE CARD (the lead's CSCS ruling, 5 Dec 2026; conditioning-week.ts): "Add these to my
   * plan" puts every session the answer named on its day, for the rest of the block, through the cardio-session road
   * (one Apply, one Undo). Built from the same function the answer was, so the card cannot name other days.
   */
  const buildConditioningWeekProposal = (): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: CardioSessionPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } => {
    const week = mesocycle.find(w => w.week_number === activeSession.liveWeek)
    if (!week) return { refusal: "I can't see this week of your plan just now, so nothing has changed." }
    const sessions = conditioningWeekFor(profile, weekShapeFrom(week)).sessions
    if (sessions.length === 0) return { refusal: 'There is no free day in your week to add it to without replacing a session. Tell me if you want that.' }
    const asPayload = (s: typeof sessions[number]) => ({ dayName: s.day, activity: s.activity, minutes: s.minutes, targetRpe: s.targetRpe, reason: s.reason, rounds: s.rounds })
    const [first, ...rest] = sessions
    return {
      scopeKey: `${profile.id}:propose_cardio_session:conditioning:${sessions.map(s => s.day).join(',')}:${week.week_number}`,
      preconditions: { days: sessions.map(s => s.day) },
      payload: { weekNumber: week.week_number, scope: 'permanent', ...asPayload(first), also: rest.map(asPayload), appSuggested: true },
      preImage: mesocycle,
      diff: {
        lead: ask(sessions.length === 1 ? 'add this session to your plan' : `add these ${sessions.length} sessions to your plan`),
        rows: sessions.map(s => ({ field: s.day, before: `${s.day}: rest`, after: `${s.day}: ${s.kind === 'hard' ? 'hard rounds' : 'easy'}, ${s.line}` })),
        unchanged: ['Every other day of your week'],
        implications: [
          { severity: 'info', text: SCOPE.restOfBlock },
          ...(sessions.some(s => s.rounds) ? [{ severity: 'info' as const, text: PLANNED_ROUNDS_WORDS.onTheCard }] : []),
        ],
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_train_today's card: "Add a weight session just for today" on a rest day (his report and ruling,
   * 28 Nov 2026, "The app should be able to do whatever I ask it but give reasons or advise around it"). The session
   * and the advice come from train-today.ts; Apply is the rest day card's own "Train anyway" (writeBorrowedDay), so
   * the screen and the coach borrow the same way. Today only; the plan does not change.
   */
  const buildTrainTodayProposal = (rawArgs: Record<string, unknown>): {
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: TrainTodayPayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string } => {
    const date = activeSession.date
    // A PAUSED PLAN CAN STILL TAKE A SESSION (28 Nov 2026, advise then allow; the screen's "Train it anyway" already
    // could): the card says it sits outside the pause and that nothing becomes due.
    const paused = isPausedOn(date, planPausedSince(profile.id))
    const todayName = new Date(`${date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
    const borrowed = readBorrowedDay(profile.id, date)
    const own = todayResolved.day
    const plan = planTrainToday({
      plan: planForDate(date),
      todayName,
      todayDate: date,
      week: trainingWeek.days,
      todayHasSession: !!borrowed || (own?.exercises.length ?? 0) > 0,
      todayFocus: borrowed ? `${borrowed}'s session` : own?.focus ?? null,
      borrowedOn: d => readBorrowedDay(profile.id, d),
      named: [rawArgs.session, rawArgs.day].filter(v => typeof v === 'string').join(' ') || null,
    })
    if (!plan.ok) return plan
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_train_today:${date}:${plan.day}`,
      preconditions: { date, day: plan.day },
      payload: { date, day: plan.day, focus: plan.focus, previous: borrowed },
      diff: {
        lead: ask(plan.lead),
        rows: [{ field: 'Today', before: 'Rest day', after: `${plan.day}'s ${plan.focus}` }],
        implications: [
          ...(paused ? [{ severity: 'info' as const, text: MOVE_WHILE_PAUSED }] : []),
          ...plan.advice.map(text => ({ severity: 'info' as const, text })),
        ],
        reversible: true,
      },
    }
  }

  /** What propose_lift_effort writes: the set as logged, the answer, and the answer before (for Undo). */
  type LiftEffortPayload = { input: SaveSetInput; rpe: number; oldRpe: number | null; past?: { label: string } }
  /**
   * Builds propose_lift_effort's card (Builder D's route, wired 28 Nov 2026): "that bench felt easy" put on today's lift
   * as the Exercise screen's own Too easy / About right / Too hard does (SetGrid's sayEffort): its last working set, as
   * logged, with that answer. Today only: the screen asks it today, and the chat writes through the same facade.
   */
  const buildLiftEffortProposal = async (rawArgs: Record<string, unknown>): Promise<{
    ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: LiftEffortPayload; diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string }> => {
    // AN EARLIER DAY (handover item 8, 28 Nov 2026): that day's own sets, through the same planner; only the answer is
    // written on that set (setPastSet), its time and numbers untouched.
    if (typeof rawArgs.date === 'string' && rawArgs.date.trim() && rawArgs.date.trim() !== activeSession.date) {
      const when = chatLogDay(rawArgs.date, true)
      if (when.kind === 'refused') return { ok: false, reason: when.say }
      if (when.kind !== 'past') return { ok: false, reason: "Tell me which day you did it." }
      const day = when
      // WHETHER THE SERVER ANSWERED (the lead's review, (d)): the day's own read says so; the phone's copy alone is not
      // enough to put an answer on a set or to judge which session is the lift's latest.
      const read = await readSetsForDate(profile.id ?? '', day.date, { includeRefused: false })
      if (read.source !== 'server') return { ok: false, reason: `I couldn't read what you logged on ${day.label}, so nothing was noted. Try again in a moment.` }
      const logs: ExerciseSetLog[] = read.rows
      const weekNo = getActiveMesocycleWeek(planCreatedAt ?? profile.created_at, new Date(`${day.date}T12:00:00`), mesocycle.length || 4)
      const thatDay = mesocycle.find(w => w.week_number === weekNo)?.days.find(d => d.day === day.dayName)
      const plan = planLiftEffort({
        logs, lift: String(rawArgs.lift ?? ''), said: String(rawArgs.felt ?? ''), dayWords: `on ${day.label}`,
        prescribedSets: name => { const e = thatDay?.exercises.find(x => x.name === name); return e ? Number(e.sets) || null : null },
        deloadWeek: !!mesocycle.find(w => w.week_number === weekNo)?.is_deload,
      })
      if (!plan.ok) return { ok: false, reason: plan.choices && plan.choices.length > 0 ? `${plan.reason} ${plan.choices.join(', ')}.` : plan.reason }
      const set = plan.set
      // ONLY THE LATEST SESSION OF A LIFT MOVES ITS NEXT WEIGHT (CSCS, mine): an answer about an older one is kept on
      // that day as history, and the card says so rather than promising a change it will not make.
      const exId = set.exercise_id ?? getExerciseId(set.exercise_name)
      // A FAILED READ IS SAID, never "nothing newer" (the re-review, SHOULD 10): offline the store answers from the queue.
      let latest: string | null
      try { latest = await getLastWorkingSessionDate(profile.id ?? '', activeSession.date, exId) }
      catch { return { ok: false, reason: `I couldn't check whether you've done ${plan.lift} since ${day.label}, so nothing was noted. Try again in a moment.` } }
      const newer = (!!latest && latest > day.date) || activeSession.logs.some(l => !l.is_warmup && (l.exercise_id ?? getExerciseId(l.exercise_name)) === exId)
      const input: SaveSetInput = {
        userId: profile.id ?? '', date: day.date, weekNumber: weekNo, day: day.dayName,
        exerciseId: exId, exerciseName: set.exercise_name,
        setNumber: set.set_number, weightKg: set.weight_kg, repsCompleted: set.reps_completed, unit: set.unit,
        isBodyweight: set.is_bodyweight, addedLoadKg: set.added_load_kg ?? null, isWarmup: false, dropIndex: 0,
      }
      const follow = plan.lead.slice(plan.lead.indexOf('?') + 1).trim()
      const note = newer ? `It's kept on ${day.label}; you've done ${plan.lift} since, so the next weight goes by that latest session.` : follow
      return {
        ok: true,
        scopeKey: `${profile.id}:propose_lift_effort:${day.date}:${plan.lift}`,
        preconditions: { date: day.date, lift: plan.lift },
        payload: { input, rpe: plan.rpe, oldRpe: set.rpe ?? null, past: { label: day.label } },
        diff: { lead: ask(`put **${plan.lift}** on ${day.label} down as ${plan.row.after}`), rows: [plan.row], implications: [{ severity: 'info', text: note }], reversible: true },
      }
    }
    const today = todayResolved.day
    const plan = planLiftEffort({
      logs: activeSession.logs,
      lift: String(rawArgs.lift ?? ''),
      said: String(rawArgs.felt ?? ''),
      dayWords: 'today',
      prescribedSets: name => { const e = today?.exercises.find(x => x.name === name); return e ? Number(e.sets) || null : null },
      deloadWeek: !!mesocycle.find(w => w.week_number === activeSession.liveWeek)?.is_deload,
    })
    // NO DAY NAMED, AND NOT ONE OF TODAY'S LIFTS (23 Dec 2026): "It's felt easy" tapped under the coach's own message about
    // a lift he last did on Monday. It goes on that lift's latest session, and the card names the day.
    if (!plan.ok) {
      const before = lastDayWithLift(recentLogsRef.current, String(rawArgs.lift ?? ''), activeSession.date)
      if (before && readLiftEffort(String(rawArgs.felt ?? '')) && !lastDayWithLift(activeSession.logs, String(rawArgs.lift ?? ''))) return buildLiftEffortProposal({ ...rawArgs, date: before })
    }
    if (!plan.ok) return { ok: false, reason: plan.choices && plan.choices.length > 0 ? `${plan.reason} ${plan.choices.join(', ')}.` : plan.reason }
    const set = plan.set
    const input: SaveSetInput = {
      userId: profile.id ?? '', date: activeSession.date, weekNumber: activeSession.liveWeek, day: activeSession.dayName,
      exerciseId: set.exercise_id ?? getExerciseId(set.exercise_name), exerciseName: set.exercise_name,
      setNumber: set.set_number, weightKg: set.weight_kg, repsCompleted: set.reps_completed, unit: set.unit,
      isBodyweight: set.is_bodyweight, addedLoadKg: set.added_load_kg ?? null, isWarmup: false, dropIndex: 0,
    }
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_lift_effort:${activeSession.date}:${plan.lift}`,
      preconditions: { date: activeSession.date, lift: plan.lift },
      payload: { input, rpe: plan.rpe, oldRpe: set.rpe ?? null },
      // The shared lead ("Want me to ...?"); the planner's own follow-on sentences (short of its sets, a deload week,
      // the next weight) go under it.
      diff: { lead: ask(`put **${plan.lift}** down as ${plan.row.after}`), rows: [plan.row], implications: [{ severity: 'info', text: plan.lead.slice(plan.lead.indexOf('?') + 1).trim() }], reversible: true },
    }
  }

  /** A past day's effort answer: only that set's effort column changes (the lead's MUST 3), never its time or numbers. */
  const writePastEffort = async (payload: LiftEffortPayload, rpe: number | null): Promise<boolean> => {
    if (!payload.past || !profile.id) return false
    const i = payload.input
    return setPastSet(profile.id, i.date, i.exerciseId, i.setNumber, { rpe }).catch(() => false)
  }

  /**
   * Builds propose_own_workout's card (advise-then-allow fix 13, 28 Nov 2026): a workout of his own, started now or
   * saved for a day, through the screen's own workout store (own-workout-offer.ts). Every exercise he named is
   * resolved and held to the hard stops; a move outside his kit or level goes in with the screen's warning.
   */
  /**
   * THE DAYS A WEEKLY ONE MAY GO ON, read now (the lead's second review, L3): her due date, the plan's end (from the
   * snapped plan start, the one every week count reads) and a running pause (the pause store App keeps). The card and
   * Apply both ask this, so a date that has stopped being allowed while the card sat is left off at Apply.
   */
  const repeatLimits = () => {
    const raw = planCreatedAt ?? profile.created_at
    const start = raw ? snapPlanStart(raw, mesocycle[0]?.days) : null
    return {
      dueDate: isPregnant(poolProfile) ? poolProfile.due_date ?? null : null,
      planEndsBefore: start && mesocycle.length > 0 ? addDays(getLocalDateString(new Date(start)), 7 * mesocycle.length) : null,
      pausedSince: planPausedSince(profile.id),
    }
  }
  /** The kit of the place he said he is, for his own list (N6): what he named, else bodyweight with no gym; else none. */
  const placeKitAllowance = (said?: string): ((eq: string) => boolean) | null => {
    const k = kitSaid(said)
    if (k && (k.pieces.length > 0 || k.none)) return kitAllowance(k.pieces)
    return saysNoGym(said) && !homeKitHolds(poolProfile, said) ? kitAllowance([]) : null
  }
  const buildOwnWorkoutProposal = (rawArgs: Record<string, unknown>, said?: string): {
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: OwnWorkoutPayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string } => {
    // ANY WORKOUT HIS WORDS ASK THE APP TO DESIGN (Builder E15's no-kit workout, and the designer, 18 Dec 2026,
    // workout-designer.ts): no gym where he is, kit he names, or a shape he names (a circuit, stations, intervals). The
    // app designs it from the plan session on that day, his minutes, his level as the app knows it, the kit he named
    // (this workout only) and the hard stops. The coach's own list is used only when HE named those exercises.
    // HIS LIST WINS (the lead's review, M8): when his words name every exercise in the coach's list, it is his list, even
    // when the coach also asked for a design.
    const hisList = itemsNamedByHim(rawArgs.items, said)
    const wantsDesign = !hisList && (rawArgs.design === 'no_kit' || rawArgs.design === 'designed' || designAsked(said))
    const when = workoutWhen(said ?? null, activeSession.date)
    const forDate = when && (when.kind === 'day' || when.kind === 'later') ? when.date
      : typeof rawArgs.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawArgs.date) ? rawArgs.date : activeSession.date
    // EVERY WEEK ON THE DAYS HE NAMED (the designer's recurrence, own-workout-repeat.ts): the dates are written out, so
    // each one can be moved or taken off on its own; a day he has already trained is never given one. HIS words name the
    // days; the coach's days only where his words ask for a repeat ("weekly", "every week"). And (the lead's review, H3)
    // never on or after her due date, after the plan ends, or inside a running pause: each left off is said.
    const weekdays = weekdaysSaid(said).length > 0 ? weekdaysSaid(said)
      : saysRecurring(said) && Array.isArray(rawArgs.weekdays) ? (rawArgs.weekdays as unknown[]).filter((d): d is number => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6) : []
    const repeat = weekdays.length > 0 ? repeatDates({
      weekdays, from: activeSession.date, trained: d => d === activeSession.date && activeSession.logs.length > 0, ...repeatLimits(),
    }) : null
    if (repeat && repeat.dates.length === 0) {
      const why = repeat.leftOff.pause > 0 ? 'pause' : repeat.leftOff.due > 0 ? 'due' : 'end'
      return { ok: false, reason: why === 'pause' ? "Your plan is paused, so there are no days to put it on. Resume your plan first, or I can set it up for one day." : why === 'due' ? "Every one of those days is from your due date on, when your plan pauses for your postnatal check, so I won't put it on them." : repeat.skipped > 0 && repeat.leftOff.end === 0 ? "You've already trained on those days." : 'Your plan ends before any of those days, so there are none to put it on.' }
    }
    // THE DESIGN IS FOR ITS LATEST DAY (H3): the stops tighten as a pregnancy goes on, so the last date's rules hold for all.
    const designDate = repeat ? repeat.dates[repeat.dates.length - 1] : forDate
    // A WEEKLY ONE IS FULL-BODY (CSCS, the lead's, 19 Dec 2026): it stands in for plan sessions week after week, so no
    // movement pattern may go missing on those days; a one-off keeps the day's own focus.
    const plannedDay = wantsDesign && !repeat ? sessionForDate({ date: forDate, plan: planForDate(forDate), moves: movesAround }).day : null
    const shape = formatSaid(said)
    const argFormat = ['circuit', 'intervals', 'strength', 'amrap', 'emom', 'fortime'].includes(String(rawArgs.format)) ? rawArgs.format as DesignFormat : null
    const argNum = (k: string) => typeof rawArgs[k] === 'number' && Number.isFinite(rawArgs[k] as number) ? Math.round(rawArgs[k] as number) : null
    // The person as they are in the plan week it is for (edit-week.ts): never "build up to" a move his own plan holds by then.
    const poolThen = poolIn(planWeeksOnDate(planCreatedAt ?? profile.created_at, repeat?.dates[0] ?? forDate, mesocycle.length)[0] ?? activeSession.liveWeek)
    const designed = wantsDesign ? designForProfile({
      profile: poolThen, exclusions: exerciseExclusions, date: designDate,
      planned: plannedDay && dayHasSession(plannedDay) ? { focus: plannedDay.focus, exercises: plannedDay.exercises.map(e => e.name) } : null,
      // THE MINUTES HE SAID ARE A CEILING (his live report, 18 Dec 2026): his own words with a unit first, then the coach's
      // number, then a bare number of his ("cut it to 30", H7), and only then his usual session length (60 at most).
      // AN AMRAP'S OR EMOM'S MINUTES SAID WITH IT ("a 20-minute AMRAP") are the block, the warm-up on top (circuit scoring).
      minutes: (shape.blockMinutes ? shape.blockMinutes + 5 : null) ?? minutesStated(said) ?? argNum('minutes') ?? minutesSaid(said) ?? Math.min(60, Math.round(getDurationBudgetSeconds(poolProfile.session_duration_preference || '45-60') / 60)),
      kit: kitSaid(said),
      // HIS KIT IS AT HOME (H7): a home-gym, minimalist or bodyweight trainee "at home" designs from his Profile kit.
      noGym: designHasNoGym(rawArgs.design, poolProfile, said),
      homeKit: homeKitHolds(poolProfile, said),
      jumpsAsked: asksForJumps(said),
      profileAllows: eq => { const a = allowedEquipmentFor(poolProfile); return !a || a.has(eq) },
      // HIS words decide the shape; the coach's only fill what he left unsaid.
      format: shape.format ?? argFormat ?? 'strength',
      stations: shape.stations ?? argNum('stations'), rounds: shape.rounds ?? argNum('rounds'),
      workSeconds: shape.work ?? argNum('work_seconds'), restSeconds: shape.rest ?? argNum('rest_seconds'),
      blockMinutes: shape.blockMinutes ?? null,
      ceilingKg: name => { const c = plannedWeightCeiling(name, poolProfile); return c.known ? c.kg : null },
    }) : null
    // A DESIGN ON A DAY HOLDING A PLAN SESSION ALWAYS ASKS INSTEAD OR AS WELL (his ruling 18 Dec 2026), "start" included:
    // it goes on the day, with its Start there.
    const todayHasSession = dayHasSession(sessionForDate({ date: activeSession.date, plan: planForDate(activeSession.date), moves: movesAround }).day)
    const offer = planOwnWorkoutOffer({
      mode: repeat || (designed && (rawArgs.mode !== 'start' || todayHasSession)) ? 'plan' : rawArgs.mode, name: designed ? designedName(rawArgs.name, designed) : rawArgs.name, date: repeat ? repeat.dates[0] ?? null : rawArgs.date ?? (designed ? forDate : undefined), items: designed ? designed.items : rawArgs.items,
      today: activeSession.date,
      // A day more than six ahead is named with its date ("Monday 29 Nov"), so a wrong date shows on the card.
      dayName: d => daysBetween(activeSession.date, d) <= 6 ? dayNameOf(d)
        : `${weekdayLong(d)} ${d.slice(0, 4) === activeSession.date.slice(0, 4) ? dayAndMonth(d) : datedWithYear(d)}`,
      resolve: said => {
        const r = resolveExerciseName(said, [])
        if (r.resolution === 'ambiguous') return { ambiguous: r.candidates.map(c => c.name) }
        return r.resolution === 'resolved' ? getExerciseEntry(r.exerciseName) ?? null : null
      },
      profile: poolThen, exclusions: exerciseExclusions,
      newId: () => `own-chat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      said,
      ...(repeat ? { checkDates: repeat.dates } : {}),
      designed: !!designed,
      // A MOVE HIS WORDS DID NOT NAME meets every designer stop (N7), and the kit of the place he named holds for his own
      // list too (N6): what he named, else bodyweight where he said there is no gym (the design's own allowance).
      namedByHim: name => itemsNamedByHim([{ exercise: name }], said),
      placeAllows: designed ? null : placeKitAllowance(said),
    })
    if (!offer.ok) return offer
    const p = offer.payload
    const todaySession = p.mode === 'start' && (todayResolved.day?.exercises.length ?? 0) > 0 ? todayResolved.day!.focus : null
    // A DAY THAT HOLDS A PLAN SESSION ASKS WHICH HE MEANS (Builder E15, 10 Dec 2026, "no time for the gym tomorrow
    // morning"): instead of it, through the day-swap road the "I'm doing X instead" card uses, or as well as it.
    const onDay = !repeat && p.mode === 'plan' && p.date ? sessionForDate({ date: p.date, plan: planForDate(p.date), moves: movesAround }) : null
    const replaces = onDay && p.date && dayHasSession(onDay.day) && !(p.date === activeSession.date && activeSession.logs.length > 0)
      ? { date: p.date, dayName: dayNameOf(p.date), focus: onDay.day!.focus }
      : null
    // A REPEATING ONE ASKS ONCE, WHEN IT IS SET UP (his ruling 18 Dec 2026, "keep asking instead or as well as each
    // time", with the plan's line for a recurring one): instead of the plan's session on each of its days that holds one,
    // or as well as them.
    const replacesAll = repeat ? repeat.dates.flatMap(d => {
      const r = sessionForDate({ date: d, plan: planForDate(d), moves: movesAround })
      return dayHasSession(r.day) ? [{ date: d, dayName: dayNameOf(d), focus: r.day!.focus }] : []
    }) : []
    const dayWord = replaces ? (replaces.date === activeSession.date ? "today's" : replaces.date === addDays(activeSession.date, 1) ? "tomorrow's" : `${replaces.dayName}'s`) : ''
    const c = designed?.circuit ?? null
    const kgOf = (name: string) => p.items.find(i => i.kind === 'lift' && i.name === name && i.weight)
    // A CIRCUIT'S ROWS ARE ITS STATIONS, each with its time (and a weight he named), in the order they are done.
    const circuitRows = c ? [
      { field: p.items[0]?.kind === 'cardio' ? p.items[0].activity : 'Warm-up', before: '', after: `${designed!.items[0]?.minutes ?? 5} min` },
      // A SCORED ONE'S ROWS ARE EACH STATION'S TARGET ("12 reps", "10 kcal"), not seconds (circuit scoring).
      ...c.stations.map((st, k0) => { const k = kgOf(st); return { field: st, before: '', after: `${c.scored ? c.scored.targets[k0] : `${c.workSeconds} s`}${k && k.kind === 'lift' ? ` at ${k.weight} kg` : ''}` } }),
    ] : null
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_own_workout:${p.mode}:${p.date ?? 'list'}:${p.name}`,
      preconditions: { mode: p.mode, date: p.date },
      payload: { ...p, ...(replaces ? { replaces } : {}), ...(designed && designHasNoGym(rawArgs.design, poolProfile, said) ? { noGym: true } : {}), ...(c ? { circuit: { stations: c.stations.length, rounds: c.rounds, workSeconds: c.workSeconds, restSeconds: c.restSeconds, names: c.stations, kg: c.stations.map(st => { const k = kgOf(st); return k && k.kind === 'lift' && k.weight ? Number(k.weight) || null : null }), ...(c.scored ? { scored: { format: c.scored.format, names: c.stations, targets: c.scored.targets, blockMinutes: c.scored.blockMinutes } } : {}) } } : {}), ...(repeat ? { repeatDates: repeat.dates, ...(replacesAll.length > 0 ? { replacesAll } : {}) } : {}) },
      diff: {
        lead: ask(offer.lead),
        rows: circuitRows ?? offer.lines.map(line => { const [field, ...rest] = line.split(' · '); return { field, before: '', after: rest.join(' · ') } }),
        implications: [
          ...offer.warnings.map(text => ({ severity: 'warn' as const, text })),
          ...offer.notes.map(text => ({ severity: 'info' as const, text })),
          ...(designed ? designed.notes.map(text => ({ severity: 'info' as const, text })) : []),
          ...(designed && repeat && designed.format === 'strength' ? [{ severity: 'info' as const, text: DESIGNER_WORDS.weeklyFullBody }] : []),
          // HOW LONG, AND FOR HOW LONG (his live report, 18 Dec 2026: he liked "Just today" on the kind card): the design's
          // own estimate, never over the minutes he has, and, standing in for a plan session, that it is that day only.
          ...(designed ? [{ severity: 'info' as const, text: `About ${designed.minutes} minutes.` }] : []),
          ...(designed && replaces ? [{ severity: 'info' as const, text: SCOPE.today(replaces.dayName) }] : []),
          ...(todaySession ? [{ severity: 'info' as const, text: `It's a separate workout: today's ${todaySession} stays on your plan.` }] : []),
          ...(repeat ? [{ severity: 'info' as const, text: DESIGNER_WORDS.repeat(weekdayList(weekdays), repeat.weeks) }, ...(repeat.skipped > 0 ? [{ severity: 'info' as const, text: DESIGNER_WORDS.repeatSkipped(repeat.skipped) }] : []),
            ...(['due', 'end', 'pause'] as const).filter(k => repeat.leftOff[k] > 0).map(k => ({ severity: 'info' as const, text: DESIGNER_WORDS.repeatLeftOff(repeat.leftOff[k], k) })),
            ...(replacesAll.length > 0 ? [{ severity: 'info' as const, text: DESIGNER_WORDS.repeatAsk(replacesAll.length) }] : [])] : []),
          // AS WELL AS IT HAS A COST (his 28 Nov ruling, "Allow, with a warning"): said before the choice.
          ...(replaces || replacesAll.length > 0 ? [{ severity: 'info' as const, text: DESIGNER_WORDS.alongsideCost }] : []),
          // WHAT IT DOES, NEVER HOW THE SCREEN WORKS (Builder E15: "sets in the boxes; nothing is logged until you tick").
          ...(replaces || repeat ? [] : [{ severity: 'info' as const, text: p.mode === 'start' ? 'It starts on Exercise now.' : p.date ? `It's on ${p.date === activeSession.date ? 'today' : dayNameOf(p.date)}, ready to start.` : 'It stays in your workouts, ready for any day.' }]),
        ],
        ...(replaces ? { editable: [{ field: 'scope', options: ['instead', 'alongside'], labels: { instead: `Instead of ${dayWord} ${replaces.focus}`, alongside: 'As well as it' } }] }
          : replacesAll.length > 0 ? { editable: [{ field: 'scope', options: ['instead', 'alongside'], labels: { instead: DESIGNER_WORDS.repeatInstead, alongside: 'As well as them' } }] } : {}),
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_rest_day's card.
   *
   * Resolves the date against the LIVE plan rather than trusting the model's
   * args: returns null when that day has no session prescribed (there is
   * nothing to rest from — 'rest' already), and null when the day is outside
   * a sane window, so a mis-parsed date can't quietly mark some random day in
   * March. Null means no card, and the caller says so in plain words instead.
   */
  const buildRestDayProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: RestDayPayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    const raw = typeof rawArgs.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawArgs.date)
      ? rawArgs.date
      : activeSession.date
    // A week either side of today. Wider than any phrasing the tool is meant
    // to handle ("today", "tomorrow"), narrow enough that a hallucinated year
    // never lands.
    const dayMs = 86_400_000
    const delta = (new Date(`${raw}T00:00:00`).getTime() - new Date(`${activeSession.date}T00:00:00`).getTime()) / dayMs
    if (!Number.isFinite(delta) || delta < -7 || delta > 7) return null

    const dayName = new Date(`${raw}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
    // THE SAME BLIND LOOKUP AS THE MOVE BUILDER HAD, failing worse: it returns
    // null, so a day holding a session that was MOVED here could not be marked
    // as a rest and the coach was given nothing at all to say about it. This is
    // also the "drop it" half of Ashley's ruling — dropping a twice-missed
    // session is exactly marking the day it sits on as a rest she chose, so
    // neither day counts against her and the work is not owed anywhere.
    const resolvedRest = sessionForDate({ date: raw, plan: planForDate(raw), moves: movesAround })
    const session = resolvedRest.day
    // Nothing prescribed, or a day that is already active recovery. Resting a
    // rest day is not a change, and a card offering one would be the app
    // inventing work so it can offer to cancel it.
    if (!dayHasSession(session)) return null

    const reason = typeof rawArgs.reason === 'string' && rawArgs.reason.trim() ? rawArgs.reason.trim() : undefined
    return {
      scopeKey: `${profile.id}:propose_rest_day:${raw}`,
      preconditions: { date: raw, dayName },
      payload: { date: raw, dayName, sessionFocus: session.focus, reason },
      diff: {
        lead: ask(`mark ${dayName} as a rest day you chose`),
        rows: [{ field: dayName, before: session.focus, after: 'Rest day' }],
        implications: [
          { severity: 'info', text: "It won't count as a missed session, and it won't count against your week." },
          { severity: 'info', text: 'The session itself stays on the plan — this marks the day, it does not delete the work.' },
        ],
        rationale: reason,
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_session_activity_swap's card — "I'm doing Muay Thai instead".
   *
   * Same window, same session lookup and same refusal as the rest-day builder
   * above, because it answers the same question about the same day: is there a
   * session here to change at all. The difference is only what replaces it.
   *
   * ASHLEY'S RULING, 15 Sep 2026, from three options: ASK FIRST, LIKE THE
   * OTHERS. This verb has existed since 25 Aug and wrote immediately; the
   * "record it, but confirm first" ruling landed on 31 Aug and never reached
   * it. On 15 Sep the coach told her it had swapped her day, with nothing to
   * tap, and she reported the chat as lying to her.
   */
  const buildSwapForActivityProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: SwapForActivityPayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    const activityName = typeof rawArgs.activity_name === 'string' ? rawArgs.activity_name.trim() : ''
    if (!activityName) return null

    const raw = typeof rawArgs.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawArgs.date)
      ? rawArgs.date
      : activeSession.date
    const dayMs = 86_400_000
    const delta = (new Date(`${raw}T00:00:00`).getTime() - new Date(`${activeSession.date}T00:00:00`).getTime()) / dayMs
    if (!Number.isFinite(delta) || delta < -7 || delta > 7) return null

    const dayName = new Date(`${raw}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
    const resolved = sessionForDate({ date: raw, plan: planForDate(raw), moves: movesAround })
    const session = resolved.day
    if (!dayHasSession(session)) return null

    // ONLY A FIGURE SHE ACTUALLY SAID. The server already refused the model's
    // invented numbers; this keeps the card honest about what it will log.
    const minutes = typeof rawArgs.duration_minutes === 'number' && Number.isFinite(rawArgs.duration_minutes)
      ? rawArgs.duration_minutes
      : null
    const rpe = typeof rawArgs.intensity_rpe === 'number' && Number.isFinite(rawArgs.intensity_rpe)
      ? rawArgs.intensity_rpe
      : null
    const planned = rawArgs.activity_planned === true

    const implications: import('@/lib/pending-actions-store').ProposalDiff['implications'] = [
      { severity: 'info', text: "It won't count as a missed session, and it won't count against your week." },
    ]
    // THE CARD PROMISES ONLY WHAT CONFIRM WILL DO. A class still to come has
    // no duration to log yet, and a duration she never stated is a number the
    // app invented — both were live defects on the old write path.
    if (!planned && minutes != null && minutes > 0) {
      implications.push({ severity: 'info', text: `I'll log the ${Math.round(minutes)} minutes towards your week too.` })
    } else if (planned) {
      implications.push({ severity: 'info', text: "Tell me how long it went afterwards and I'll log it." })
    }
    implications.push({ severity: 'info', text: 'The session itself stays on the plan — this marks the day, it does not delete the work.' })

    return {
      scopeKey: `${profile.id}:propose_session_activity_swap:${raw}`,
      preconditions: { date: raw, dayName },
      payload: { date: raw, dayName, activityName, sessionFocus: session.focus, durationMinutes: minutes, intensityRpe: rpe, activityPlanned: planned },
      diff: {
        lead: ask(`mark ${dayName} as ${activityName} instead of your lift`),
        rows: [{ field: dayName, before: session.focus, after: activityName }],
        implications,
        reversible: true,
      },
    }
  }

  /**
   * EATING OUT (his 12 Nov 2026 request and ruling, "Ask: light/normal/big"). The coach names the day and the meal; the
   * SIZE comes only from his own words in the message he sent (eatingOutSizeSaid), never from the coach's argument,
   * and when he has not said one THE APP ASKS, with the three as buttons whose words carry the size, the meal and the
   * day, so a tap answers it. The estimate on the card is the same one the meal sheet saves (eatingOutMacros).
   */
  const buildEatingOutProposal = async (rawArgs: Record<string, unknown>, userSaid: string): Promise<
    | { ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: { date: string; slot: MealSlotName; size: EatingOutSize }; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string }> => {
    const today = activeSession.date
    const date = typeof rawArgs.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawArgs.date) ? rawArgs.date : today
    const slotArg = String(rawArgs.meal_slot ?? 'dinner').toLowerCase()
    const slot = (['breakfast', 'lunch', 'dinner', 'snack'] as MealSlotName[]).find(s => s === slotArg) ?? 'dinner'
    if (!onEatingOut) return { ok: false, refusal: EATING_OUT_WORDS.notSaved }
    if (!onEatingOut.dates.includes(date)) return { ok: false, refusal: EATING_OUT_REFUSALS.outsideWindow }
    // A MEAL ALREADY EATEN IS NOT OFFERED (QA, 14 Nov 2026): the card asked, and Apply then refused. Said up front,
    // in the words the sheet uses, as a coach swap of an eaten meal already is.
    if (date === today && (await slotsEatenToday())?.includes(slot)) return { ok: false, refusal: EATING_OUT_REFUSALS.eaten(slot) }
    const dayWord = date === today ? "today's" : `${dayNameOf(date)}'s`
    const size = eatingOutSizeSaid(userSaid)
    if (!size) {
      const chipDay = date === today ? 'today' : `on ${dayNameOf(date)}`
      return { ok: false, refusal: `${EATING_OUT_WORDS.chatAsk(slot, dayWord)}\n[QUICK_REPLIES: ${EATING_OUT_SIZES.map(sz => `"${EATING_OUT_WORDS.chatChip(sz, slot, chipDay)}"`).join(' | ')}]` }
    }
    if (!macros) return { ok: false, refusal: EATING_OUT_REFUSALS.noTargets }
    const budget = computeSlotBudgets(macros, profile.meals_per_day, profile.include_snacks, skipsBreakfast(profile))[slot]
    if (!budget || !(budget.calories > 0)) return { ok: false, refusal: EATING_OUT_REFUSALS.noSuchMeal(slot) }
    const est = eatingOutMacros(budget, size)
    // WHAT ELSE IT CHANGES, read off the trial the meal sheet's write runs (a dinner out leaves no leftovers for the
    // next day's lunch), before the tap, as a swap's card does.
    let trial: Awaited<ReturnType<MealKnockOnFn>> | null = null
    if (onMealKnockOn) {
      try { trial = await onMealKnockOn(date, slot, eatingOutOption(slot, date, budget, size), true) }
      catch (err) { console.error('chat: the eating-out trial failed', err) }
    }
    const before = date === today
      ? (mealPlan.find(d => d.meal.toLowerCase() === slot)?.items?.[0] as { name?: string } | undefined)?.name ?? ''
      : upcomingMeals?.find(u => u.date === date)?.meals[slot] ?? ''
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_eating_out:${date}:${slot}`,
      preconditions: { date, slot },
      payload: { date, slot, size },
      diff: {
        lead: ask(`mark ${dayWord} ${slot} as eating out`),
        rows: [{ field: `${dayWord.replace(/^\w/, c => c.toUpperCase())} ${slot}`, before, after: showNumbers ? `${EATING_OUT_WORDS.label}, ${EATING_OUT_WORDS.sizeLabel[size].toLowerCase()} (${eatingOutRangeWords(est.calories)}, an estimate)` : `${EATING_OUT_WORDS.label}, ${EATING_OUT_WORDS.sizeLabel[size].toLowerCase()} (an estimate)` }],
        implications: [{ severity: 'info', text: 'The rest of the day fits around it, and it stays off your shopping list. Tell me what you order and I can estimate the real thing.' }, ...(trial?.lines ?? [])],
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_cardio_log's offer — ONE cardio activity she already did, logged as EXTRA (Sam live test,
   * 20 Oct 2026: "I went for a 40 minute run at lunch, about 6km, pretty hard" was offered as a replacement for
   * Tuesday's lift). The default keeps the lift. When that day's lifting session is still due with nothing logged,
   * a second button counts it as the day's workout, the screen's own "Count it as today's workout". The server
   * only sends minutes, effort and distance she said; nothing here fills a gap.
   */
  /**
   * THE CHAT'S ONE RULE FOR WHICH DAY (advise-then-allow fix 20): any day that has happened, from the plan's first day
   * on. The date is read as the coach SENT it: a string that is not a date is refused here, never read as today (the
   * 19 Nov defect, where a dropped date wrote onto today).
   */
  // A date that is not a string is not "no date": it is refused, never read as today. The plan's first day is the floor
  // for SETS only (they file under a plan week); a walk or a run before the plan began is just a walk or a run.
  const chatLogDay = (raw: unknown, sets = false) => logDayFor(raw == null ? null : typeof raw === 'string' ? raw : '?', activeSession.date, sets ? planStartDate(planCreatedAt ?? profile.created_at) : null)

  const buildCardioLogProposal = (rawArgs: Record<string, unknown>):
    | { ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: CardioLogPayload; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string } => {
    // ANY DAY THAT HAS HAPPENED (his 28 Nov 2026 ruling, advise-then-allow fix 20): the chat's one rule for which day.
    const when = chatLogDay(rawArgs.date)
    if (when.kind === 'refused') return { ok: false, refusal: when.say }
    const date = when.kind === 'past' ? when.date : activeSession.date
    const effort = (['easy', 'steady', 'hard'] as const).find(e => e === rawArgs.effort) as EffortKey | undefined
    if (!effort) return { ok: false, refusal: 'How hard did that feel — easy, steady or hard?' }
    const activityName = typeof rawArgs.activity_name === 'string' ? rawArgs.activity_name.trim().replace(/^\w/, c => c.toUpperCase()) : ''
    const minutes = Math.round(Number(rawArgs.duration_minutes))
    if (!activityName) return { ok: false, refusal: 'What did you do, and for how long?' }
    if (!isPlausibleCardioDuration(minutes)) return { ok: false, refusal: `How long was the ${activityName.toLowerCase()}?` }
    const km = Number(rawArgs.distance_km)
    const distanceKm = Number.isFinite(km) && isPlausibleDistanceKm(km) ? km : null
    const intensityRpe = rpeToStore(effort)
    const dayName = when.kind === 'past' ? when.words : dayNameOf(date)
    const isToday = when.kind === 'today'
    const session = sessionForDate({ date, plan: planForDate(date), moves: movesAround }).day
    const dayState = trainingWeek.days.find(d => d.date === date)?.state
    // Only real work is offered as the day's workout (his ruling 27 Nov 2026, "Only ask after real work"): the same
    // rule as the Today card, so an easy walk told to the coach is logged as extra with no second button.
    const countableFocus = session && session.exercises.length > 0 && dayState === 'due' && couldReplaceASession([{ duration_minutes: minutes, intensity_rpe: intensityRpe }]) ? session.focus : null
    const line = cardioReadback({ activity: activityName, minutes, rpe: intensityRpe, distanceKm })
    const dayWord = isToday ? 'today' : dayName
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_cardio_log:${date}:${activityName}:${minutes}`,
      preconditions: { date },
      payload: { date, dayName, activityName, durationMinutes: minutes, intensityRpe, distanceKm, countableFocus },
      diff: {
        lead: ask(`log your ${activityName.toLowerCase()} ${isToday ? 'for today' : `on ${dayName}`}`),
        rows: [{ field: activityName, before: '', after: line.replace(`${activityName} · `, '') }],
        implications: countableFocus
          ? [{ severity: 'info', text: `${countableFocus} stays on ${isToday ? "today's" : `${dayName}'s`} plan, unless you count this as the workout.` }]
          : [],
        // THE DEFAULT IS EXTRA WORK; counting it as the day's workout is the second button, offered only while the
        // session is still due (her 20 Oct words: "offer 'count it as today's workout' as the option").
        ...(countableFocus
          ? { editable: [{ field: 'scope', options: ['extra', 'instead'], labels: { extra: 'Log it', instead: `Count it as ${dayWord === 'today' ? "today's" : `${dayName}'s`} workout` } }] }
          : {}),
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_circuit_score's card (circuit scoring, 19 Dec 2026): the score of TODAY's designed circuit, read by the
   * app from his words (scoreSaid), never the model's numbers. The circuit is the round the timer holds for today, else the
   * newest designed circuit applied in this chat for today. Its stations are never logged from here: only weights he
   * writes on the sheet go to history.
   */
  const buildCircuitScoreProposal = (said: string | null):
    | { ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string } => {
    const today: string = activeSession.date ?? ''
    const id = profile.id ?? ''
    const live = timers.roundConfig?.planned?.date === today ? timers.roundConfig : null
    const fromChat = [...messages].reverse().map(m => m.receipt?.kind === 'propose_own_workout' && m.status !== 'failed' ? m.receipt.result?.circuit : null)
      .find(cc => !!cc && cc.date === today) ?? null
    // AND ONE HE SCORED ALREADY, OR HAS ON TODAY (22 Dec 2026): "it was 4 plus 6, not 4" an hour later named a circuit the
    // timer had let go of and the chat no longer held.
    const scored = circuitScores(id).find(r => r.date === today)
    const onToday = [...loadOwnWorkouts(id).filter(w => w.date === today).reverse(), ...ownPlans(id).filter(p => p.onDates.includes(today)).map(p => workoutFromPlan(p, today, 'live', '', () => []))]
      .map(w => ownCircuitView(w)).find(v => !!v)
    const config = live ?? (fromChat ? circuitRoundConfig(fromChat, 0) : null) ?? (scored ? configOfRecord(scored) : null) ?? (onToday ? circuitRoundConfig(onToday.onDay, 0) : null)
    if (!config?.planned) return { ok: false, refusal: CIRCUIT_SCORE_WORDS.coachNone }
    const format = circuitFormatOf(config)
    const roundsOf = format === 'emom' ? config.rounds : format === 'rounds' ? Math.round(config.rounds / Math.max(1, config.stations?.length ?? 1)) : null
    const score = scoreSaid(said, format, roundsOf, format === 'fortime' ? config.workSeconds : null)
    if (!score || !scoreIsValid(score)) return { ok: false, refusal: CIRCUIT_SCORE_WORDS.coachUnread(format) }
    const name = config.planned.activity
    const shown = splitActivity(name).name
    const key = sameWorkoutKey(format, config.stations ?? [])
    const length = circuitLength(format, runOf(config, null, 0))
    // ONE SCORE A DAY: a second one told to the coach changes today's, never logs the workout twice.
    const before = scoreOnDay(circuitScores(id), name, today, key)
    const last = lastScoreFor(circuitScores(id), key, today, length, before?.id)
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_circuit_score:${today}:${name}`,
      preconditions: { date: today },
      payload: { date: today, name, config, score },
      diff: {
        lead: ask(before ? CIRCUIT_SCORE_WORDS.coachChange(shown, scoreLine(before.score), scoreLine(score)) : CIRCUIT_SCORE_WORDS.coachLead(shown, scoreLine(score))),
        rows: [{ field: 'Score', before: before ? scoreLine(before.score) : '', after: scoreLine(score) }],
        implications: [{ severity: 'info' as const, text: compareLine(last, score, length) }],
      },
    }
  }

  /**
   * Builds propose_circuit_log's card — a workout made of timer blocks (Ashley's ruling A,
   * 8 Oct 2026). Each block becomes the same cardio row the round timer's sheet writes (her block
   * name, the shape in the note, the minutes by the timer's own rule), and when she said it
   * replaced the session AND that session is still due, the same day swap the screen's "Count it
   * as today's workout" makes. The server only builds this from rounds, times and an effort she
   * stated; nothing here fills a gap.
   */
  const buildCircuitLogProposal = (rawArgs: Record<string, unknown>):
    | { ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: CircuitLogPayload; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string } => {
    const when = chatLogDay(rawArgs.date)
    if (when.kind === 'refused') return { ok: false, refusal: when.say }
    const date = when.kind === 'past' ? when.date : activeSession.date
    const effort = (['easy', 'steady', 'hard'] as const).find(e => e === rawArgs.effort) as EffortKey | undefined
    if (!effort) return { ok: false, refusal: 'How hard did that feel overall — easy, steady or hard?' }
    const raw = Array.isArray(rawArgs.blocks) ? rawArgs.blocks as Record<string, unknown>[] : []
    const blocks: CircuitLogPayload['blocks'] = []
    for (const b of raw) {
      const name = typeof b.activity_name === 'string' ? b.activity_name.trim() : ''
      const rounds = Number(b.rounds), work = Number(b.work_seconds), rest = Number(b.rest_seconds ?? 0)
      if (!name || !Number.isInteger(rounds) || rounds < 1 || rounds > 100 || !(work > 0) || work > 3600 || !(rest >= 0) || rest > 3600) continue
      const config = { rounds, workSeconds: Math.round(work), restSeconds: Math.round(rest) }
      const seconds = rounds * config.workSeconds + (rounds - 1) * config.restSeconds
      blocks.push({ activityName: name, ...config, durationMinutes: Math.max(1, Math.round(seconds / 60)), shape: blockShape(config) })
    }
    if (blocks.length === 0) return { ok: false, refusal: 'What did each block look like — how many rounds, and how long each?' }
    const dayName = when.kind === 'past' ? when.words : dayNameOf(date)
    const session = sessionForDate({ date, plan: planForDate(date), moves: movesAround }).day
    const dayState = trainingWeek.days.find(d => d.date === date)?.state
    const replaces = rawArgs.replaced_session === true && !!session && session.exercises.length > 0 && dayState === 'due'
    const swapName = replaces ? circuitName(blocks.map(b => b.activityName)) : null
    const implications: import('@/lib/pending-actions-store').ProposalDiff['implications'] = [
      { severity: 'info', text: `Each block goes on your week as ${effortLabel(effort).toLowerCase()} work.` },
    ]
    if (replaces) implications.push({ severity: 'info', text: `It counts as ${dayName}'s workout instead of ${session!.focus}. The session stays on the plan if you still want it.` })
    // SAID "INSTEAD", AND IT CANNOT COUNT (no session still due that day): said on the card, never dropped quietly.
    // A day outside this week is not in the week the app reads, so no reason is claimed for it.
    else if (rawArgs.replaced_session === true) implications.push({ severity: 'info', text: trainingWeek.days.some(d => d.date === date) ? `It goes on ${dayName} as extra work: there's no session still due that day for it to count as.` : `It goes on ${dayName} as extra work.` })
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_circuit_log:${date}:${blocks.map(b => `${b.activityName}/${b.shape}`).join('|')}`,
      preconditions: { date },
      payload: { date, dayName, blocks, intensityRpe: rpeToStore(effort), swapName, sessionFocus: replaces ? session!.focus : null },
      diff: {
        lead: ask(replaces ? `log this as ${dayName}'s workout` : `log this workout on ${dayName}`),
        rows: blocks.map(b => ({ field: b.activityName, before: '—', after: b.shape })),
        implications,
        reversible: true,
      },
    }
  }

  /** The next day a session on `fromDate` could move to this training week, by the move card's own rules, or null. */
  const missedMoveOffer = (fromDate: string): { date: string; dayName: string } | null => {
    const target = resolveMoveTarget({
      fromDate,
      requestedDate: null,
      todayDate: activeSession.date,
      plan: planForDate(fromDate),
      weekOf: (d: string) => getActiveMesocycleWeek(
        planCreatedAt ?? profile.created_at,
        new Date(`${d}T12:00:00`),
        mesocycle.length > 0 ? mesocycle.length : 4,
      ),
      existing: movesAround,
    })
    return target.ok ? { date: target.date, dayName: target.dayName } : null
  }

  /**
   * Builds propose_missed_session's card — "I missed it".
   *
   * Its own builder, not a flag on the rest-day one: Ashley's ruling of
   * 10 Sep 2026 is that a missed day stays missed, so the two must never
   * share a payload or a column. Same window and same "is there a session
   * to have missed" check as the rest card. A day that has not happened yet
   * cannot have been missed — that is a move or a rest, and the refusal
   * says so.
   */
  /**
   * Builds propose_session_delete's card (his ruling 29 Nov 2026, "Delete, with Undo"; his live chat: "Delete todays
   * logged weight session" got directions to a swipe that does not exist). The session logged on that day is found,
   * and the card says Session history's own question ("Delete Monday 14 Sep's session, 4 sets? Its cardio stays.")
   * before Apply. Apply and Undo are the screen's own functions (session-delete.ts). Any day that has happened:
   * deleting a log is not an edit of the plan.
   */
  const buildSessionDeleteProposal = async (rawArgs: Record<string, unknown>): Promise<{
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: SessionDeletePayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string }> => {
    const when = chatLogDay(rawArgs.date)
    if (when.kind === 'refused') return { ok: false, reason: refusalToTakeOff(when.say) }
    const date = when.kind === 'past' ? when.date : activeSession.date
    const dayWord = when.kind === 'today' ? 'today' : `on ${when.words}`
    if (!profile.id) return { ok: false, reason: NOT_LOADED_YET }
    // A ROW IS NOT A SESSION (the lead's review of round 6, MUST 1): this table also holds the day's notes (missed,
    // rested, moved, swapped), and deleting one undid a move or wiped a "missed" while the card said "0 sets". A session
    // is a row with working sets in it, as Session history lists it (exercise-history.ts); anything else is refused.
    // One reader for this card and the day's own delete (session-delete.ts findLoggedSessionOn, 5 Dec 2026).
    const { findLoggedSessionOn } = await import('@/lib/session-delete')
    const found = await findLoggedSessionOn(profile.id, date)
    if (found === 'unreadable') return { ok: false, reason: "I couldn't reach your sessions just then, so nothing was changed. Try again in a moment." }
    const session = found
    const working = found?.working ?? 0
    if (!session) return { ok: false, reason: `There's no weights session logged ${dayWord}, so there's nothing to delete.` }
    let hasCardio = false
    try { hasCardio = (await getCardioLogsForDateMerged(profile.id, date)).length > 0 } catch { /* the question just leaves the cardio line out */ }
    const title = sessionTitle({ date })
    // A testing-week session set the weights for the weeks after it, and they stay (Builder A's trace, 29 Nov 2026):
    // said before the tap. The sentences after the question are the screen's own (deleteSessionQuestion), never a copy.
    const testingWeek = isTestingWeekDate(mesocycle, planCreatedAt ?? profile.created_at, date)
    const sameAsTheScreen = deleteSessionQuestion(title, working, hasCardio, testingWeek)
    const afterTheQuestion = sameAsTheScreen.slice(sameAsTheScreen.indexOf('?') + 1)
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_session_delete:${session.id}`,
      preconditions: { date, sessionId: session.id },
      payload: { date, sessionId: session.id, title, working },
      diff: {
        // HIS ONE GRAMMAR (15 Sep 2026, ask()): "Want me to delete Wednesday 16 Sep's session, 20 sets?", with the screen's
        // own cardio line when the day has some (session-delete-words.ts says the same on Session history).
        lead: `${ask(`delete ${title}'s session, ${working} set${working === 1 ? '' : 's'}`)}${afterTheQuestion}`,
        rows: [{ field: title, before: `${working} set${working === 1 ? '' : 's'} logged`, after: 'Deleted' }],
        implications: [{ severity: 'info', text: 'Your plan stays as it is. You can undo it.' }],
        reversible: true,
      },
    }
  }

  /**
   * Builds propose_cardio_remove's card — "take today's Walk · 5 min · Easy off your log" (27 Nov 2026, his report:
   * "I accidentally added a walk today. Remove it", and the coach could only search the session's exercises). The
   * log is found on the day by his words (matchLoggedActivity); the card names it before Apply, and Apply removes it
   * through the same function as the row's Remove on Exercise. Any day that has happened (fix 20); nothing else changes.
   */
  const buildCardioRemoveProposal = async (rawArgs: Record<string, unknown>): Promise<{
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: CardioRemovePayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string }> => {
    const when = chatLogDay(rawArgs.date)
    if (when.kind === 'refused') return { ok: false, reason: refusalToTakeOff(when.say) }
    const date = when.kind === 'past' ? when.date : activeSession.date
    const delta = when.kind === 'today' ? 0 : -1
    const dayWord = when.kind === 'today' ? 'today' : when.words
    const said = String(rawArgs.activity ?? '').trim()
    let logs: CardioLogView[] = []
    try { if (profile.id) logs = await getCardioLogsForDateMerged(profile.id, date) } catch { /* said below */ }
    const lineOf = (l: CardioLogView) => cardioLineAs(l, l.activity_name || 'Activity')
    // "I can't see", never "there's nothing": off the network the read falls back to the phone's copy, which keeps 60 days.
    if (logs.length === 0) return { ok: false, reason: `I can't see anything logged ${delta === 0 ? 'today' : `on ${dayWord}`} to take off.` }
    const hits = matchLoggedActivity(said, logs)
    if (hits.length === 0) return { ok: false, reason: `I couldn't find "${said || 'that'}" logged ${delta === 0 ? 'today' : `on ${dayWord}`}. It has: ${logs.map(lineOf).join(', ')}.` }
    if (hits.length > 1) return { ok: false, reason: `${delta === 0 ? 'Today' : dayWord} has ${hits.length} of those: ${hits.map(lineOf).join(' and ')}. Which one?` }
    const log = hits[0]
    const line = lineOf(log)
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_cardio_remove:${date}:${log.id ?? log.clientId ?? line}`,
      preconditions: { date, logId: log.id ?? null, clientId: log.clientId ?? null },
      payload: { date, dayWord, line, log },
      diff: {
        lead: ask(`take **${line}** off ${delta === 0 ? "today's" : `${dayWord}'s`} log`),
        rows: [{ field: delta === 0 ? 'Today' : dayWord, before: line, after: 'Removed' }],
        implications: [{ severity: 'info', text: 'Nothing else changes: your plan and your sessions stay as they are.' }],
        reversible: true,
      },
    }
  }

  const buildMissedSessionProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: MissedSessionPayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    const raw = typeof rawArgs.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawArgs.date)
      ? rawArgs.date
      : activeSession.date
    const dayMs = 86_400_000
    const delta = (new Date(`${raw}T00:00:00`).getTime() - new Date(`${activeSession.date}T00:00:00`).getTime()) / dayMs
    if (!Number.isFinite(delta) || delta < -7 || delta > 0) return null
    const dayName = new Date(`${raw}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
    const resolvedDay = sessionForDate({ date: raw, plan: planForDate(raw), moves: movesAround })
    const session = resolvedDay.day
    if (!dayHasSession(session)) return null
    const reason = typeof rawArgs.reason === 'string' && rawArgs.reason.trim() ? rawArgs.reason.trim() : undefined
    // THE CARD OFFERED A MOVE IN WORDS AND NOTHING TO TAP (Ashley, 10 Nov 2026, on his phone: "it asks if I want it
    // later. But doesn't offer that, I can only apply to mark it missed"). The day it could go is the move's own
    // answer (resolveMoveTarget, the same call the move card makes), so the button names a day the move will accept,
    // and tapping it asks for that move: its own card, its own Apply. No free day left, no button, and the sentence
    // says so instead of promising one.
    const moveTo = missedMoveOffer(raw)
    return {
      scopeKey: `${profile.id}:propose_missed_session:${raw}`,
      preconditions: { date: raw, dayName },
      payload: { date: raw, dayName, sessionFocus: session.focus, reason },
      diff: {
        lead: ask(`mark ${dayName}'s ${session.focus} as missed`),
        rows: [{ field: dayName, before: session.focus, after: 'Missed' }],
        implications: [
          { severity: 'info', text: "It counts as a missed session this week. That's the honest record, not a punishment." },
          moveTo
            ? { severity: 'info', text: `Or I can move it to ${moveTo.dayName} instead, so it still gets done this week.` }
            : { severity: 'info', text: "There's no free day left this training week to move it to." },
        ],
        rationale: reason,
        reversible: true,
        ...(moveTo ? {
          alternativesLead: 'Or instead',
          alternatives: [{ label: `Move it to ${moveTo.dayName}`, note: '', prompt: `Move ${dayName}'s ${session.focus} to ${moveTo.dayName} instead of marking it missed` }],
        } : {}),
      },
    }
  }

  /**
   * Builds propose_session_move's card — "I'll do it tomorrow".
   *
   * THE SERVER NEVER PICKS THE DAY. It reports the two dates the user
   * described; where the session may actually land is resolved HERE, against
   * the live plan, by session-move.ts — the same discipline
   * buildRestDayProposal states for itself, and the reason a model that has
   * seen a stale plan cannot put two sessions on one day.
   *
   * Returns the refusal text rather than a bare null, because every one of
   * these has a different answer and "I couldn't do that" for all four is the
   * catch-all this repo spent roadmap item 6 removing.
   */
  const trainedOnDate = (date: string): boolean => date === activeSession.date
    ? activeSession.logs.some(l => !l.own && !l.is_warmup)
    : ['done', 'partial'].includes(trainingWeek.days.find(d => d.date === date)?.state ?? '')

  /** Both on one day: the session as a workout of its own beside the day's. Built from the plan, never as his words. */
  const sessionAsOwnWorkout = (session: WorkoutDay, date: string) => buildOwnWorkoutProposal({ mode: 'plan', name: session.focus, date,
    items: session.exercises.filter(ex => !isMovementPrepRow(ex)).map(ex => ({ exercise: ex.name, sets: ex.sets, reps: ex.reps, ...(ex.suggested_load_kg ? { weight_kg: ex.suggested_load_kg } : {}) })) })

  /** A session onto the day he named: trading places when that day has one (planDayChange), with every day it touches said. */
  const anyDayMove = (rawArgs: Record<string, unknown>, fromDate: string, toDate: string, said?: string): ReturnType<typeof buildSessionMoveProposal> => {
    const day = (d: string) => sessionForDate({ date: d, plan: planForDate(d), moves: movesAround }).day
    const from = fromDate
    // SWAPPED WITH A REST DAY: the only session of the two is the other day's, so that is the one that moves.
    // Only on a swap: "move Saturday's workout to today", with nothing on Saturday, is told so and never turned round.
    const other = /\b(?:swap|switch|trade)\w*\b/i.test(said ?? '') && !dayHasSession(day(from)) && dayHasSession(day(toDate)) && from >= activeSession.date && from !== toDate
    if (other) return anyDayMove(rawArgs, toDate, from)
    const change = planDayChange({ fromDate: from, toDate, todayDate: activeSession.date, planFor: planForDate, existing: movesAround, trainedOn: trainedOnDate, markOn: d => markedDay(trainingWeek.days.find(c => c.date === d)),
      weekOf: (d: string) => getActiveMesocycleWeek(planCreatedAt ?? profile.created_at, new Date(`${d}T12:00:00`), mesocycle.length > 0 ? mesocycle.length : 4) })
    if (!change.ok) {
      const list = trainingWeek.days.filter(d => !trainedOnDate(d.date) && dayHasSession(day(d.date))).map(d => `${d.dayName} ${day(d.date)!.focus}`).join(', ')
      return { ok: false, reason: `${change.message}${list ? ` Still to train this week: ${list}.` : ''}` }
    }
    const { displaced } = change
    const onDay = change.toDate === activeSession.date ? 'today' : `on ${change.toDayName}`
    const cost = dayChangeCost(change, d => { const x = day(d); return dayHasSession(x) ? x.focus : null })
    const alsoDoing = parseAlsoDoing(rawArgs)
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_session_move:${change.homeDate}:${change.toDate}`,
      preconditions: { fromDate: from, toDate: change.toDate },
      payload: { fromDate: change.homeDate, toDate: change.toDate, fromDayName: change.homeDayName, toDayName: change.toDayName, sessionFocus: change.focus, writes: change.writes, clears: change.clears, displaced, sitsOn: change.sitsOn,
        reason: typeof rawArgs.reason === 'string' && rawArgs.reason.trim() ? rawArgs.reason.trim() : undefined, ...(alsoDoing ? { alsoDoing } : {}) },
      diff: {
        lead: `${alsoDoing ? `${alsoDoingLeadClause(alsoDoing).trim()} ` : ''}${ask(dayChangeAsk(change, activeSession.date))}`,
        rows: [
          // The day it LEFT, for a plain move: the day that would otherwise read as missed.
          ...(displaced ? [] : [{ field: dayNameOf(change.sitsOn), before: change.focus, after: `Moved to ${change.toDayName}` }]),
          { field: change.toDayName, before: displaced?.focus ?? (day(change.toDate)?.focus || 'Rest day'), after: change.focus },
          ...(displaced?.date ? [{ field: displaced.dayName!, before: displaced.changedPlaces ? change.focus : (day(displaced.date)?.focus || 'Rest day'), after: displaced.focus }] : []),
          ...(alsoDoing ? [alsoDoingRow(alsoDoing)] : []),
        ],
        implications: [
          ...(isPausedOn(change.toDate, planPausedSince(profile.id)) ? [{ severity: 'info' as const, text: MOVE_WHILE_PAUSED }] : []),
          ...(change.clears ? [{ severity: 'warn' as const, text: clearedMarkLine(change.clears, change.toDayName)! }] : []),
          ...(cost ? [{ severity: 'warn' as const, text: cost }] : []),
          ...(displaced && !displaced.date ? [{ severity: 'warn' as const, text: `There's no free day left this week for ${displaced.focus}, so it sits out until next week.` }] : []),
          ...(alsoDoing ? [{ severity: 'info' as const, text: alsoDoingImplication(alsoDoing) }] : []),
          { severity: 'info' as const, text: `${displaced?.date === change.sitsOn ? '' : `${dayNameOf(change.sitsOn)} won't count as a missed session. `}This week only: your plan itself is unchanged.` },
        ],
        ...(displaced ? { alternatives: [{ label: `Do both ${onDay}`, note: 'More work in one go, so less recovery.', prompt: `Do both ${onDay}: ${change.focus} as well as ${displaced.focus}` }], alternativesLead: 'Or instead' } : {}),
        reversible: true,
      },
    }
  }

  const buildSessionMoveProposal = (rawArgs: Record<string, unknown>, said?: string): {
    ok: true
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: SessionMovePayload
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { ok: false; reason: string } => {
    const iso = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
    const fromDate = iso(rawArgs.from_date) ?? activeSession.date
    const requestedDate = iso(rawArgs.to_date)

    // THE DAY HE NAMED IS THE DAY IT GOES ON (31 Dec 2026), whether or not it has a session: planDayChange, the one planner
    // the day menu and the missed-session card use. No day named keeps the next free day, below.
    if (requestedDate) return anyDayMove(rawArgs, fromDate, requestedDate, said)

    const target = resolveMoveTarget({
      fromDate,
      requestedDate,
      todayDate: activeSession.date,
      // THE ORIGIN'S OWN PLAN WEEK (27 Oct 2026): a move stays inside its week, so that week's days decide it.
      plan: planForDate(fromDate),
      // The mesocycle week a date falls in, from the same function every
      // other surface uses — so "the same week" means one thing in this app.
      weekOf: (d: string) => getActiveMesocycleWeek(
        planCreatedAt ?? profile.created_at,
        new Date(`${d}T12:00:00`),
        mesocycle.length > 0 ? mesocycle.length : 4,
      ),
      existing: movesAround,
    })
    const fromDayName = new Date(`${fromDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
    if (!target.ok) {
      // TWO TAPS, NOT A TYPED SENTENCE. Ashley's ruling, 9 Sep 2026, on a
      // session that has already been moved once and missed again: ask, and
      // let her choose between moving it on and dropping it. A question with
      // no buttons under it makes her type the answer, which is the part of
      // the old loop that was tiring even when the words were right.
      //
      // These ride the same [QUICK_REPLIES] channel every other chip in this
      // chat uses: the tag is stripped from the bubble and rendered as
      // buttons, and tapping one sends its words as an ordinary message. That
      // is the point — "Move it to Friday" arrives as a day she NAMED, which
      // is what takes the move through instead of asking the same question
      // again. The words are chosen to match the two the coach's own
      // instructions already recognise ("shift today's to Thursday" is a
      // move; "take today off" is a rest day), so no prompt change and no
      // function deploy.
      const chips = target.reason === 'moved_in'
        ? [
            ...(target.nextFree ? [`Move it to ${target.nextFree.dayName}`] : []),
            `Take ${fromDate === activeSession.date ? 'today' : fromDayName} off instead`,
          ]
        // THE SAME TWO ANSWERS, for the day the session LEFT. Ashley, 11 Sep
        // 2026, from the live app: naming Tuesday after Tuesday's session had
        // gone to Wednesday was a flat refusal with nothing to tap, twice.
        //
        // THE CHIPS NAME WEDNESDAY, NOT TUESDAY, and that is the whole trick.
        // A chip reading "Move Tuesday's session to Saturday" would arrive as
        // the same request that produced this question and ask it again —
        // the loop the 9 Sep ruling exists to remove. Naming the day it
        // actually sits on takes the ordinary path, which already rewrites
        // the original move rather than stacking a second one.
        : target.reason === 'already_moved'
        ? [
            ...(target.nextFree ? [`Move ${target.movedTo.dayName}'s session to ${target.nextFree.dayName}`] : []),
            `Take ${target.movedTo.dayName} off instead`,
          ]
        : []
      return {
        ok: false,
        reason: chips.length > 0
          ? `${target.message}\n[QUICK_REPLIES: ${chips.map(c => `"${c}"`).join(' | ')}]`
          : target.message,
      }
    }
    // THE SECOND NAIVE LOOKUP, and it sat directly behind the first. Even once
    // resolveMoveTarget could see a session that had been moved onto this day,
    // `liveWeekDays.find(d => d.day === fromDayName)` could not — so the card
    // would still have refused, and would have named the work after the day it
    // landed on rather than the day it came from.
    const originResolved = sessionForDate({ date: fromDate, plan: planForDate(fromDate), moves: movesAround })
    const session = originResolved.day
    if (!dayHasSession(session)) {
      return { ok: false, reason: `There's no session on ${fromDayName} to move.` }
    }
    // A re-move rewrites the ORIGINAL move rather than chaining a second one.
    const trueFromDate = target.remapFrom ?? fromDate
    const trueFromDayName = target.remapFrom
      ? new Date(`${target.remapFrom}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' })
      : fromDayName

    const reason = typeof rawArgs.reason === 'string' && rawArgs.reason.trim() ? rawArgs.reason.trim() : undefined
    // What they are doing INSTEAD today, when the same message said so — the
    // server forwards it with a duration only if stated and the timing read
    // from their words (session-move.ts explains the shape).
    const alsoDoing = parseAlsoDoing(rawArgs)
    const payload: SessionMovePayload = {
      fromDate: trueFromDate,
      toDate: target.date,
      fromDayName: trueFromDayName,
      toDayName: target.dayName,
      sessionFocus: session.focus,
      ...(target.asWanted ? {} : { requestedDayName: target.requestedDayName, ...(target.requestedWhyNot ? { requestedWhyNot: target.requestedWhyNot } : {}) }),
      reason,
      ...(alsoDoing ? { alsoDoing } : {}),
    }
    // Said out loud, in the app's words, from the day THIS code resolved.
    // A question until she taps: nothing has moved when this is read.
    // WHY THAT DAY, THEN THE ASK. Ashley's grammar of 15 Sep 2026 is "Want me
    // to X?", and this card also has to explain which day it picked and why —
    // so the reason goes first and the question last.
    //
    // THE ORDER IS NOT COSMETIC, and I had it the other way round first: the
    // ask led, the reason trailed, and `test:session-move` went red on "every
    // lead ends as a question, after any passenger clause". That check was
    // pinned on the old wording and had to be re-anchored regardless — but the
    // property underneath it was right and mine was wrong. A card whose last
    // sentence is an explanation leaves a person reading prose when they are
    // looking for the thing to answer; the question belongs against the
    // buttons.
    // THE TRUE REASON the day they named was not used (his live test, 14 Nov 2026): it was never "already has a
    // session" for a day that had gone or sat in another training week.
    const whyNot = target.asWanted || !target.requestedDayName ? null
      : target.requestedWhyNot === 'gone' ? `${target.requestedDayName} has already gone`
      : target.requestedWhyNot === 'other_week' ? `${target.requestedDayName} is in a different training week`
      : target.requestedWhyNot === 'moved_in' ? `${target.requestedDayName} already has another day's session moved onto it`
      : `${target.requestedDayName} already has a session`
    const leadBase = !whyNot
      ? `${target.dayName}'s free, so ${trueFromDayName} won't count as missed.`
      : `${whyNot}, so ${target.dayName} is the next day free — and ${trueFromDayName} won't count as missed.`
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_session_move:${trueFromDate}:${target.date}`,
      preconditions: { fromDate, toDate: target.date },
      payload,
      diff: {
        lead: `${leadBase}${alsoDoing ? alsoDoingLeadClause(alsoDoing) : ''} ${ask(`put ${trueFromDayName}'s ${session.focus} on ${target.dayName}`)}`,
        // THE TRUE ORIGIN ON THE CARD TOO, not just in the sentence above it.
        // Caught in the browser, 10 Sep 2026: on a session that had already
        // been moved once, the lead read "I'll put Wednesday's Upper Pull &
        // Core there" while the row underneath said THURSDAY — the day it
        // happened to be sitting on. Confirming rewrites the original record,
        // so afterwards Thursday is an ordinary rest day and Wednesday is the
        // day the session left: the row was describing a state that would
        // never exist. A day the session merely passed through is never the
        // day at risk of counting as missed either, which is why the
        // implication below moved with it.
        rows: [
          { field: trueFromDayName, before: session.focus, after: `Moved to ${target.dayName}` },
          // WHAT THE DAY HOLDS NOW, read off it (QA, 14 Nov 2026: Active Recovery read "Nothing scheduled").
          { field: target.dayName, before: (() => {
            const there = sessionForDate({ date: target.date, plan: planForDate(target.date), moves: movesAround }).day
            return there?.plannedActivity ? (there.focus || 'Active recovery') : there && there.exercises.length > 0 ? there.focus : 'Rest day'
          })(), after: session.focus },
          ...(alsoDoing ? [alsoDoingRow(alsoDoing)] : []),
        ],
        implications: [
          ...(!whyNot
            ? []
            : [{ severity: 'info' as const, text: `${whyNot}, so this goes to ${target.dayName} — the next day that's free.` }]),
          { severity: 'info' as const, text: `${trueFromDayName} won't count as a missed session, and your week still owes the same number of sessions.` },
          ...(alsoDoing ? [{ severity: 'info' as const, text: alsoDoingImplication(alsoDoing) }] : []),
          { severity: 'info' as const, text: 'The plan itself is unchanged — this moves one session, this week only.' },
        ],
        // THE COACH'S OWN NOTE IS NOT PRINTED on a move card (QA, 14 Nov 2026: "wants to train on Sunday instead" read
        // as the app talking about him); the lead already says what is moving and why.
        reversible: true,
      },
    }
  }

  /**
   * Audit §2.4 — builds propose_schedule_change's diff.
   *
   * The card shows the days, not the exercises. A schedule change re-runs the
   * whole generator from the live week forward, so the after-image of every
   * slot doesn't exist until confirm — and putting a guessed one on the card
   * would be exactly the fabrication buildExerciseSwapProposal's own comment
   * refuses. What IS knowable and worth showing: which days, and how many
   * weeks get rebuilt.
   *
   * Returns null on a no-op (the requested days are the days they already
   * train) and on a request for zero days — "stop training entirely" is not a
   * schedule change the coach should be able to propose.
   */
  const buildScheduleChangeProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: ScheduleChangePayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    const raw = Array.isArray(rawArgs.training_days) ? rawArgs.training_days : []
    const known = new Map((profile.training_days ?? []).map(d => [d.day.toLowerCase(), d.day]))
    // Resolve against the profile's OWN day spelling rather than trusting the
    // model's — an unrecognised day is dropped, and if that leaves nothing
    // the proposal doesn't happen at all.
    const wanted = [...new Set(raw.map(d => known.get(String(d).trim().toLowerCase())).filter((d): d is string => !!d))]
    if (wanted.length === 0 || mesocycle.length === 0) return null

    const before = (profile.training_days ?? []).filter(d => d.available).map(d => d.day)
    if (before.length === wanted.length && before.every(d => wanted.includes(d))) return null

    const startWeek = activeSession.liveWeek
    const weeksAhead = mesocycle.filter(w => w.week_number >= startWeek).length
    if (weeksAhead === 0) return null

    const implications: { severity: 'info' | 'warn'; text: string }[] = [
      { severity: 'info', text: `Rebuilds ${weeksAhead} week${weeksAhead === 1 ? '' : 's'} from week ${startWeek} on. ${SCOPE.historyKept}` },
    ]
    if (wanted.length !== before.length) {
      implications.push({
        severity: 'warn',
        text: `Going from ${before.length} to ${wanted.length} day${wanted.length === 1 ? '' : 's'} changes the split — the same work doesn't just move, it gets rebalanced.`,
      })
    }

    return {
      scopeKey: `${profile.id}:propose_schedule_change:${wanted.slice().sort().join(',')}:${startWeek}`,
      preconditions: { before, wanted, startWeek },
      payload: { trainingDays: wanted, fromWeek: startWeek, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`move you to training ${wanted.join(', ')}`),
        rows: [{ field: 'Training days', before: before.join(', ') || 'none', after: wanted.join(', ') }],
        implications,
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  // THE LASTING TWIN OF THE SHORTEN CARD. Its whole job is to be the one the
  // user meant: the two requests are one word apart and both carry minutes,
  // so this refuses rather than guesses when the length is already set.
  const buildSessionLengthProposal = (
    rawArgs: Record<string, unknown>,
  ): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: SessionLengthPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    // Validated against the real option list, never the model's spelling —
    // an unrecognised band is dropped and the proposal does not happen. Same
    // rule as the style card, and for the same reason: the enum is the app's,
    // not the model's.
    const wantedOpt = DURATION_OPTIONS.find(o => o.value === String(rawArgs.minutes ?? '').trim())
    if (!wantedOpt || mesocycle.length === 0) return null
    const beforeValue = profile.session_duration_preference
    if (wantedOpt.value === beforeValue) return null
    const beforeOpt = DURATION_OPTIONS.find(o => o.value === beforeValue)

    const startWeek = activeSession.liveWeek
    const weeksAhead = mesocycle.filter(w => w.week_number >= startWeek).length
    if (weeksAhead === 0) return null

    const shorter = getDurationBudgetSeconds(wantedOpt.value) < getDurationBudgetSeconds(beforeValue)
    return {
      scopeKey: `${profile.id}:propose_session_length:${wantedOpt.value}:${startWeek}`,
      preconditions: { before: beforeValue, wanted: wantedOpt.value, startWeek },
      payload: { sessionDuration: wantedOpt.value, fromWeek: startWeek, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`move your sessions to ${wantedOpt.label}`),
        rows: [{ field: 'Session length', before: beforeOpt?.label ?? String(beforeValue), after: wantedOpt.label }],
        implications: [
          { severity: 'info', text: `Rebuilds ${weeksAhead} week${weeksAhead === 1 ? '' : 's'} from week ${startWeek} on. ${SCOPE.historyKept}` },
          // THE POINT OF THE RULING, said before the tap. Trimming and
          // rebuilding are different things and she chose the second.
          { severity: 'warn', text: shorter
            ? 'Your sessions get rebuilt to fit — fewer exercises and sets, not the same ones with the end cut off.'
            : 'Your sessions get rebuilt to use the extra time properly, rather than leaving it over.' },
        ],
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * A RUNNING GOAL TOLD TO THE COACH (his 13 Nov 2026 strategy, slice 6). Every value is checked against the app's own
   * list, never the model's spelling. A race date is the coach's to ask (his ruling of 13 Nov 2026) and COUNTS BACK:
   * when the goal cannot be reached safely by then, the card sets the biggest one that can and says so; when not even
   * 20 minutes non-stop can, there is no card and the refusal says why.
   */
  const buildRunningGoalProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: RunningGoalPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | { refusal: string } | null => {
    const raw = String(rawArgs.goal ?? '').trim()
    const asked = raw === 'none' ? null : isRunningGoal(raw) ? raw : undefined
    if (asked === undefined || mesocycle.length === 0) return null
    const dateRaw = typeof rawArgs.race_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawArgs.race_date) ? rawArgs.race_date : null
    if (dateRaw && dateRaw <= activeSession.date) return { refusal: `That date has already gone by, so I've not set it. Tell me the race date as it is on the entry, and I'll count back from it.` }
    const base = typeof rawArgs.base_minutes === 'number' && Number.isFinite(rawArgs.base_minutes) && rawArgs.base_minutes > 0 && rawArgs.base_minutes <= 300
      ? Math.round(rawArgs.base_minutes) : (profile.running_base_minutes ?? null)
    let goal = asked
    const notes: { severity: 'info' | 'warn'; text: string }[] = []
    if (goal && dateRaw) {
      const weeks = weeksBetween(activeSession.date, dateRaw)
      const reach = reachableByRace(goal, weeks, { baseMinutes: base, age: profile.age })
      if (!reach) return { refusal: `${raceDateWords(dateRaw)} is ${weeks} week${weeks === 1 ? '' : 's'} away, and building safely to even 20 minutes non-stop takes longer than that from where you are. I can set a running goal without the date, and you can run that day as a walk-run.` }
      if (reach !== goal) {
        notes.push({ severity: 'warn', text: `${runningGoalLabel(goal)} by ${raceDateWords(dateRaw)} would mean building up faster than is safe from where you are, so this sets ${runningGoalLabel(reach).toLowerCase()} for that day instead.` })
        goal = reach
      }
      notes.push({ severity: 'info', text: `The last two weeks before ${raceDateWords(dateRaw)} are lighter, so you arrive fresh.` })
    }
    const before = isRunningGoal(profile.running_goal) ? profile.running_goal : null
    if (goal === before && (dateRaw ?? null) === (profile.running_race_date ?? null) && base === (profile.running_base_minutes ?? null)) return null
    const startWeek = activeSession.liveWeek
    const weeksAhead = mesocycle.filter(w => w.week_number >= startWeek).length
    if (weeksAhead === 0) return null
    if (goal) {
      const available = (profile.training_days ?? []).filter(d => d.available).map(d => d.day)
      const split = chooseRunningDays(available, goal)
      if (split.runDays.length === 0) return { refusal: "With one training day a week there's no room for runs beside your lifting. Add a day and I can build running in." }
      notes.unshift({ severity: 'info', text: `Runs on ${split.runDays.map(r => r.day).join(', ')}; lifting on ${split.liftDays.join(', ') || 'none of your days'}. Minutes and effort only, building up week by week.` })
    }
    return {
      scopeKey: `${profile.id}:propose_running_goal:${goal ?? 'none'}:${dateRaw ?? ''}:${base ?? ''}:${startWeek}`,
      preconditions: { before, beforeRaceDate: profile.running_race_date ?? null, beforeBase: profile.running_base_minutes ?? null, startWeek },
      payload: { runningGoal: goal, raceDate: goal ? dateRaw : null, baseMinutes: base, fromWeek: startWeek, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(goal ? `build running into your plan: ${runningGoalLabel(goal).toLowerCase()}` : 'take running out of your plan'),
        rows: [
          { field: 'Running goal', before: before ? runningGoalLabel(before) : 'None', after: goal ? runningGoalLabel(goal) : 'None' },
          ...(goal && dateRaw ? [{ field: 'Race day', before: profile.running_race_date ? raceDateWords(profile.running_race_date) : 'None', after: raceDateWords(dateRaw) }] : []),
        ],
        implications: notes,
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  const buildStyleChangeProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: StyleChangePayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    // Validate against the real option list, never the model's spelling —
    // an unrecognised style is dropped and the proposal doesn't happen.
    // OFFERED, not merely known: a style the pickers no longer show (combat,
    // by Ashley's August 2026 ruling) cannot be proposed here either. The
    // `before` label below still reads the full list, so someone already on
    // it sees their own style named on the card that moves them off it.
    const wantedOpt = OFFERED_STYLE_OPTIONS.find(o => o.value === String(rawArgs.training_style ?? '').trim().toLowerCase())
    if (!wantedOpt || mesocycle.length === 0) return null
    const beforeValue = profile.training_style ?? 'hybrid'
    if (wantedOpt.value === beforeValue) return null
    const beforeOpt = STYLE_OPTIONS.find(o => o.value === beforeValue)

    const startWeek = activeSession.liveWeek
    const weeksAhead = mesocycle.filter(w => w.week_number >= startWeek).length
    if (weeksAhead === 0) return null

    return {
      scopeKey: `${profile.id}:propose_style_change:${wantedOpt.value}:${startWeek}`,
      preconditions: { before: beforeValue, wanted: wantedOpt.value, startWeek },
      payload: { trainingStyle: wantedOpt.value, fromWeek: startWeek, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`switch you to ${wantedOpt.label}`),
        rows: [{ field: 'Training style', before: beforeOpt?.label ?? beforeValue, after: wantedOpt.label }],
        implications: [
          { severity: 'info', text: `Rebuilds ${weeksAhead} week${weeksAhead === 1 ? '' : 's'} from week ${startWeek} on. ${SCOPE.historyKept}` },
          { severity: 'warn', text: 'The exercises and rep ranges change, not just the name — this is a different programme from here on.' },
        ],
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * "I want to build muscle instead of losing fat" — builds
   * propose_goal_change's card. The sibling of the style card above, and
   * everything structural is deliberately identical: a lasting profile-column
   * change that the plan has to follow, validated against the app's own
   * option list rather than the model's spelling.
   *
   * WHAT IS DIFFERENT IS THE FOOD ROW, and it is the reason this card exists
   * rather than reusing the style one. The goal is the only profile field
   * that is an input to BOTH the plan generator and the calorie calculation,
   * so it is the only change where "rebuild your plan" describes half of what
   * happens. Ashley's ruling, 17 Sep 2026, from three options: training and
   * food, from this week — and stated before the tap, which is this row.
   *
   * The numbers are NOT quoted here, and that is on purpose rather than
   * laziness. computeTargets needs body metrics that may be missing, and the
   * targets move through App's own macro effect once the write lands — so a
   * figure on this card would be a second, independently-computed copy of
   * something the app is about to compute properly. The app's standing rule
   * is that it never shows a number it would have to invent; naming the
   * direction is honest and naming a calorie count would not be.
   */
  /**
   * "MY MEALS DON'T ADD UP TO MY CALORIES ANY MORE" — the coach's half of
   * Ashley's 17 Sep ruling, built from the SAME verdict the Nutrition tab
   * renders rather than a second opinion about the same day.
   *
   * Returns null in the one case that matters: the app says a resize would
   * not help. The engine refuses when the day already fits, when nothing can
   * be resized, and — the case worth naming — when the day is the wrong SHAPE
   * rather than the wrong size, where a proportional resize reaches the
   * calorie target by dragging protein further out than it started. A card
   * there would be an offer of harm with a Confirm button on it, so there is
   * no card and the coach says so in words instead.
   *
   * The payload is deliberately tiny and carries no portions. The write runs
   * through App's own handler against the plan as it stands at confirm time,
   * which is the same deferral the swap card already makes — the numbers on
   * the card are real, and the write re-reads rather than replaying them.
   */
  /**
   * The four slot names, capitalised. A local copy of MealPlan's SLOT_LABEL
   * rather than an import of it: importing a meal-screen component into the
   * chat bundle for four words would drag the whole meal UI into this chunk,
   * and test:bundle's re-download ceiling is the thing that would notice —
   * after the fact, as a number nobody could explain. Four words is the
   * cheaper duplicate.
   */
  const REFIT_SLOT_LABEL: Record<MealSlotName, string> = {
    breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack',
  }

  /**
   * THE CARD FOR A FAT-LOSS CHANGE (11 Dec 2026). Nothing comes from the model but the choice: the reading, the trim,
   * the step target and the break's dates are the app's (fat-loss-trend.ts), the ones Nutrition's offer shows, so the
   * coach cannot offer a change the screen would not. With no reading, or a choice the reading does not offer, no card:
   * the app's own line instead (the log first, or what it does offer).
   */
  const buildFatLossProposal = (rawArgs: Record<string, unknown>): { ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; diff: import('@/lib/pending-actions-store').ProposalDiff } | { ok: false; refusal: string } => {
    const r = fatLossTrend
    if (!r) return { ok: false, refusal: FAT_LOSS_NOTHING_TO_CHANGE }
    if (r.options.length === 0) return { ok: false, refusal: fatLossLine(r) }
    // The coach says "more" for calories added back (a word, not an internal name, in its instructions).
    const said = typeof rawArgs.choice === 'string' ? rawArgs.choice : ''
    const choice = said === 'more' ? 'add_back' : said
    const option = r.options.find(o => o.kind === choice) ?? (r.options.length === 1 ? r.options[0] : null)
    if (!option) return { ok: false, refusal: fatLossLine(r) }
    const n = (v: number) => Math.round(v).toLocaleString('en-GB')
    // Every calorie figure is the one he SEES (targetAfter, after the macro split), the same the screen's line quotes.
    const numbers = profile.show_numbers !== false
    const row = option.kind === 'steps'
      ? { field: 'Daily steps', before: `${n(r.stepTarget)}`, after: `${n(option.stepTarget ?? 0)}`, note: r.stepsBaseline != null ? `your 14-day average is ${n(r.stepsBaseline)}` : undefined }
      : !numbers
        ? { field: 'Daily food', before: 'as now', after: option.kind === 'trim' ? 'a little less' : option.kind === 'add_back' ? 'a little more' : 'maintenance', note: option.kind === 'break' ? `until ${option.breakUntil}, then back` : undefined }
        : { field: 'Daily calories', before: `${n(r.targetKcal)} kcal`, after: `${n(option.targetAfter ?? r.targetKcal)} kcal`, note: option.kind === 'break' ? `maintenance until ${option.breakUntil}, then back` : undefined }
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_fat_loss_change:${r.today}:${option.kind}`,
      preconditions: { today: r.today, step: r.step },
      payload: { option, today: r.today, step: r.step },
      diff: {
        lead: ask(optionLabel(option, numbers, r).toLowerCase()),
        rows: [row],
        unchanged: option.kind === 'steps' ? ['Your calories and meals.'] : ['Your meals: their amounts follow the new target.'],
        rationale: typeof rawArgs.origin_verbatim_quote === 'string' ? rawArgs.origin_verbatim_quote : undefined,
        reversible: true,
      },
    }
  }

  const buildMealRefitProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: Record<string, unknown>
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    if (!mealRefit || !mealRefit.needed || mealRefit.resized.length === 0) return null
    const before = Math.round(mealRefit.before.totals.calories)
    const after = Math.round(mealRefit.after.totals.calories)
    return {
      // Keyed on the day's BEFORE state, so two asks about the same drifted
      // day collapse onto one proposal instead of stacking two cards.
      scopeKey: `${profile.id}:propose_meal_refit:${before}`,
      preconditions: { beforeCalories: before },
      payload: { beforeCalories: before, afterCalories: after, slots: mealRefit.resized.map(r => r.slot) },
      diff: {
        lead: ask('resize today\'s meals so they add up to your targets'),
        rows: mealRefit.resized.map(r => ({
          field: REFIT_SLOT_LABEL[r.slot],
          before: `${Math.round(r.before.calories)} kcal`,
          after: `${Math.round(r.after.calories)} kcal`,
          note: r.name,
        })),
        unchanged: ['The meals themselves, their names and their foods — only the amounts move.'],
        implications: mealRefit.couldNotFix
          ? [{ severity: 'warn', text: mealRefit.couldNotFix }]
          : undefined,
        rationale: typeof rawArgs.origin_verbatim_quote === 'string' ? rawArgs.origin_verbatim_quote : undefined,
        reversible: false,
      },
    }
  }

  /**
   * THE CARD FOR "MORE OPTIONS FOR EVERY MEAL". Nothing about which meals are
   * short, by how many, or when the new ones start comes from the model: the
   * app holds the pools and the shopping list, so the coach cannot offer a
   * top-up the Nutrition tab's button would refuse. No card, and a reason,
   * when there is nothing to add or the list cannot be read.
   */
  const buildMealTopUpProposal = async (rawArgs: Record<string, unknown>): Promise<
    | { ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string }
  > => {
    if (!mealTopUp) return { ok: false, refusal: MORE_MEALS.refusals.noBody }
    if (mealTopUp.building) return { ok: false, refusal: MORE_MEALS.refusals.building }
    // Meal order, not alphabetical: breakfast, lunch, dinner, snack.
    const slots = (['breakfast', 'lunch', 'dinner', 'snack'] as MealSlotName[]).filter(s => (mealTopUp.needs[s] ?? 0) > 0)
    if (slots.length === 0) {
      return { ok: false, refusal: mealTopUp.crowded.length > 0 ? MORE_MEALS.refusals.crowded : MORE_MEALS.refusals.full(DEFAULT_POOL_SIZE) }
    }
    const start = onMealTopUpStart ? await onMealTopUpStart() : null
    if (!start) return { ok: false, refusal: MORE_MEALS.refusals.listUnreadable }
    return {
      ok: true,
      // Keyed on the meals and the day, so two asks for the same top-up
      // collapse onto one card instead of stacking two.
      scopeKey: `${profile.id}:propose_meal_top_up:${slots.join(',')}:${start.from}`,
      preconditions: { slots, from: start.from },
      payload: { slots, needs: mealTopUp.needs, from: start.from, startLabel: start.label },
      diff: {
        lead: ask(slots.some(s => mealTopUp.fewFit[s] !== undefined && mealTopUp.fewFit[s]! < (mealTopUp.have[s] ?? 0)) ? MORE_MEALS.leadFit : MORE_MEALS.lead),
        // A meal short on fit reads "2 of 7 fit" to "up to 5 of 10 fit"; one
        // short only on count reads "5 options" to "7 options", as before.
        rows: slots.map(slot => ({ field: REFIT_SLOT_LABEL[slot], ...MORE_MEALS.row(mealTopUp.fewFit[slot], mealTopUp.have[slot] ?? 0, mealTopUp.needs[slot] ?? 0, mealTopUp.deep) })),
        unchanged: [MORE_MEALS.unchanged],
        implications: [
          { severity: 'info', text: start.beyondStrip ? MORE_MEALS.startsLate(start.label) : MORE_MEALS.starts(start.label) },
          { severity: 'info', text: MORE_MEALS.takesAMoment },
        ],
        // M62, the coach's half of the Nutrition offer: a start past the day strip offers "start them tomorrow and
        // update my shopping list" beside the plain yes, through the same run the screen's button calls.
        ...(start.beyondStrip
          ? { editable: [{ field: 'scope', options: ['as-planned', 'tomorrow'], labels: { 'as-planned': 'Apply', tomorrow: MORE_MEALS.sooner } }] }
          : {}),
        rationale: typeof rawArgs.origin_verbatim_quote === 'string' ? rawArgs.origin_verbatim_quote : undefined,
        reversible: false,
      },
    }
  }

  /**
   * START THE PLAN AGAIN — the coach's half of the offer the Exercise tab makes after a
   * very long break (her ruling, 8 Oct 2026: offer, never automatic). The break comes from
   * the same measurement the card makes, so the coach cannot offer a restart the screen
   * would not; and the confirm calls App's one function, the same one the button calls.
   */
  const buildPlanRestartProposal = (rawArgs: Record<string, unknown>):
    | { ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string } => {
    const lastDate = breakStatus.band !== 'none' ? addDays(activeSession.date, -breakStatus.daysAway) : null
    const planStart = planCreatedAt ? getLocalDateString(new Date(planCreatedAt)) : null
    // OR THE PLAN HAS RUN ITS COURSE (23 Dec 2026): its last week used to go on for ever, with nothing to say what comes next.
    const finished = !!planStart && mesocycle.length > 0 && activeSession.date >= addDays(planStart, mesocycle.length * 7)
    if (!onRestartPlan || (!finished && !restartStillOffered(breakStatus.band, lastDate, planStart))) {
      return { ok: false, refusal: breakStatus.band === 'restart' ? PLAN_RESTART.alreadyStarted : PLAN_RESTART.notNow(breakStatus.daysAway) }
    }
    const total = mesocycle.length > 0 ? mesocycle.length : 4
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_plan_restart:${activeSession.date}`,
      preconditions: { band: breakStatus.band },
      payload: { daysAway: breakStatus.daysAway },
      diff: {
        lead: ask(finished ? PLAN_RESTART.nextLead : PLAN_RESTART.lead),
        rows: [{ field: 'Plan', before: finished ? `At the end of its ${total} weeks` : `Week ${activeSession.liveWeek} of ${total}`, after: `Week 1 of ${total}, starting today` }],
        unchanged: [PLAN_RESTART.unchanged],
        implications: [{ severity: 'info', text: PLAN_RESTART.calibration }],
        rationale: typeof rawArgs.origin_verbatim_quote === 'string' ? rawArgs.origin_verbatim_quote : undefined,
        reversible: false,
      },
    }
  }

  /**
   * SMARTER BLOCKS (his 15 Dec 2026 "Offer, one tap"; smart-blocks-controller.ts). The card is the Exercise card's
   * controller's trial, word for word: what the app saw and the one change; Apply and Undo go through the same
   * controller. Nothing to offer is said so and builds no card.
   */
  const buildBlockDecisionProposal = async (rawArgs: Record<string, unknown>):
    Promise<{ ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string }> => {
    if (!smartBlocks) return { ok: false, refusal: SMART_BLOCK_WORDS.nothing }
    const t = await smartBlocks.plan()
    if (t.kind !== 'offer') return { ok: false, refusal: t.text }
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_block_decision:${t.key}`,
      preconditions: { key: t.key },
      payload: { key: t.key, offer: t.offer, yes: t.yes, no: t.no },
      diff: {
        lead: `${t.saw} ${ask(t.verb)}`,
        rows: [{ field: 'Plan', before: 'As it is', after: t.yes }],
        unchanged: [],
        implications: [{ severity: 'info', text: t.change }],
        rationale: typeof rawArgs.origin_verbatim_quote === 'string' ? rawArgs.origin_verbatim_quote : undefined,
        reversible: t.offer !== 'reset',
      },
    }
  }

  /**
   * THE READINESS CHECK-IN, BY CHAT (his 15 Dec 2026 "When signs look off"; readiness-controller.ts). The APP reads how
   * he feels from HIS OWN MESSAGE (readinessFromWords), with this morning's taps, and runs the Exercise card's decision:
   * a lighter session is the same offer (Apply / Undo through the same controller); "train as planned" and a pain word
   * (the app's triage question) are said in the app's words and build no card.
   */
  const buildReadinessProposal = async (rawArgs: Record<string, unknown>, said: string):
    Promise<{ ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string }> => {
    if (!readiness) return { ok: false, refusal: READINESS_WORDS.noSession }
    const t = await readiness.fromChat(said)
    if (t.kind !== 'offer') return { ok: false, refusal: t.text }
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_readiness_lighter:${t.key}`,
      preconditions: { key: t.key },
      payload: { key: t.key },
      diff: {
        lead: `${t.saw} ${ask(t.verb)}`,
        rows: t.lines.map(l => ({ field: 'Today', before: 'As planned', after: l })),
        unchanged: [],
        implications: [{ severity: 'info', text: t.change }],
        rationale: typeof rawArgs.origin_verbatim_quote === 'string' ? rawArgs.origin_verbatim_quote : undefined,
        reversible: true,
      },
    }
  }

  /**
   * UPDATE MY PLAN TO THE LATEST VERSION (his ruling 11 Dec 2026; plan-update.ts). The card is App's one controller's
   * trial, word for word, the same the Exercise line and Profile's row show; Apply and Undo go through the same
   * controller. An up-to-date plan, or an update that would change nothing, is said so and builds no card.
   */
  const buildPlanUpdateProposal = async (rawArgs: Record<string, unknown>):
    Promise<{ ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string }> => {
    if (!planUpdate) return { ok: false, refusal: PLAN_UPDATE_WORDS.noPlan }
    const t = await planUpdate.plan()
    if (t.kind !== 'offer') return { ok: false, refusal: t.text }
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_plan_update:${t.fromDate}`,
      preconditions: { fromWeek: t.fromWeek, fromDate: t.fromDate },
      payload: { seedKey: t.seedKey, fromWeek: t.fromWeek, fromDate: t.fromDate, planCreatedAt: planCreatedAt ?? profile.created_at },
      diff: {
        lead: ask('update your plan to the latest version'),
        rows: [{ field: 'Plan', before: 'Built with an older version', after: 'The latest version, from today' }],
        unchanged: [t.position, t.stays],
        implications: [{ severity: 'info', text: t.summary }, { severity: 'info', text: t.counts }, { severity: 'info', text: t.why }, ...t.lines.map(text => ({ severity: 'info' as const, text }))],
        rationale: typeof rawArgs.origin_verbatim_quote === 'string' ? rawArgs.origin_verbatim_quote : undefined,
        reversible: true,
      },
    }
  }

  /**
   * PAUSE OR RESUME THE PLAN (his ruling 14 Nov 2026, "Add a pause"). Refused when it would change nothing; confirmed
   * through App's handlePlanPause, the same function Profile's switch calls.
   */
  const buildPlanPauseProposal = (rawArgs: Record<string, unknown>):
    | { ok: true; scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; diff: import('@/lib/pending-actions-store').ProposalDiff }
    | { ok: false; refusal: string } => {
    const pause = rawArgs.action !== 'resume'
    const pausedNow = !!profile.plan_paused_since
    if (!onPlanPause) return { ok: false, refusal: PAUSE_WORDS.notLive }
    if (pause && pausedNow) return { ok: false, refusal: PAUSE_WORDS.alreadyPaused(profile.plan_paused_since as string) }
    if (!pause && !pausedNow) return { ok: false, refusal: PAUSE_WORDS.notPaused }
    return {
      ok: true,
      scopeKey: `${profile.id}:propose_plan_pause:${pause ? 'pause' : 'resume'}:${activeSession.date}`,
      preconditions: { paused: pausedNow },
      payload: { pause },
      diff: {
        // Already a question in the app's words: ask() says it as written (it read "Want me to Pause your plan ... resume?").
        lead: ask(pause ? PAUSE_WORDS.offerPause : PAUSE_WORDS.offerResume),
        rows: [{ field: 'Plan', before: pause ? 'Running' : 'Paused', after: pause ? 'Paused from today' : 'Running from today' }],
        unchanged: [PAUSE_WORDS.unchanged],
        rationale: typeof rawArgs.origin_verbatim_quote === 'string' ? rawArgs.origin_verbatim_quote : undefined,
        reversible: false,
      },
    }
  }

  const buildGoalChangeProposal = (rawArgs: Record<string, unknown>): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: GoalChangePayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    const wantedOpt = GOAL_OPTIONS.find(o => o.value === String(rawArgs.goal ?? '').trim().toLowerCase())
    if (!wantedOpt || mesocycle.length === 0) return null
    const beforeValue = profile.fitness_goal
    if (wantedOpt.value === beforeValue) return null
    const beforeOpt = GOAL_OPTIONS.find(o => o.value === beforeValue)

    const startWeek = activeSession.liveWeek
    const weeksAhead = mesocycle.filter(w => w.week_number >= startWeek).length
    if (weeksAhead === 0) return null

    return {
      scopeKey: `${profile.id}:propose_goal_change:${wantedOpt.value}:${startWeek}`,
      preconditions: { before: beforeValue, wanted: wantedOpt.value, startWeek },
      payload: { fitnessGoal: wantedOpt.value, fromWeek: startWeek, reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined },
      preImage: mesocycle,
      diff: {
        lead: ask(`train you for ${wantedOpt.label.toLowerCase()} instead`),
        rows: [{ field: 'Goal', before: beforeOpt?.label ?? beforeValue, after: wantedOpt.label }],
        implications: [
          { severity: 'info', text: `Rebuilds ${weeksAhead} week${weeksAhead === 1 ? '' : 's'} from week ${startWeek} on. ${SCOPE.historyKept}` },
          { severity: 'warn', text: 'How much you do, the rep ranges and the conditioning all change — this is a different programme from here on.' },
          { severity: 'warn', text: 'Your calorie and macro targets change with it, and your meals are rebuilt around the new ones. That part takes a moment.' },
        ],
        rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
        reversible: true,
      },
    }
  }

  /**
   * "I also do Muay Thai twice a week" — builds propose_concurrent_activity's
   * card. Ashley's ruling, 6 Sep 2026: the lighter gym sessions go on the
   * class days and prescribed cardio stays off them; volume is untouched.
   * REVERSED for a HARD sport by his 20 Dec 2026 "Heavy on class days": the
   * heavy leg sessions go ON its class days, the days either side lighter.
   *
   * Validates every field against the app's own vocabularies rather than
   * trusting the model's spelling — unknown days are dropped, and if none
   * survive the proposal does not happen. The `unavoidable` line is the
   * honest half: a four-day split has one light track, so with two class
   * days one of them still carries a heavy session, and the card says which
   * rather than implying every class day got a light one.
   */
  const buildConcurrentActivityProposal = (rawArgs: Record<string, unknown>, theirWords: string | null = null): {
    scopeKey: string
    preconditions: Record<string, unknown>
    payload: ConcurrentActivityPayload
    preImage: MesocycleWeek[]
    diff: import('@/lib/pending-actions-store').ProposalDiff
  } | null => {
    const name = String(rawArgs.name ?? '').trim()
    const rawDays = Array.isArray(rawArgs.days) ? rawArgs.days : []
    const days = [...new Set(rawDays.map(d => canonicalDay(String(d))).filter((d): d is string => !!d))]
    if (!name || days.length === 0 || mesocycle.length === 0) return null

    const timeOfDay = (TIMES_OF_DAY as readonly string[]).includes(String(rawArgs.time_of_day)) ? rawArgs.time_of_day as ConcurrentActivity['timeOfDay'] : undefined
    // THE SAME DEMANDS AS PROFILE AND SETUP (the lead's review S4): the table's for a sport it knows (sport-demands.ts),
    // with the coach's own estimate kept beside them for anything the table does not say.
    const demands = [...new Set([...demandsForSport(name), ...(Array.isArray(rawArgs.movement_demands) ? rawArgs.movement_demands : [])
      .map(d => String(d)).filter(d => (MOVEMENT_DEMANDS as readonly string[]).includes(d))])]
    // HOW HARD COMES FROM HIS OWN WORDS, ON EVERY ROAD (the lead's review of 8893e70, item 3): the coach's number is an
    // estimate, never his statement, so the coach's card reads his message through the reader setup reads
    // (sport-demands.ts statedEffortFor). The app's own offer passes the effort that reader already found. Nothing said
    // is nothing stored, and the plan's rule for an unstated effort decides.
    const intensity = theirWords != null
      ? statedEffortFor(name, theirWords)
      : typeof rawArgs.intensity === 'number' && Number.isFinite(rawArgs.intensity) ? Math.min(1, Math.max(0, rawArgs.intensity)) : undefined
    const activity: ConcurrentActivity = {
      name, days, movement_demands: demands,
      ...(intensity != null ? { intensity } : {}),
      ...(timeOfDay ? { timeOfDay } : {}),
    }

    // Already recorded identically → nothing to propose.
    const existing = (profile.concurrent_activities ?? []).find(a => a.name.toLowerCase() === name.toLowerCase())
    if (existing && [...activityDays([existing])].sort().join('|') === [...days].sort().join('|') && (existing.timeOfDay ?? null) === (timeOfDay ?? null)) return null

    // Passengers, resolved exactly as buildScheduleChangeProposal resolves them.
    const known = new Map((profile.training_days ?? []).map(d => [d.day.toLowerCase(), d.day]))
    const rawTraining = Array.isArray(rawArgs.training_days) ? rawArgs.training_days : []
    const wantedDays = [...new Set(rawTraining.map(d => known.get(String(d).trim().toLowerCase())).filter((d): d is string => !!d))]
    const beforeDays = (profile.training_days ?? []).filter(d => d.available).map(d => d.day)
    const daysChange = wantedDays.length > 0 && !(beforeDays.length === wantedDays.length && beforeDays.every(d => wantedDays.includes(d)))
    const gymTime = rawArgs.gym_time_of_day === 'morning' || rawArgs.gym_time_of_day === 'evening' ? rawArgs.gym_time_of_day : undefined
    const timeChange = !!gymTime && gymTime !== profile.preferred_time

    const startWeek = activeSession.liveWeek
    const weeksAhead = mesocycle.filter(w => w.week_number >= startWeek).length
    if (weeksAhead === 0) return null

    // Which class day, if any, will still carry a heavy session — computed
    // with the same function the generator uses, on the days the plan will
    // actually have after this card.
    const futureDays = (profile.training_days ?? []).map(d => ({ ...d, available: daysChange ? wantedDays.includes(d.day) : d.available })).filter(d => d.available)
    const split = getSplitForDays(futureDays.length, profile.fitness_goal, profile.workout_split_preference || 'ai_recommendation', profile.training_style || 'hybrid')
    // A HARD sport takes the heavy leg sessions ON its class days (his ruling 20 Dec 2026, "Heavy on class days";
    // hard-days.ts placeLegDaysForHardSport), so "a heavy session on a class night" is the plan, not a warning: only an
    // easy class keeps the lighter-session rule and its honest "unavoidable" line.
    const hardSport = activityCountsAsLoad(activity)
    const { unavoidable } = hardSport ? { unavoidable: [] as string[] } : reorderTracksForClassDays(futureDays, split, new Set(days))
    const lightCount = futureDays.map((_, i) => split[i % split.length]).filter(t => !HEAVY_TRACKS.has(t)).length

    const rows = [{ field: 'Other training', before: existing ? describeActivity(existing) : 'none', after: describeActivity(activity) }]
    if (daysChange) rows.push({ field: 'Training days', before: beforeDays.join(', ') || 'none', after: wantedDays.join(', ') })
    // No "before": the stored time is setup's own default, never something he said (22 Dec 2026).
    if (timeChange) rows.push({ field: 'Gym sessions', before: '', after: `${gymTime}s` })

    // THE VOLUME SENTENCE IS MEASURED, NOT ASSERTED. Ashley's ruling, 6 Sep
    // 2026: a sport that is two or more sessions a week, or one hard/combat
    // session, also takes the lifting one recovery notch down, and the card
    // says by how much. Two generations from the same seed, differing only in
    // keep_full_volume, so the gap between them IS the notch and nothing else.
    // Nobody else pays for this: it runs only when the rule applies.
    const futureActivities = [...(profile.concurrent_activities ?? []).filter(a => a.name.toLowerCase() !== name.toLowerCase()), activity]
    const notchApplies = activityCountsAsLoad(activity) && !activity.keep_full_volume
    const statedRecovery = profile.recovery_capacity || 'moderate'
    const volumeSentence = (() => {
      if (!notchApplies) return 'Same amount of lifting — only which day carries which session changes.'
      if (statedRecovery === 'low') return `Your recovery setting is already at its lowest, so ${name} changes the schedule but nothing further comes off the lifting.`
      const futureProfile: UserProfile = { ...profile, concurrent_activities: futureActivities, training_days: (profile.training_days ?? []).map(d => ({ ...d, available: daysChange ? wantedDays.includes(d.day) : d.available })) }
      const seededWeek = (p: UserProfile) => {
        setRandomSource(seededRngFromKey(`volume:${profile.id ?? 'anon'}:${name.toLowerCase()}`))
        const l = console.log; console.log = () => {}
        try {
          const meso = generateMesocycle(p)
          return meso.find(w => w.week_number === startWeek && !w.is_deload) ?? meso.find(w => !w.is_deload)
        } finally { console.log = l; resetRandomSource() }
      }
      const withNotch = countWorkingSets(seededWeek(futureProfile))
      const withoutNotch = countWorkingSets(seededWeek({ ...futureProfile, concurrent_activities: futureActivities.map(a => a.name === activity.name ? { ...a, keep_full_volume: true } : a) }))
      const otherLoad = futureActivities.filter(a => a.name !== activity.name && activityCountsAsLoad(a) && !a.keep_full_volume).map(a => a.name)
      if (otherLoad.length > 0 && withNotch === withoutNotch) return `The lifting is already one recovery notch down for ${otherLoad.join(' and ')}; ${name} does not take it further.`
      if (withoutNotch <= 0 || withNotch >= withoutNotch) return `The lifting also comes down one recovery notch while ${name} is on — two hard sessions a week are training too. Revert to full volume any time from the workout card.`
      return `The lifting also comes down one recovery notch while ${name} is on — two hard sessions a week are training too: about ${withoutNotch} → ${withNotch} working sets a week. Revert to full volume any time from the workout card.`
    })()
    const implications: { severity: 'info' | 'warn'; text: string }[] = [
      { severity: 'info', text: `Rebuilds ${weeksAhead} week${weeksAhead === 1 ? '' : 's'} from week ${startWeek} on so ${hardSport ? `your heavy leg sessions land on ${days.join(' and ')} where your gym days allow (lift earlier, class later), keeping the days either side lighter,` : `the lighter gym sessions land on ${days.join(' and ')}`} and no extra cardio is prescribed there. ${volumeSentence} ${SCOPE.historyKept}` },
    ]
    if (unavoidable.length > 0) {
      implications.push({
        severity: 'warn',
        text: lightCount === 0
          ? `Your ${futureDays.length}-day week has no lighter session in it, so ${unavoidable.join(' and ')} will still be a full gym day on a class night.`
          : `Your ${futureDays.length}-day week only has ${lightCount} lighter session${lightCount === 1 ? '' : 's'}, so ${unavoidable.join(' and ')} will still carry a heavy one on a class night.`,
      })
    }
    if (daysChange && wantedDays.length !== beforeDays.length) {
      implications.push({ severity: 'warn', text: `Going from ${beforeDays.length} to ${wantedDays.length} gym day${wantedDays.length === 1 ? '' : 's'} changes the split — the same work doesn't just move, it gets rebalanced.` })
    }

    return {
      scopeKey: `${profile.id}:propose_concurrent_activity:${name.toLowerCase()}:${[...days].sort().join(',')}:${startWeek}`,
      preconditions: {
        beforeActivities: profile.concurrent_activities ?? [],
        beforeDays, wantedDays: daysChange ? wantedDays : undefined,
        beforeTime: profile.preferred_time, wantedTime: timeChange ? gymTime : undefined,
        startWeek,
      },
      payload: {
        activity, fromWeek: startWeek,
        ...(daysChange ? { trainingDays: wantedDays } : {}),
        ...(timeChange ? { gymTimeOfDay: gymTime } : {}),
        ...(gymTime ? { statedGymTime: gymTime } : {}),
        reason: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined,
      },
      preImage: mesocycle,
      diff: { lead: ask(`build your plan around ${name} on ${days.join(' and ')}`), rows, implications, rationale: typeof rawArgs.reason === 'string' ? rawArgs.reason : undefined, reversible: true },
    }
  }

  /**
   * VISION-ARCHITECTURE.md §3.1/§3.4 — runs the deterministic parser over a
   * log_workout turn's entries and decides RECEIPT vs CLARIFICATION.
   * Nothing writes until every BLOCKING ambiguity is resolved (a partially-
   * parsed message never silently logs half of what was said). Only one
   * clarification is asked at a time; answering it re-parses the full
   * entries array (session-held in parseSessionsRef), which may surface
   * another before finally logging.
   */
  /**
   * VISION-ARCHITECTURE.md §1 Part 2 — resolves a record_fact/record_goal/
   * record_context_fact intent and writes it. IMMEDIATE-style (log_workout's
   * pattern), not a pending_actions proposal: memory rows are append-only
   * observations about the user, not plan mutations, so there's nothing to
   * "claim" — but every write still produces a receipt with undo, never a
   * silent save (Part 2: "no silent writes").
   *
   * Three ways this can end WITHOUT writing anything: an unresolved
   * exercise target (asks which one), a measurable goal with no baseline
   * anywhere (asks for one — the model can re-call record_goal next turn
   * once it has the number), or a reconciliation conflict (asks instead of
   * guessing which fact is current).
   */
  /**
   * "I DON'T EAT PORK", SAID TO THE COACH IN PASSING (test log H12; Ashley's
   * 9 Oct 2026 ruling: save it straight away, with a visible tick). The coach
   * is told to record_fact it; this is the half that does not depend on the
   * model, the same shape as setup's backstop (food-exclusions.ts). It runs
   * only when the coach did NOT record a food dislike this turn, so nothing is
   * saved twice, and each food is saved through the same write as Profile's
   * "Foods to avoid" box, with the receipt the record_fact path already uses.
   */
  const saveFoodsSaidInPassing = async (userText: string): Promise<ChatReceiptView[]> => {
    const profileId = profile.id
    if (!profileId) return []
    const already = memoryFacts.filter(f => f.kind === 'food_preference' && f.polarity === 'dislike').map(f => f.resolved_refs?.[0] ?? f.display_text)
    const { added } = mergeFoodsToAvoid(already, firmFoodExclusions(userText))
    const receipts: ChatReceiptView[] = []
    for (const food of added) {
      const displayText = wontText('food_preference', food)
      try {
        const row = await createFact({
          profileId, kind: 'food_preference', source: 'chat', rawPhrase: userText, displayText,
          polarity: 'dislike', hardness: 'hard', resolvedRefs: resolveFoodTarget(food),
        })
        const rows: ChatReceiptView['rows'] = [{ label: displayText, detail: "recorded — excluded starting your next meal regenerate, doesn't touch today's plan" }]
        const stillPresent = mealsContaining(mealPlan, food)
        if (stillPresent.length > 0) {
          rows.push({ label: `Today's ${stillPresent.map(m => m.meal).join(', ')}`, detail: "still has it — swap from the Nutrition tab if you don't want it today" })
        }
        receipts.push({ kind: 'memory_fact_saved', title: 'Added to Foods to avoid', rows, status: 'done', undoToken: row.id, resolvedAt: new Date().toISOString() })
      } catch (err) {
        console.error('Saving a food said in passing failed:', err)
        receipts.push({ kind: 'memory_fact_saved', title: "Didn't save", rows: [{ label: food, detail: 'it is NOT being avoided yet — say it again, or add it on Profile under Foods to avoid' }], status: 'failed' })
      }
    }
    if (added.length > 0) await Promise.resolve(onMemoryChanged()).catch(() => {})
    return receipts
  }

  /**
   * A goal's starting number: the one she stated, else what the app already
   * knows ("using logged data where it already knows"). pr-engine's cache is
   * the one synchronous source of a lift's last-known max weight
   * (getLastSessionSets is async and gated to the one call site
   * useActiveSession.loadGhosts owns — F1 in test-no-forked-state.ts — so
   * this reuses the cache rather than adding a second fetcher). Read by the
   * card's ask and by the save, so both see the same number.
   */
  const goalStart = (args: Record<string, unknown>): { baselineValue?: number; baselineSource?: 'logged_data' | 'user_stated' } => {
    if (typeof args.baseline_value === 'number') return { baselineValue: args.baseline_value, baselineSource: 'user_stated' }
    if (args.trackable !== 'measurable') return {}
    const metric = String(args.metric || '')
    const metricRef = args.metric_ref ? String(args.metric_ref).trim() : undefined
    if ((metric === 'lift_working_kg' || metric === 'lift_1rm_kg') && metricRef && profile.id) {
      const pr = getPRCache(profile.id)[metricRef]
      if (pr) return { baselineValue: pr.maxWeight, baselineSource: 'logged_data' }
    } else if (metric === 'body_weight_kg' && latestWeightKg != null) {
      return { baselineValue: latestWeightKg, baselineSource: 'logged_data' }
    }
    return {}
  }

  /** One context note kept, and the receipt that says so (with its Undo). */
  const saveContextNote = async (rawPhrase: string, displayText: string): Promise<ChatReceiptView> => {
    notesThisSession.current.push({ display_text: displayText, raw_phrase: rawPhrase })
    const row = await createContextFact({ profileId: profile.id!, source: 'chat', rawPhrase, displayText })
    await onMemoryChanged()
    return {
      kind: 'memory_context_fact_saved',
      title: 'Saved to memory',
      rows: [{ label: 'Noted', detail: displayText }],
      status: 'done',
      undoToken: row.id,
      resolvedAt: new Date().toISOString(),
    }
  }

  const resolveAndSaveMemory = async (intent: { tool: 'record_fact' | 'record_goal' | 'record_context_fact' | 'set_display_name'; rawArgs: Record<string, unknown> }): Promise<{ text: string; receipt?: ChatReceiptView }> => {
    const args = intent.rawArgs
    const profileId = profile.id
    if (!profileId) return { text: "I can't save that yet — your profile hasn't finished setting up." }

    if (intent.tool === 'set_display_name') {
      // A name is an observation about the person, not a plan mutation, so
      // it takes the same IMMEDIATE road as record_context_fact rather than
      // a confirmation card (Ashley's call). The receipt is what keeps
      // "no silent writes" true; correcting it is just saying another name,
      // which is why there is no undo token here.
      const name = String(args.display_name || '').trim().slice(0, 30)
      if (!name) return { text: '' }
      await updateProfileField(profileId, { display_name: name })
      // Keeps App.tsx's profile state in step with a write chat made
      // outside its own setProfile calls — same reason the injury path
      // calls this.
      onProfileChanged({ display_name: name })
      return {
        text: `${name} it is.`,
        receipt: {
          kind: 'display_name_saved',
          title: 'Name updated',
          rows: [{ label: "I'll call you", detail: name }],
          status: 'done',
          resolvedAt: new Date().toISOString(),
        },
      }
    }

    if (intent.tool === 'record_context_fact') {
      const rawPhrase = String(args.origin_verbatim_quote || '').trim()
      // A clinical or judging label is never kept or shown: her own words stand instead (save-reply.ts).
      const displayText = contextNoteText(String(args.display_text || ''), rawPhrase)
      if (!rawPhrase || displayText === '“”') return { text: '' }
      // A REGULAR SPORT IS OTHER TRAINING, NOT A NOTE, AND A NOTE IS KEPT ONCE (device test W5): the app offers the
      // other-training card for the sport after this turn; the same note already kept is not kept again.
      // KEPT UNLESS THE CARD IS MADE (the lead's review S4): a sport the app will offer is HELD, and saved after the
      // turn only if no other-training card was actually created (another card, a safety offer, a refusal, a failure).
      if (sportToOffer(rawPhrase, profile.concurrent_activities)) { heldSportNote.current = { rawPhrase, displayText }; return { text: '' } }
      if (sportIsOtherTraining(rawPhrase, profile.concurrent_activities) || alreadyNoted({ displayText, rawPhrase }, [...memoryContextFacts, ...notesThisSession.current])) return { text: '' }
      return { text: 'Thanks for telling me.', receipt: await saveContextNote(rawPhrase, displayText) }
    }

    if (intent.tool === 'record_fact') {
      const kind = String(args.kind || '') as UserFactRow['kind']
      const rawPhrase = String(args.origin_verbatim_quote || '').trim()
      if (!rawPhrase) return { text: '' }

      if (kind === 'food_preference' || kind === 'exercise_preference') {
        const polarity = (args.polarity === 'like' ? 'like' : 'dislike') as 'like' | 'dislike'
        // A FOOD DISLIKE IS ALWAYS A BAN — Ashley's ruling, 30 Aug 2026:
        // "treat it as don't serve it."
        //
        // The model is told to default hardness to soft unless the wording is
        // absolute, which is defensible for exercise and wrong for food.
        // Ashley said "I don't like almond butter" and got a soft row: no
        // filtering, no warning that today's breakfast still had it, no swap
        // offer — and a receipt promising it would "bias suggestions" when a
        // soft FOOD DISLIKE had no reader anywhere in the app at all. She then
        // regenerated, the meal changed, and it looked fixed. It wasn't; the
        // almond butter could come back on the next regenerate.
        //
        // Forced HERE, in the client, not by asking the model to always send
        // 'hard'. A prompt is advisory and needs a deploy to change; this is
        // the half that cannot be talked out of. Nobody says they dislike a
        // food hoping to still be served it.
        const hardness: 'hard' | 'soft' =
          kind === 'food_preference' && polarity === 'dislike'
            ? 'hard'
            : args.hardness === 'hard' ? 'hard' : 'soft'
        const targetPhrase = String(args.target_phrase || '').trim()
        if (!targetPhrase) return { text: "What should I remember that about, specifically?" }

        const resolution = kind === 'exercise_preference' ? resolveExerciseTarget(targetPhrase) : { resolution: 'resolved' as const, resolvedRefs: resolveFoodTarget(targetPhrase) }
        if (resolution.resolution === 'unresolved') {
          return { text: `I don't recognize "${targetPhrase}" as an exercise — could you name it the way it appears on your plan?` }
        }

        // A FOOD HE CAN'T HAVE IS NEVER SAVED AS A LIKE (Marcus test, 15 Nov 2026): the same matcher as the refusal.
        if (kind === 'food_preference' && polarity === 'like') {
          const c = likeClash(targetPhrase, mealRestrictionsOf(profile), [...compileFoodDislikes(memoryFacts), ...(profile.disliked_foods ?? [])])
          if (c) return { text: likeRefusal(c, allergiesOf(profile)) }
        }
        const conflict = checkFactConflict({ kind, polarity, resolvedRefs: resolution.resolvedRefs }, memoryFacts)
        if (conflict.needsConfirmation) return { text: conflict.message }

        const displayText = polarity === 'dislike' && hardness === 'hard' ? wontText(kind, targetPhrase) : `${polarity === 'dislike' ? 'not keen on' : (hardness === 'hard' ? 'always wants' : 'prefers')} ${targetPhrase}`
        const row = await createFact({
          profileId, kind, source: 'chat', rawPhrase, displayText,
          polarity, hardness, resolvedRefs: resolution.resolvedRefs,
        })
        await onMemoryChanged()
        // Fix 1b — a hard food dislike used to claim "excluded from your
        // meals" immediately, which was false: exclusion only takes effect
        // on the next manual regenerate (dislikedFoods only reaches
        // verifyProposal's filter at generation time), so a meal containing
        // the disliked food already on today's plan stays there untouched.
        // Now: honest not-yet-applied wording, matching the hard_constraint/
        // timing_rule branches' own convention — and if today's plan
        // actually still has it, that's surfaced as its own row instead of
        // silently leaving the user to find out by eating it, mirroring the
        // same plain-substring match verifyProposal itself uses.
        // A FOOD LIKE IS NEVER A BAN, whatever hardness it was filed at: "I
        // always have salmon" filed hard used to read "excluded starting your
        // next meal regenerate", the dislike's sentence.
        const effect = kind === 'exercise_preference' && hardness === 'hard'
          ? `excludes ${resolution.resolvedRefs.length} exercise${resolution.resolvedRefs.length === 1 ? '' : 's'} from your plan`
          : kind === 'food_preference' && polarity === 'like'
            ? "recorded — new meals are made with it in mind, and it's favoured when each day is picked"
            : hardness === 'hard' ? "recorded — excluded starting your next meal regenerate, doesn't touch today's plan" : 'recorded — biases suggestions, nothing removed'
        const rows: ChatReceiptView['rows'] = [{ label: displayText, detail: effect }]
        // NOT gated on hardness. Whatever level the app filed it at, if the
        // plan in front of them still contains the thing they just said they
        // did not want, saying so is true and costs nothing — and gating it
        // was exactly why Ashley's second attempt said nothing at all.
        if (kind === 'food_preference' && polarity === 'dislike') {
          // Same reader as the coach's own context (meal-ingredients.ts).
          // This scan was RIGHT when the model was wrong, and the two being
          // separate copies of the rule is how they came to disagree.
          const stillPresent = mealsContaining(mealPlan, targetPhrase)
          if (stillPresent.length > 0) {
            rows.push({
              label: `Today's ${stillPresent.map(m => m.meal).join(', ')}`,
              detail: 'still has it — swap from the Nutrition tab if you don\'t want it today',
            })
          }
          // AN UNTAGGED ALLERGEN GETS THE CAVEAT ON THE RECEIPT, NOT JUST IN
          // THE MODEL'S WORDS — because the model's words never arrive here.
          // ALLERGEN HONESTY in chat-gemini's prompt tells the coach to say
          // this caveat and name the hidden forms, but record_fact's server
          // handler always returns reply: "" (the receipt speaks, by design,
          // same as every other propose_*/record_* tool) — so whatever the
          // model writes for this turn can never reach the user regardless
          // of what the prompt asks for. Found by the first real coach-exam
          // run, 23 Sep 2026: "avoid sesame" saved silently, with nothing
          // said about the app having no automated check for it at all —
          // exactly the false-reassurance outcome ALLERGEN_HONESTY_BLOCK
          // exists to prevent. Coded here instead, deterministically, so it
          // fires whether or not the model said anything this turn.
          const hiddenForms = UNTAGGED_ALLERGEN_HIDDEN_FORMS[targetPhrase.trim().toLowerCase()]
          if (hiddenForms) {
            rows.push({
              label: 'No automated check for this one',
              detail: `Works only on the exact word "${targetPhrase}" — there's no tag for it in the food data. Common hidden forms: ${hiddenForms}. Say the word if you want those added too.`,
            })
          }
        }
        return {
          text: `Saved: ${displayText}`,
          receipt: {
            kind: 'memory_fact_saved',
            title: 'Saved to memory',
            rows,
            status: 'done',
            undoToken: row.id,
            resolvedAt: new Date().toISOString(),
          },
        }
      }

      if (kind === 'timing_rule') {
        const timingSubject = String(args.timing_subject || '').trim()
        const timingAnchor = args.timing_anchor === 'training' ? 'training' : 'slot'
        const timingSlot = ['breakfast', 'lunch', 'dinner', 'snack'].includes(String(args.timing_slot)) ? (args.timing_slot as UserFactRow['timing_slot']) : null
        if (!timingSubject || (timingAnchor === 'slot' && !timingSlot)) {
          return { text: "Which meal slot should that apply to?" }
        }
        const displayText = `${args.timing_relation === 'after' ? 'no' : 'no'} ${timingSubject} ${args.timing_relation || 'before'} ${timingAnchor === 'training' ? 'training' : timingSlot}`
        const row = await createFact({
          profileId, kind, source: 'chat', rawPhrase, displayText,
          timingSubject, timingRelation: (args.timing_relation === 'after' ? 'after' : 'before'),
          timingAnchor, timingSlot: timingSlot ?? undefined,
        })
        await onMemoryChanged()
        return {
          text: `Saved: ${displayText}`,
          receipt: {
            kind: 'memory_fact_saved',
            title: 'Saved to memory',
            rows: [{
              label: displayText,
              detail: timingRuleEffect(timingAnchor, timingSlot),
            }],
            status: 'done',
            undoToken: row.id,
            resolvedAt: new Date().toISOString(),
          },
        }
      }

      if (kind === 'hard_constraint') {
        const constraintKind = args.constraint_kind === 'equipment' ? 'equipment' : 'availability'
        const weekday = String(args.weekday || '')
        const description = String(args.description || '').trim()
        if (constraintKind === 'availability' && !weekday) return { text: 'Which day?' }
        const displayText = constraintKind === 'availability' ? `no gym ${weekday}s` : (description || 'equipment constraint')
        const row = await createFact({
          profileId, kind, source: 'chat', rawPhrase, displayText,
          constraintKind, weekday: constraintKind === 'availability' ? weekday : undefined,
        })
        await onMemoryChanged()
        return {
          text: `Saved: ${displayText}`,
          receipt: {
            kind: 'memory_fact_saved',
            title: 'Saved to memory',
            rows: [{ label: displayText, detail: constraintKind === 'availability' ? APPLIES_AT_NEXT_REBUILD : 'recorded' }],
            status: 'done',
            undoToken: row.id,
            resolvedAt: new Date().toISOString(),
          },
        }
      }
      return { text: '' }
    }

    // record_goal
    const metric = String(args.metric || '') as UserGoalRow['metric']
    const trackable = args.trackable === 'measurable' ? 'measurable' : 'directional'
    const rawPhrase = String(args.origin_verbatim_quote || '').trim()
    const metricRef = args.metric_ref ? String(args.metric_ref).trim() : undefined
    const targetValue = typeof args.target_value === 'number' ? args.target_value : undefined
    const { baselineValue, baselineSource } = goalStart(args)

    // A MEASURABLE GOAL NEEDS BOTH NUMBERS (goal-ask.ts): the card is not
    // offered without them, and this asks the same question if it is reached
    // anyway, rather than handing createGoal a goal the table refuses.
    const ask = goalAsk({ metric, trackable, metricRef, baselineValue, targetValue })
    if (ask) return { text: ask }

    const knownLifts = { known_squat_kg: profile.known_squat_kg, known_bench_kg: profile.known_bench_kg, known_deadlift_kg: profile.known_deadlift_kg }
    const conflict = checkGoalConflict({ metric, metricRef, baselineValue }, memoryGoals, knownLifts)
    if (conflict.needsConfirmation) return { text: conflict.message }

    const displayText = trackable === 'directional'
      ? (String(args.description || '').trim() || 'directional goal')
      : `${goalLabel(metric, metricRef, baselineValue as number, targetValue as number)}${args.target_date ? ` by ${args.target_date}` : ''}`

    const row = await createGoal({
      profileId, metric, trackable, metricRef, baselineValue, baselineSource,
      targetValue, targetDate: typeof args.target_date === 'string' ? args.target_date : undefined,
      source: 'chat', rawPhrase, displayText,
    })
    await onMemoryChanged()

    const trackingNote = trackable === 'directional'
      ? "I'll bias your plan toward this, but a directional goal like this can't be measured as a percentage — I won't report progress as a number."
      : baselineSource === 'logged_data' ? `Starting point pulled from your logged data: ${goalAmount(metric, baselineValue as number)}.` : `Starting point: ${goalAmount(metric, baselineValue as number)}.`

    return {
      text: `Saved: ${displayText}\n\n${trackingNote}`,
      receipt: {
        kind: 'memory_goal_saved',
        title: 'Goal saved',
        rows: [{ label: displayText, detail: trackable === 'directional' ? 'tracked directionally, not as a percentage' : 'your starting point is saved' }],
        status: 'done',
        undoToken: row.id,
        resolvedAt: new Date().toISOString(),
      },
    }
  }

  /**
   * VISION-ARCHITECTURE.md §5.4 — the append-only IMMEDIATE chat door: no
   * ProposalCard, no pending_actions row, ever (Decision #1: append-only
   * writes execute + receipt + undo, never a confirm gate). I1 holds: this
   * is the ONE place the client writes grocery_items, mirroring
   * resolveAndSaveMemory exactly. `undoToken` packs `id`, `addedQuantity`
   * and `created` (JSON-encoded) since undo needs all three to reverse a
   * merge-onto-an-existing-line correctly, not just delete a row.
   */
  const resolveAndSaveGrocery = async (intent: { tool: 'add_to_grocery_list' | 'check_off_grocery_item' | 'add_day_to_grocery_list' | 'remove_from_grocery_list'; rawArgs: Record<string, unknown> }): Promise<{ text: string; receipt?: ChatReceiptView }> => {
    const args = intent.rawArgs
    const profileId = profile.id
    if (!profileId) return { text: "I can't update that yet — your profile hasn't finished setting up." }

    if (intent.tool === 'add_day_to_grocery_list') {
      // THE STRIP'S OWN BUTTON, BY CHAT (27 Sep 2026). Only a day the strip
      // shows: the same seven dates, minus today, whose meals the list's own
      // Rebuild already covers from today on.
      const date = String(args.date ?? '').trim()
      const day = (upcomingMeals ?? []).find(d => d.date === date)
      if (!day || !onAddMealDayToGrocery) {
        return { text: "I can put any of the next six days on your list — which day did you mean? Today's meals come from the list's own Rebuild." }
      }
      const result = await onAddMealDayToGrocery(date)
      await onGroceryChanged?.()
      if (!result) return { text: `I couldn't put ${day.dayName} on your list just now — try again in a moment.` }
      if (result.alreadyCovered) return { text: `${day.dayName} is already on your shopping list.` }
      return {
        text: `Added ${day.dayName}'s meals to your shopping list.`,
        receipt: {
          kind: 'grocery_day_added',
          title: 'Added to your list',
          rows: [{ label: `${day.dayName}'s meals`, detail: Object.values(day.meals).join(', ') }],
          status: 'done',
          undoToken: date,
          resolvedAt: new Date().toISOString(),
        },
      }
    }

    if (intent.tool === 'remove_from_grocery_list') {
      // TAKING THINGS OFF THE LIST BY CHAT (his request 16 Nov 2026, "add things and remove things"). Each phrase must
      // name exactly one line; one that matches none or several is said back, never guessed. The removed rows ride in
      // the receipt so its Undo puts back exactly what went.
      const phrases = (Array.isArray(args.item_phrases) ? args.item_phrases : [args.item_phrase]).map(p => String(p ?? '').trim()).filter(Boolean)
      if (phrases.length === 0) return { text: '' }
      const current = await getAllGroceryItems(profileId)
      const removed: GroceryItemRow[] = []
      const unsure: string[] = []
      for (const phrase of phrases) {
        const lower = phrase.toLowerCase()
        const matches = current.filter(i => !removed.includes(i) && (i.display_name.toLowerCase().includes(lower) || lower.includes(i.display_name.toLowerCase())))
        if (matches.length === 1) removed.push(matches[0])
        else unsure.push(matches.length === 0 ? `I don't see "${phrase}" on your list.` : `A few items match "${phrase}": ${matches.map(m => m.display_name).join(', ')}. Which one?`)
      }
      for (const row of removed) deleteItemLocal(row)
      if (removed.length > 0) await onGroceryChanged?.()
      if (removed.length === 0) return { text: unsure.join(' ') }
      const names = removed.map(r => r.display_name).join(', ')
      return {
        text: [`Took ${names} off your list.`, ...unsure].join(' '),
        receipt: {
          kind: 'grocery_item_removed',
          title: 'Taken off your list',
          rows: removed.map(r => ({ label: r.display_name, detail: CATEGORY_LABEL_FOR_RECEIPT[r.category] })),
          status: 'done',
          undoToken: JSON.stringify(removed),
          resolvedAt: new Date().toISOString(),
        },
      }
    }

    if (intent.tool === 'check_off_grocery_item') {
      const phrase = String(args.item_phrase || '').trim().toLowerCase()
      if (!phrase) return { text: '' }
      const current = await getAllGroceryItems(profileId)
      const matches = current.filter(i => !i.checked && (i.display_name.toLowerCase().includes(phrase) || phrase.includes(i.display_name.toLowerCase())))
      if (matches.length === 0) return { text: `I don't see "${args.item_phrase}" on your list.` }
      if (matches.length > 1) return { text: `A few items match "${args.item_phrase}" — which one: ${matches.map(m => m.display_name).join(', ')}?` }
      const row = setCheckedLocal(matches[0], true)
      return {
        text: `Checked off ${row.display_name}.`,
        receipt: {
          kind: 'grocery_item_added',
          title: 'Checked off',
          rows: [{ label: row.display_name, detail: 'checked off your list' }],
          status: 'done',
          resolvedAt: new Date().toISOString(),
        },
      }
    }

    const items = Array.isArray(args.items) ? args.items as { name?: string; quantity?: number; unit?: string }[] : []
    const named = items.filter(i => i.name && String(i.name).trim())
    if (named.length === 0) return { text: '' }

    const currentItems = await getAllGroceryItems(profileId)
    const added: { name: string; row: GroceryItemRow; addedQuantity: number; created: boolean }[] = []
    let workingItems = currentItems
    for (const item of named) {
      // The add bar's own rule for an amount (L58): never "1g" of kitchen roll, never "1 whole".
      const amount = chatGroceryAmount({ name: String(item.name).trim(), quantity: item.quantity, unit: typeof item.unit === 'string' ? item.unit : undefined })
      const result = addItemLocal({
        profileId, name: amount.name, quantity: amount.quantity, unit: amount.unit,
        source: 'chat', currentItems: workingItems,
      })
      added.push({ name: String(item.name).trim(), row: result.row, addedQuantity: result.addedQuantity, created: result.created })
      workingItems = workingItems.some(i => i.id === result.row.id) ? workingItems.map(i => (i.id === result.row.id ? result.row : i)) : [...workingItems, result.row]
    }
    await onGroceryChanged?.()

    // Undo needs (id, addedQuantity, created) per row to reverse either a
    // fresh insert or a merge-onto-existing-line correctly — packed as JSON
    // since ChatReceiptView.undoToken is a single opaque string.
    const undoToken = JSON.stringify(added.map(a => ({ id: a.row.id, addedQuantity: a.addedQuantity, created: a.created })))
    return {
      text: `Added to your list: ${added.map(a => a.row.display_name).join(', ')}.`,
      receipt: {
        kind: 'grocery_item_added',
        title: 'Added to your list',
        rows: added.map(a => ({ label: a.row.display_name, detail: CATEGORY_LABEL_FOR_RECEIPT[a.row.category] })),
        status: 'done',
        undoToken,
        resolvedAt: new Date().toISOString(),
      },
    }
  }

  /**
   * VISION-ARCHITECTURE.md §5.4 — the water-log chat door, same shape as
   * resolveAndSaveGrocery: IMMEDIATE, no ProposalCard, ever. amount_ml
   * defaults to 250 (one glass) when the model gave none, matching the
   * dashboard's own quick-add buttons rather than inventing a second
   * default. undoToken is just the row id — a fresh log has nothing to
   * merge onto (water-store doesn't coalesce logs by day the way grocery
   * coalesces by canonical_key), so undo is always a straight delete.
   */
  const resolveAndSaveWater = async (intent: { tool: 'log_water'; rawArgs: Record<string, unknown> }): Promise<{ text: string; receipt?: ChatReceiptView }> => {
    const args = intent.rawArgs
    const profileId = profile.id
    if (!profileId) return { text: "I can't log that yet — your profile hasn't finished setting up." }

    const amountMl = typeof args.amount_ml === 'number' && args.amount_ml > 0 ? Math.round(args.amount_ml) : 250
    const row = logWater({ profileId, date: activeSession.date, amountMl, source: 'chat' })
    await onWaterChanged?.()
    // The coach quotes waterMl off proactiveData; without this it would say
    // the pre-log total in its very next sentence.
    bumpOwnWrites()

    return {
      // In HIS unit, the setting Nutrition's chips use (5 Dec 2026): "1 cup (250 ml)", never a unit he did not choose.
      text: `Logged ${waterAmountIn(amountMl, readWaterUnit())} of water.`,
      receipt: {
        kind: 'water_logged',
        title: 'Water logged',
        rows: [{ label: waterAmountIn(amountMl, readWaterUnit()), detail: 'added to today' }],
        status: 'done',
        undoToken: row.id,
        resolvedAt: new Date().toISOString(),
      },
    }
  }

  /**
   * The steps chat door — ALWAYS reached from a confirmed card, never directly.
   *
   * Ashley's ruling, 5 Sep 2026, asked as a straight question: told that
   * "I walked 9,000 steps today" reads as a statement rather than an
   * instruction, she chose the confirm card every time. So log_steps has no
   * intent channel at all; the server always returns a proposal and this runs
   * on Confirm.
   *
   * THREE WAYS THIS DIFFERS FROM WATER, all forced by the table rather than
   * chosen:
   *
   *   daily_steps holds ONE ROW PER DAY and logStepsManual upserts, so this
   *   REPLACES the day rather than appending to it. That is why the undo token
   *   carries a pre-image (below) and why the card shows a before.
   *
   *   There is no safe default. Water falls back to 250ml; a missing step
   *   count has no equivalent, so nothing is written and the coach is told to
   *   ask instead.
   *
   *   steps-store is plain async with no offline queue (its own header says
   *   so), so this await can reject where logWater cannot. It is wrapped, and
   *   a failure returns a failed receipt rather than a cheerful sentence about
   *   a write that did not happen.
   */
  const resolveAndSaveSteps = async (intent: { tool: 'log_steps'; rawArgs: Record<string, unknown> }): Promise<{ text: string; receipt?: ChatReceiptView }> => {
    const args = intent.rawArgs
    const profileId = profile.id
    if (!profileId) return { text: "I can't log that yet — your profile hasn't finished setting up." }

    const raw = typeof args.steps === 'number' ? Math.round(args.steps) : NaN
    if (!isPlausibleStepCount(raw)) {
      // A mistyped 900,000 would REPLACE the day with a number nobody walked,
      // and the upsert makes that permanent rather than additive. Say what
      // happened rather than writing it and hoping.
      return { text: `That doesn't look like a day's step count — I can log anything up to ${MAX_PLAUSIBLE_DAILY_STEPS.toLocaleString()}. What was the real number?` }
    }

    // Local calendar date, never a UTC slice (test:local-dates pins this file).
    const date = typeof args.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(args.date)
      ? args.date
      : activeSession.date
    // THE WEEK'S BOUND, AT THE CONFIRM (the lead's second review): never a day ahead or more than a week back.
    const refusal = pastDayRefusal(date, activeSession.date)
    if (refusal) return { text: refusal }

    try {
      // THE PRE-IMAGE, read before the write. Undo has to put back what was
      // there, and after the upsert that number is gone.
      const existing = await getStepsForDate(profileId, date)
      const previous = existing?.steps ?? null
      await logStepsManual(profileId, date, raw)
      await onStepsChanged?.()
      bumpOwnWrites()

      return {
        text: `Logged ${raw.toLocaleString()} steps.`,
        receipt: {
          kind: 'steps_logged',
          title: 'Steps logged',
          rows: [{
            label: `${raw.toLocaleString()} steps`,
            detail: previous === null ? 'recorded for today' : `replacing ${previous.toLocaleString()}`,
          }],
          status: 'done',
          // Opaque string by contract, and grocery already packs JSON into it.
          // A bare row id would not do here: undo must RESTORE, not delete.
          undoToken: JSON.stringify({ date, previous }),
          resolvedAt: new Date().toISOString(),
        },
      }
    } catch (err) {
      console.error('Logging steps from chat failed:', err)
      return {
        text: didNotSave('That'),
        receipt: {
          kind: 'steps_logged',
          title: 'Steps not logged',
          rows: [{ label: `${raw.toLocaleString()} steps`, detail: 'could not be saved' }],
          status: 'failed',
          resolvedAt: new Date().toISOString(),
        },
      }
    }
  }

  /**
   * Writes how a finished session felt (see session-feel.ts). Mirrors
   * resolveAndSaveWater's shape — validated server-side, written here.
   *
   * NO RECEIPT CARD, deliberately. Every other IMMEDIATE write in this file
   * renders one because it changed something the user would otherwise have to
   * go and find. This changes nothing: it records an answer they just gave in
   * conversation, and popping a card up to confirm "you said it was rough"
   * would turn a coach asking how you are into a form you filled in. The
   * coach's own reply is the acknowledgement.
   */
  const resolveAndSaveFeel = async (intent: { tool: 'record_session_feel'; rawArgs: Record<string, unknown> }, replyText: string): Promise<{ text: string }> => {
    const args = intent.rawArgs
    const profileId = profile.id
    if (!profileId) return { text: replyText }

    const felt = String(args.felt || '') as SessionFeel
    const date = String(args.date || '')
    const note = typeof args.felt_note === 'string' ? args.felt_note : null
    if (!FEEL_SCALE.includes(felt) || !date) return { text: replyText }

    const ok = await recordSessionFeel(profileId, date, felt, note)
    // A failed write must not be reported as a success — but it also must not
    // derail the conversation with an error about a bookkeeping column the
    // user never asked about. The reply stands; the record just isn't there,
    // and the unreviewed-session line will still be in the next brief, so the
    // coach can ask again rather than the answer vanishing silently.
    if (!ok) console.error('resolveAndSaveFeel: the write did not land for', date)
    else {
      const fresh = await loadFeelContext(profileId, activeSession.date).catch(() => null)
      if (fresh) setFeelContext(fresh)
    }
    return { text: replyText }
  }

  /**
   * The exercises the APP has on today's log, deduplicated in the order they
   * were written. The only place a correction is allowed to get a name from
   * when the user named none — see set-parse's correction branch for why that
   * is the app's own record and not the model's word.
   */
  const loggedExerciseNamesToday = (): string[] =>
    [...new Set(activeSession.logs.map(l => l.exercise_name).filter(Boolean))]

  /**
   * @param correctsPrevious  The user is FIXING what was just logged, not
   *   adding to it. Replaces the named exercises' sets for the day instead of
   *   appending. See the executor's comment: "No 3x10 deadlifts" previously
   *   produced 6 logged sets against 3 prescribed, and every future weight
   *   would have built on three sets that never happened.
   */
  /**
   * "I LOGGED LEG CURL, I ACTUALLY DID LEG EXTENSIONS" (24 Nov 2026, move-logged-sets.ts): every set as logged moves to
   * the exercise he names and leaves the wrong one, with the correction receipt's Undo (the new rows deleted, the old
   * written back). No number comes from the model.
   */
  const moveLoggedSetsFromChat = (fromPhrase: string, toPhrase: string, userSaid: string): { text: string; receipt?: ChatReceiptView } => {
    const decision = decideChatMove({ fromPhrase, toPhrase, userSaid, loggedNames: loggedExerciseNamesToday() })
    if (decision.kind === 'ask') return { text: decision.say }
    const userId = activeSession.profileId ?? ''
    const fromRows = activeSession.logs.filter(l => l.exercise_name === decision.fromName)
    const plan = planMoveLoggedSets(fromRows, activeSession.logs.filter(l => (l.exercise_id ? l.exercise_id === decision.toId : l.exercise_name === decision.toName)), { exerciseId: decision.toId, exerciseName: decision.toName },
      { userId, date: activeSession.date, weekNumber: activeSession.liveWeek, day: activeSession.dayName })
    if (!plan) return { text: fromRows.some(l => l.circuit) ? `Your ${decision.fromName} sets today belong to a circuit's score, so they stay with it.` : `There's nothing logged under ${decision.fromName} today to move.` }
    const inPlan = (todayRef?.session?.exercises ?? []).some(e => e.name === decision.toName)
    const { moved, logged } = applyMoveLoggedSets(plan, {
      logSet: input => activeSession.logSet(input),
      deleteSet: key => activeSession.deleteSet(key),
    }, { userId, date: activeSession.date })
    if (!moved) return { text: `I couldn't move those sets just now, so ${decision.fromName} is still as you logged it. Try again in a moment.` }
    if (!inPlan && !fromRows.every(l => l.own)) activeSession.declareOffPlan(decision.toName)
    activeSession.refresh()
    onLogsUpdated?.()
    const title = `Moved · ${activeSession.dayName}`
    return {
      text: `Done — those sets are under ${decision.toName} now, and ${decision.fromName} is clear.`,
      receipt: {
        kind: 'log_workout',
        title,
        rows: [{ label: decision.toName, detail: moveLine(decision.fromName, decision.toName, plan) }],
        summary: '',
        status: 'done',
        resolvedAt: new Date().toISOString(),
        // The correction receipt's own Undo: delete what this wrote (with its kind, so a build-up row or a drop is the
        // one deleted), then write the old rows back.
        undoToken: JSON.stringify({ logged, replaced: plan.before, cardio: [] }),
      },
    }
  }

  const resolveAndMaybeLog = (entries: WorkoutEntryInput[], correctsPrevious = false, userSaid = '', pastDay: PastLogDay | null = null): { text: string; receipt?: ChatReceiptView; clarification?: ChatClarificationView; past?: { groups: ParsedSetGroup[]; day: PastLogDay } } => {
    // THE SESSION RUN TODAY, moves taken into account — the plan's own row
    // for this weekday is empty on a day a session moved onto, and every
    // plan name, set count and load below came back blank there (H15).
    const todaysWorkout = todayRef?.session ?? undefined
    const todaysPlanExerciseNames = todaysWorkout?.exercises.map(e => e.name) ?? []
    // THE USER'S OWN MESSAGE IS THE ANCHOR. An exercise name the model
    // supplied from context — never typed — is asked about, not logged. See
    // isNamedByTheUser's note for the incident behind it (Ashley, 14 Sep 2026:
    // "I did 1x10 @60kg" written into history as a Trap Bar Deadlift).
    const parsed = parseWorkoutEntries({ entries, todaysPlanExerciseNames, userSaid, correctsPrevious, loggedExerciseNames: loggedExerciseNamesToday() })

    if (parsed.needsClarification) {
      const idx = parsed.groups.findIndex((g: ParsedSetGroup) => g.resolution === 'ambiguous' || !!g.ambiguity)
      const group = parsed.groups[idx]
      const resolverId = `parse_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
      parseSessionsRef.current[resolverId] = { entries, todaysPlanExerciseNames, correctsPrevious, userSaid, pastDay }

      const prompt = group.resolution === 'ambiguous'
        ? `Which "${group.matchedRawPhrase}" did you mean?`
        : group.ambiguity?.message ?? "I need one more detail before I can log this."
      // WHENEVER THERE ARE CANDIDATES, not only on an 'ambiguous' resolution.
      // "Which exercise was that?" used to render with no buttons at all —
      // the shape the card's own note calls the loop — because the only
      // branch that offered taps was the one where the model HAD named
      // something and the catalogue could not choose between two meanings.
      // Or the answers the question itself carries — Easy / Steady / Hard
      // for a walk logged with no effort (24 Sep 2026), so the one thing the
      // app will not guess is one tap away rather than a sentence to type.
      const options = group.ambiguousCandidates
        ? group.ambiguousCandidates.map(c => ({ label: c.name, value: c.name }))
        : group.ambiguity?.options ?? []
      // A QUESTION WITH NO WAY TO ANSWER IT IS THE LOOP. Only the pick-one
      // exercise-name case has buttons; a weight or a sets×reps is a number
      // the trainee has to type, and before 8 Sep 2026 there was nowhere on
      // the card to type it — so the answer went back through the model as a
      // fresh turn, arrived here without the half-parsed entry it belonged
      // to, and was asked for again.
      // One rule, one place, beside the card that renders it — and executed by
      // its gate rather than read as text. See answerPlaceholderFor's note.
      const answerPlaceholder = answerPlaceholderFor(group.ambiguity?.field, options.length > 0)
      return { text: prompt, clarification: { prompt, options, answerPlaceholder, resolverId } }
    }

    // AN EARLIER DAY IS WRITTEN TO THAT DAY (19 Nov 2026, chat-log-date.ts): the parse is the same, the write is not
    // today's. The caller awaits it (logToPastDay), because that write goes to the server before anything is claimed.
    if (pastDay) return { text: '', past: { groups: parsed.groups, day: pastDay } }

    const todaysPlanSetCounts = new Map((todaysWorkout?.exercises ?? []).map(e => [e.name, e.sets] as const))
    const todaysPlanLoads = new Map(
      (todaysWorkout?.exercises ?? [])
        .filter(e => e.suggested_load_kg != null)
        .map(e => [e.name, e.suggested_load_kg as number] as const)
    )
    const written: ExerciseSetLog[] = []
    const { rows, totalSets, loggedKeys, replacedSets, replacedLogs, ownCorrections, cardioLogged, cardioRefused } = executeLogWorkout(parsed.groups, {
      profileId: activeSession.profileId ?? '',
      date: activeSession.date,
      weekNumber: activeSession.liveWeek,
      dayName: activeSession.dayName,
      setsFor: activeSession.setsFor,
      ownSetsFor: (id, name) => ownSetsOf(activeSession.profileId ?? '', activeSession.date, activeSession.logs, id, name),
      // What was WRITTEN, as written (a weight he did not say is filled in by the app), so the line above the
      // receipt can ask the record engine about the very sets that were saved.
      logSet: input => { const row = activeSession.logSet(input); if (row) written.push(row); return row },
      declareOffPlan: activeSession.declareOffPlan,
      todaysPlanSetCounts,
      todaysPlanLoads,
      replaceExisting: correctsPrevious,
      deleteSet: key => activeSession.deleteSet({
        userId: activeSession.profileId ?? '',
        date: activeSession.date,
        exerciseId: key.exerciseId,
        setNumber: key.setNumber,
        // Carried from the row being corrected, not assumed — the executor
        // reads it off the log it is replacing. Same for the drop index: a
        // correction to the first drop of set 3 must tombstone that drop and
        // not set 3.
        isWarmup: key.isWarmup,
        dropIndex: key.dropIndex,
      }),
    })
    const own = ownCorrections.flatMap(c => followOwnCorrection(activeSession.profileId ?? '', activeSession.date, c) ?? [])
    onLogsUpdated?.()
    const exerciseCount = parsed.groups.filter((g: ParsedSetGroup) => !g.routesToCardio).length
    // SAY WHICH IT DID. A correction and an addition write the same rows, so
    // without this the receipt for "no, 3x10" is indistinguishable from the
    // receipt for "I did 3 more" — and the wrong one of those quietly doubles
    // the session. Naming the replaced count makes a mis-call visible on the
    // spot, while Undo is still one tap away.
    //
    // AND ONLY WHAT IS THERE, since 24 Sep 2026. A walk on its own read
    // "0 exercises · 0 sets" under "Logged" — a count of nothing, beside a
    // title claiming something — and a walk the store refused was still
    // "Logged". Each part is said only when it is non-zero, cardio is counted
    // as what it is, and a turn that saved nothing does not say it did.
    const parts = [
      exerciseCount > 0 ? `${exerciseCount} exercise${exerciseCount === 1 ? '' : 's'}` : '',
      totalSets > 0 || exerciseCount > 0 ? `${totalSets} set${totalSets === 1 ? '' : 's'}` : '',
      cardioLogged.length > 0 ? `${cardioLogged.length} ${cardioLogged.length === 1 ? 'activity' : 'activities'}` : '',
      replacedSets > 0 ? `replaced ${replacedSets}` : '',
    ].filter(Boolean)
    const summary = parts.join(' · ')
    const savedAnything = totalSets > 0 || cardioLogged.length > 0
    const title = !savedAnything ? `Not logged · ${activeSession.dayName}`
      : replacedSets > 0 ? `Corrected · ${activeSession.dayName}` : `Logged · ${activeSession.dayName}`
    return {
      // THE COACH'S LINE, NOT THE CARD'S TITLE SAID TWICE (19 Nov 2026): a best is named, anything else is one plain line.
      text: logBubble({ saved: savedAnything, corrected: replacedSets > 0, title, best: bestAmongLogged(activeSession.profileId ?? '', written, activeSession.date) }),
      receipt: {
        kind: 'log_workout',
        title,
        rows,
        summary,
        status: !savedAnything ? 'failed' : cardioRefused > 0 ? 'partial' : 'done',
        resolvedAt: new Date().toISOString(),
        // Undo (C17) parses this back out to call deleteSet per natural key
        // — loggedKeys never leaves this module otherwise, so JSON-encode
        // it onto the one field the receipt view already carries.
        //
        // BOTH HALVES, since 5 Sep 2026. A correction deletes what was there
        // before writing its replacement, so undoing it means deleting the
        // new sets AND writing the old ones back. Carrying only `logged` made
        // Undo destroy both versions — see ReplacedSetPreImage. `replaced` is
        // empty for an ordinary append, which is every non-correction turn.
        //
        // AND THE CARDIO, since 24 Sep 2026: Undo on a receipt that logged a
        // walk deleted the sets beside it and left the walk in place.
        undoToken: JSON.stringify({ logged: loggedKeys, replaced: replacedLogs, cardio: cardioLogged, own }),
      },
    }
  }

  /**
   * A SESSION FROM AN EARLIER DAY, WRITTEN TO THAT DAY (19 Nov 2026). The same steps the Exercise screen's "I did it,
   * not in the app" takes: the day's session row, its sets at noon of that day, and the day marked done. The sets
   * already on that day are read first, so "I also did 3x8 squats yesterday" is added after them, never over them.
   * Nothing is claimed until the write has come back. ITS UNDO (28 Nov 2026) takes back exactly what this wrote: the
   * sets by their keys on that day, the activities, and the day's "done" mark only when this write set it.
   */
  const logToPastDay = async (groups: ParsedSetGroup[], day: PastLogDay): Promise<{ text: string; receipt?: ChatReceiptView }> => {
    const profileId = activeSession.profileId ?? ''
    const weeks = mesocycle.length > 0 ? mesocycle.length : 4
    const weekNumber = getActiveMesocycleWeek(planCreatedAt ?? profile.created_at, new Date(`${day.date}T12:00:00`), weeks)
    let existing: ExerciseSetLog[] = []
    try { existing = (await getSetsForDates(profileId, [day.date])).get(day.date) ?? [] }
    catch { return { text: LOG_WORDS.notLoggedOn(day.label) } }
    const inputs: SaveSetInput[] = []
    const { rows, totalSets, cardioLogged, cardioRefused } = executeLogWorkout(groups, {
      profileId, date: day.date, weekNumber, dayName: day.dayName,
      // Numbered after his own sets that day, never after a circuit's or his own workout's (as today's setsFor): else three presses became sets 104 to 106.
      setsFor: (id, name) => existing.filter(l => !l.circuit && !isOwnNumber(l.set_number) && (l.exercise_id === id || l.exercise_name === name)),
      logSet: input => {
        inputs.push(input)
        return { user_id: profileId, date: day.date, exercise_name: input.exerciseName, exercise_id: input.exerciseId, set_number: input.setNumber, weight_kg: input.weightKg, reps_completed: input.repsCompleted, is_bodyweight: input.isBodyweight ?? false }
      },
      declareOffPlan: () => {},
      todaysPlanSetCounts: new Map(), todaysPlanLoads: new Map(),
    })
    let setsSaved = inputs.length === 0
    let sessionId: string | null = null
    let wasDone = false
    let created = false
    let written: { exerciseId: string; setNumber: number }[] = []
    if (inputs.length > 0) {
      try {
        // THE DAY'S ROW BEFORE THIS WRITE (SHOULD 4): none means this write makes it, and Undo takes it away again.
        // Unreadable: a day that already held sets is taken as done and as existing (Undo then leaves both).
        const before = await pastSessionRow(profileId, day.date)
        created = before === null
        wasDone = before === 'unknown' ? existing.length > 0 : !!before?.done
        sessionId = await ensureSessionSynced(profileId, day.date, 'seeded')
        await writeHistoricalSession({
          userId: profileId, date: day.date, weekNumber, day: day.dayName,
          sets: inputs.map(i => ({ exerciseId: i.exerciseId, exerciseName: i.exerciseName, setNumber: i.setNumber, weightKg: i.weightKg, repsCompleted: i.repsCompleted, rpe: i.rpe ?? null, unit: i.unit, isBodyweight: i.isBodyweight, isWarmup: i.isWarmup, addedLoadKg: i.addedLoadKg, bareName: i.bareName, completedAt: `${day.date}T12:00:00` })),
        })
        await markSessionCompleted(sessionId, new Date(`${day.date}T12:00:00`))
        setsSaved = true
        // WHAT LANDED, READ BACK (SHOULD 4): the save renumbers two groups of one lift that overlap, so the keys to undo
        // are the day's sets now that were not there before, never the numbers this turn asked for.
        const had = new Set(existing.map(l => `${l.exercise_id}|${l.set_number}|${l.is_warmup ? 1 : 0}`))
        const now = (await getSetsForDates(profileId, [day.date]).catch(() => new Map())).get(day.date) as ExerciseSetLog[] | undefined
        written = now ? now.filter(l => !l.is_warmup && (l.drop_index ?? 0) === 0 && !had.has(`${l.exercise_id}|${l.set_number}|0`)).map(l => ({ exerciseId: l.exercise_id ?? getExerciseId(l.exercise_name), setNumber: l.set_number })) : inputs.map(i => ({ exerciseId: i.exerciseId, setNumber: i.setNumber }))
      } catch { setsSaved = false }
    }
    onLogsUpdated?.()
    const saved = (inputs.length > 0 && setsSaved) || cardioLogged.length > 0
    const exerciseCount = groups.filter(g => !g.routesToCardio).length
    const summary = [
      exerciseCount > 0 && setsSaved ? `${exerciseCount} exercise${exerciseCount === 1 ? '' : 's'}` : '',
      totalSets > 0 && setsSaved ? `${totalSets} set${totalSets === 1 ? '' : 's'}` : '',
      cardioLogged.length > 0 ? `${cardioLogged.length} ${cardioLogged.length === 1 ? 'activity' : 'activities'}` : '',
    ].filter(Boolean).join(' · ')
    const title = LOG_WORDS.pastTitle(day.label, saved)
    return {
      text: saved ? LOG_WORDS.loggedOn(day.label) : LOG_WORDS.notLoggedOn(day.label),
      // A row's note is about TODAY's plan ("Not in today's plan", "heavier than the estimate"): on an earlier day it
      // would be a sentence about the wrong day, so the rows carry what was done and nothing else.
      receipt: {
        kind: 'log_workout', title, rows: saved ? rows.map(r => ({ label: r.label, detail: r.detail })) : [], summary,
        status: !saved ? 'failed' : cardioRefused > 0 || !setsSaved ? 'partial' : 'done', resolvedAt: new Date().toISOString(),
        // WHAT THIS WROTE, for Undo: only what saved (a set write that failed is not taken back from a day it never reached).
        undoToken: saved ? JSON.stringify({
          past: {
            date: day.date,
            logged: setsSaved ? written : [],
            cardio: cardioLogged, sessionId: setsSaved ? sessionId : null, wasDone, created,
          } satisfies PastDayLogToken,
        }) : undefined,
      },
    }
  }

  /**
   * "THAT'S WRONG, I DID 8 NOT 5" (23 Dec 2026, one-set-correction.ts): the one logged set with the number he says is wrong
   * gets the number he said, today through the screen's own save, an earlier day on that day's row. Null: not that kind of
   * message, so the ordinary route reads it.
   */
  const correctOneSet = async (said: string, day: ReturnType<typeof chatLogDay>): Promise<{ text: string; receipt?: ChatReceiptView } | null> => {
    const profileId = profile.id
    if (!profileId || !repsSaidNot(said)) return null
    // Said the morning after, with nothing logged today: the last day he trained is the one he means.
    const lastDay = day.kind !== 'past' && activeSession.logs.length === 0 ? recentLogsRef.current.map(l => l.date).filter(d => d < activeSession.date).sort().pop() : undefined
    const on = lastDay ? chatLogDay(lastDay, true) : day
    const past = on.kind === 'past' ? on : null
    const read = past ? await readSetsForDate(profileId, past.date, { includeRefused: false }) : null
    if (read && read.source !== 'server') return { text: LOG_WORDS.notLoggedOn(past!.label) }
    const found = oneSetCorrection(said, read ? read.rows : activeSession.logs, [...messages].reverse().find(m => m.role === 'assistant')?.content ?? '')
    if (!found) return null
    if (!found.ok) return { text: found.ask }
    const { set, reps } = found
    const exerciseId = set.exercise_id ?? getExerciseId(set.exercise_name)
    const before: SaveSetInput = {
      userId: profileId, date: activeSession.date, weekNumber: activeSession.liveWeek, day: activeSession.dayName,
      exerciseId, exerciseName: set.exercise_name, setNumber: set.set_number, weightKg: set.weight_kg, repsCompleted: set.reps_completed,
      unit: set.unit, isBodyweight: set.is_bodyweight, addedLoadKg: set.added_load_kg ?? null, isWarmup: false, dropIndex: 0, rpe: set.rpe ?? null,
    }
    const ok = past ? await setPastSet(profileId, past.date, exerciseId, set.set_number, { reps_completed: reps }).catch(() => false)
      : !!activeSession.logSet({ ...before, repsCompleted: reps })
    // One of his own workout's: its record says the same.
    const own = ok && (set.own || isOwnNumber(set.set_number)) ? followOwnCorrection(profileId, past?.date ?? activeSession.date, { exerciseId, was: [set.set_number], now: [{ setNumber: set.set_number, weightKg: set.weight_kg, repsCompleted: reps }] }) : null
    onLogsUpdated?.()
    const title = `${ok ? 'Corrected' : 'Not logged'} · ${past ? past.label : activeSession.dayName}`
    return {
      text: ok ? LOG_WORDS.corrected : LOG_WORDS.notLoggedOn(past?.label ?? 'today'),
      receipt: {
        kind: 'log_workout', title, rows: ok ? [{ label: set.exercise_name, detail: `${saidSet(set.set_number)}: ${set.reps_completed} → ${reps} reps` }] : [], summary: '',
        status: ok ? 'done' : 'failed', resolvedAt: new Date().toISOString(),
        undoToken: !ok ? undefined : JSON.stringify(past ? { pastSet: { date: past.date, exerciseId, setNumber: set.set_number, reps: set.reps_completed, own } } : { logged: [], replaced: [before], cardio: [], own: own ? [own] : [] }),
      },
    }
  }

  /** Continuation of resolveAndMaybeLog after a ClarificationCard answer — see its own doc comment for why only exercise_name ambiguity round-trips through a tap choice. */
  const handleClarificationChoice = async (msgIndex: number, value: string) => {
    const msg = messages[msgIndex]
    if (!msg.clarification) return
    const session = parseSessionsRef.current[msg.clarification.resolverId]
    if (!session) return
    delete parseSessionsRef.current[msg.clarification.resolverId]

    // THE ANSWER IS THE USER'S WORDS. Re-parsing against the original message
    // alone would block the entry a second time on the very name they just
    // chose, which is the traceability rule eating its own clarification.
    const said = `${session.userSaid} ${value}`.trim()
    const priorParse = parseWorkoutEntries({
      entries: session.entries,
      todaysPlanExerciseNames: session.todaysPlanExerciseNames,
      userSaid: session.userSaid,
      // THE SAME INPUTS THE ASK WAS BUILT FROM, or the resume finds a different
      // group and files the answer against the wrong field. Nothing has been
      // written between the question and this answer, so today's log is the
      // same list it was.
      correctsPrevious: session.correctsPrevious,
      loggedExerciseNames: loggedExerciseNamesToday(),
    })
    const idx = priorParse.groups.findIndex((g: ParsedSetGroup) => g.resolution === 'ambiguous' || !!g.ambiguity)
    if (idx === -1) return
    // WHERE THE ANSWER GOES DEPENDS ON WHAT WAS ASKED. A name replaces the
    // exercise phrase; a weight or a sets×reps is ADDED to the sets phrase,
    // because everything already in there is still true — the whole point of
    // resuming a parse rather than starting a new one.
    const field = priorParse.groups[idx].resolution === 'ambiguous' ? 'exercise_name' : priorParse.groups[idx].ambiguity?.field
    const updatedEntries = session.entries.map((e, i) => {
      if (i !== idx) return e
      if (field === 'exercise_name') return { ...e, exercisePhrase: value }
      return { ...e, setsPhrase: `${e.setsPhrase} ${value}`.trim(), rawText: `${e.rawText} ${value}`.trim() }
    })

    const first = resolveAndMaybeLog(updatedEntries, session.correctsPrevious, said, session.pastDay ?? null)
    // The answer completed a session from an earlier day: it is written to THAT day (the question carried the day).
    const outcome: { text: string; receipt?: ChatReceiptView; clarification?: ChatClarificationView } = first.past ? await logToPastDay(first.past.groups, first.past.day) : first
    setMessages(prev => prev.map((m, i) => (i === msgIndex ? { ...m, clarification: outcome.clarification, receipt: outcome.receipt, content: outcome.text } : m)))
  }

  /**
   * VISION-ARCHITECTURE.md §2.6, D1 — "the client discards model prose on
   * ANY turn that produced a proposal." result.pendingAction/result.receipt
   * take priority over result.reply unconditionally: a turn carrying either
   * renders ONLY client-authored copy + the corresponding card. This is the
   * exact fix for the incident (the model's own "Schedule updated" text
   * rendered as if the write had already happened) — enforced here, not by
   * asking the model to behave, so no prompt-text discipline can regress it.
   */
  /**
   * A FOOD SHE NAMES THAT HER RESTRICTIONS KEEP OUT (runs 7-10, H41; her 18 Oct rulings "Say 'nut-free'" and "Refuse
   * and say if they dont have an allergy they should go to the settings"). Read off HER message, not the model's
   * choice. No card that would put the food on her plate is built (swap, addition, custom meal, a food added to or put
   * into a meal). On an allergen filter the reply IS the app's refusal, whatever the model said: the model's words are
   * dropped on that turn, because "I can add it as a custom dish" after the refusal argues with it (what Sam saw). A
   * log of something already eaten is a record, so its card stays, under the refusal. A diet or the avoid list
   * refuses a card and leaves prose alone. docs/plans/runs-7-10-batch-1-safety.md.
   */
  /** His words for a turn: a tap on one of the app's own chips (it names nothing) carries the message the chips asked
   *  about, so "Do it anyway" after "swap chin-ups for paused bench" still names the paused bench. */
  const wordsBehindChip = (history: ChatMessage[], said: string): string => {
    const t = said.trim()
    if (!t) return said
    const askAt = [...history].map((m, i) => ({ m, i })).reverse().find(x => x.m.role === 'assistant')
    if (!askAt) return said
    // A FRESH ASK ONLY (the review): an hours-old reminder's chip is not the question this tap answered. A question the
    // app has just put on screen carries no time yet, and is fresh by definition.
    if (askAt.m.created_at && Date.now() - new Date(askAt.m.created_at).getTime() > 30 * 60_000) return said
    const chips = [...(askAt.m.quickReplies ?? []), ...extractQuickReplies(askAt.m.content)]
    if (!chips.some(c => c.trim().toLowerCase() === t.toLowerCase())) return said
    const asked = history.slice(0, askAt.i).reverse().find(m => m.role === 'user')
    return asked ? `${asked.content} ${said}` : said
  }

  /** The coach's answer-first text (his "Answer, then offer"): only when the server sent one, and never one claiming a change. */
  const answerFirstText = (result: ChatApiResponse): string => {
    const answer = result.answer_first && typeof result.reply === 'string' ? result.reply.trim() : ''
    return answer && !detectPlanClaim(answer) ? answer : ''
  }
  /** Why the coach's last tool could not run on this phone, for its second go (sendMessage). */
  const handBackRef = useRef<{ tool: string; args: Record<string, unknown>; why: string } | null>(null)
  const processResponse = async (result: ChatApiResponse, userSaid = ''): ReturnType<typeof processResponseInner> => {
    const out = await processResponseChecked(result, userSaid)
    // WITH AN ALLERGEN RULE ON, THE COACH'S WORDS NEVER PROMISE WHAT THE APP CANNOT CHECK (allergies.ts). The app's own
    // sentences never match; a coach sentence that does is replaced by the app's honest line.
    if (!out.text || !mealRestrictionsOf(profile).some(r => ALLERGEN_RULES.includes(r))) return out
    // ...AND A FOOD IT SUGGESTS IS CHECKED AGAINST HIS RULES (5 Dec 2026, the AI testers' "Have the pizza" to a
    // coeliac): an outright "have it" becomes her sentence, a named food gets the label line (allergen-suggestions.ts).
    // ...AND NO SENTENCE TELLS HIM A FOOD IS FREE OF HIS ALLERGEN (6 Dec 2026, T1's live run: "the rice noodles are
    // gluten-free, so they fit your coeliac filter"): it goes, and the app's label line is said (allergen-free-claims.ts).
    const promised = withoutAllergenFreeClaims(withoutSafetyPromises(out.text).reply, mealRestrictionsOf(profile)).reply
    return { ...out, text: withAllergenFoodsChecked(promised, mealRestrictionsOf(profile), allergiesOf(profile)).reply }
  }
  const processResponseChecked = async (result: ChatApiResponse, userSaid = ''): ReturnType<typeof processResponseInner> => {
    // His words this turn, for the day a builder is asked about ("yesterday", "last Tuesday": said-day.ts).
    saidThisTurn.current = userSaid
    // HE IS DESCRIBING A REACTION, NOT ASKING FOR THE FOOD (found by verify:allergy-card, 18 Nov 2026: "my lips are
    // swelling after that pesto" was answered "Pesto has tree nuts in it... so I won't suggest it"). The refusal is for
    // a food he wants; here the coach's own reply stands and no food card is built.
    if (describesReaction(userSaid)) {
      if (result.proposal && FOOD_OFFER_KINDS.has(result.proposal.kind)) return { text: result.reply ?? '' }
      return processResponseInner(result, userSaid)
    }
    const clash = namedFoodClash(userSaid, mealRestrictionsOf(profile), [...compileFoodDislikes(memoryFacts), ...(profile.disliked_foods ?? [])])
    if (!clash) {
      // A FOOD WHOSE KIND DECIDES IT (his ruling 10 Nov 2026, "Ask which": a gluten-free person's bare "calamari").
      // The app asks; no card that would put it on his plate is built from the coach's guess at the answer, and on a
      // turn that is only talk the app's question is the reply. A log of something eaten is a record and is left alone.
      const kindAsk = namedFoodKindAsk(userSaid, mealRestrictionsOf(profile))
      if (kindAsk && result.proposal && FOOD_OFFER_KINDS.has(result.proposal.kind)) return { text: kindAsk }
      const plain = await processResponseInner(result, userSaid)
      return kindAsk && !result.proposal && !plain.pendingAction && !plain.receipt && !plain.action && !plain.clarification ? { ...plain, text: kindAsk } : plain
    }
    const refusal = allergyRefusal(clash, allergiesOf(profile)) ?? clashSentence(clash)
    if (result.proposal && FOOD_OFFER_KINDS.has(result.proposal.kind)) {
      return { text: refusal, outcome: 'refused' }
    }
    const inner = await processResponseInner(result, userSaid)
    return clash.allergen ? { ...inner, text: refusal } : inner
  }

  const mealOnDay = (slotName: string, rawDate: unknown) =>
    mealOnDayFor(mealPlan, upcomingMeals, slotName, rawDate, getSessionDateContext(profile.id).date)

  const processResponseInner = async (result: ChatApiResponse, userSaid = ''): Promise<{
    text: string
    action?: PlanAction
    pendingAction?: ChatPendingActionView
    receipt?: ChatReceiptView
    clarification?: ChatClarificationView
    /** Set when this reply is the app declining to build a card — so the history says the request is closed. */
    outcome?: TurnOutcome
  }> => {
    // "NOT REALLY A FAN OF THE SALMON" IS ASKED ABOUT, NEVER SWAPPED ON SIGHT (coach exam 17 Nov 2026, his "Ask, and hold
    // Tuesday"): the coach went straight to a meal swap card. A like-verb dislike with no change asked for is the
    // question "just this meal, or never?"; asked once, by the app, before any card. "Swap it" still gets the card.
    // A MEAL HE USUALLY EATS, DESCRIBED WITH NO AMOUNTS, IS ASKED ABOUT FIRST (coach exam 17 Nov 2026; his 1 Sep rule and
    // his 11 Nov "My usual meals first"): the coach carded his salmon dinner with portions it made up. The app asks how
    // much of each, in one question, and the card comes on his answer.
    // ...AND "I'M NOT A FAN OF X" IS ASKED "just this meal, or never?". Both decisions are one function since 19 Nov
    // 2026 (app-asks-first.ts), so the coach exam marks the turn he would actually see. The race date is the third,
    // asked where the running offer is built below.
    // NO GYM TODAY REACHES THE NO-KIT WORKOUT (his live report, 18 Dec 2026; offer-rules.ts noGymWorkout): the coach's
    // server already sends a gym-kit card on "home / hotel / can't get to the gym" words to the app-designed no-kit
    // workout; the phone does the same, so a coach not yet redeployed lands the same card.
    const noGym = result.proposal && profile.id ? noGymWorkout(result.proposal.kind, userSaid, getLocalDateString(getAppNow(profile.id))) : null
    if (noGym && result.proposal) result = { ...result, reply: '', proposal: { ...result.proposal, kind: noGym.tool, rawArgs: noGym.args } }
    const asksFirst = result.proposal ? appAsksFirst(result.proposal.kind, result.proposal.rawArgs, userSaid) : null
    if (asksFirst && asksFirst.why !== 'race_date') return { text: refusalTurn({ kind: result.proposal!.kind, args: result.proposal!.rawArgs, said: userSaid, answer: answerFirstText(result), refusal: asksFirst.text, profile }), outcome: 'refused' }
    if (result.proposal && profile.id) {
      // I1: the client is the ONLY writer of pending_actions — this INSERT
      // is what actually creates the row the edge function only described.
      let built: { scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; preImage?: unknown; diff: import('@/lib/pending-actions-store').ProposalDiff } | null = null
      // A builder that refuses for a REASON puts it here, so the fallback
      // below says why instead of the generic "I couldn't find that on your
      // current plan" — which for a meal rejected on an allergen would be
      // both unhelpful and untrue.
      let refusal: string | null = null
      // What the edit costs the person's GOAL, computed by whichever builder
      // ran the trial. Null for the paths that have no trial to read.
      let advice: EditAdvice | null = null
      // The exhausted-pool case answers a propose_meal_swap call with a
      // DIFFERENT kind of card. Plain text would have been the trap the
      // record_fact fix already documented here: an offer with no
      // pending_actions row means a later "yes" has nothing to resolve and
      // goes back through the model, which can misclassify it again and loop.
      let kindOverride: string | null = null
      // EVERY OFFER PASSES ONE CHECKPOINT (stage 1, docs/plans/coach-reaches-everything.md): the coach's server already
      // refuses an offer his words cannot license and answers in words; this is the same rule (offer-rules.ts) held on
      // the phone too, so a coach that has not been redeployed still cannot build the card. The app's sentence here.
      const wordsProblem = offerWordsProblem(result.proposal.kind, userSaid, { hedged: isHedged(userSaid ?? ''), gpHold: gpPlanSay(profile), scope: result.proposal.rawArgs?.scope, cookedForMe: result.proposal.rawArgs?.cooked_for_me, symptom: SYMPTOM_WORDS.test(userSaid ?? ''), pregnant: isPregnant(profile), liftedToday: trainedTodayFacts(getLocalDateString(getAppNow(profile.id))).workoutLoggedToday, today: getLocalDateString(getAppNow(profile.id)), date: result.proposal.rawArgs?.date, priorCoach: [...messages].reverse().find(m => m.role === 'assistant' && !!m.content?.trim() && !m.receipt && !m.pendingAction)?.content ?? null, recentUser: exchangeUserTurns(messages.filter(m => !!m.content?.trim() && !m.receipt && !m.pendingAction && m.content !== userSaid).slice(-12).map(m => ({ role: m.role, content: m.content, recent: !m.created_at || Date.now() - new Date(m.created_at).getTime() < 30 * 60_000 })), userSaid) })

      if (wordsProblem) {
        refusal = wordsProblem.say
      } else if (result.proposal.kind === 'propose_meal_swap' && result.proposal.rawArgs) {
        // The client chooses the target, not the server — see
        // meal-swap-proposal.ts. `mealOptionsSeen` is what makes "you've seen
        // the lot" a fact rather than a guess: it is every option this
        // conversation has actually put in front of them for this slot.
        const swap = await buildMealSwapProposal({
          rawArgs: result.proposal.rawArgs,
          profileId: profile.id,
          alreadySeen: mealOptionsSeenRef.current[result.proposal.rawArgs.meal_slot as MealSlotName] ?? [],
          // The saved pool was filtered by the restrictions that existed when
          // it was generated, and is never rebuilt when a new one is recorded
          // — so the swap re-checks them. Compiled from the same memoryFacts
          // with the same compiler App uses, rather than passed down as a
          // prop, so the two can't drift.
          dislikedFoods: compileFoodDislikes(memoryFacts),
          dietaryPreferences: mealRestrictionsOf(profile),
          today: getSessionDateContext(profile.id).date,
          upcomingDays: (upcomingMeals ?? []).map(d => ({ date: d.date, dayName: d.dayName })),
          eatenSlotsToday: await slotsEatenToday(),
          servedByDate: {
            [getSessionDateContext(profile.id).date]: Object.fromEntries(mealPlan.map(m => [m.meal.toLowerCase(), m.items[0]?.name ?? ''])),
            ...Object.fromEntries((upcomingMeals ?? []).map(d => [d.date, d.meals])),
          },
        })
        if (swap.ok) {
          // THE SCREEN'S NUMBERS AND THE KNOCK-ON, BEFORE THE TAP (live test, 19 Oct 2026): the card read the saved
          // dish (466 kcal) while Nutrition showed it as served (222), and the meals the swap re-sized were said only
          // after Apply. The same trial the screen's week runs, with this dish pinned as the screen's swap pins it.
          let trial: Awaited<ReturnType<MealKnockOnFn>> | null = null
          if (onMealKnockOn) {
            try { trial = await onMealKnockOn(swap.date, swap.payload.slot, swap.chosen, true) }
            catch (err) { console.error('chat: the swap trial failed', err) }
          }
          built = { scopeKey: swap.scopeKey, preconditions: swap.preconditions, payload: swap.payload as unknown as Record<string, unknown>, diff: swapDiffFromTrial(swap.diff, trial, swap.date, swap.payload.slot) }
          noteMealOptionSeen(swap.payload.slot, swap.payload.chooseName)
          noteMealOptionSeen(swap.payload.slot, swap.payload.currentName)
        } else if (swap.exhausted) {
          // Ashley's ruling: offer, never do it for them — generating costs
          // money. The card is the offer; Confirm is the only thing that
          // spends anything, and their existing options are kept either way.
          const { slot: exSlot, poolSize } = swap.exhausted
          kindOverride = 'propose_meal_pool_refresh'
          built = {
            scopeKey: `${profile.id}:propose_meal_pool_refresh:${exSlot}`,
            preconditions: { slot: exSlot, poolSizeAtOffer: poolSize },
            payload: { slot: exSlot },
            diff: {
              rows: [{ field: `${exSlot} options`, before: `${poolSize} saved`, after: `${poolSize} saved, plus new ones` }],
              implications: [
                { severity: 'info', text: 'Your current options are kept — these are added alongside them.' },
                { severity: 'info', text: 'Takes a few seconds while I put them together.' },
              ],
              rationale: swap.reason,
              reversible: false,
            },
          }
        } else {
          refusal = swap.reason
        }
      } else if (result.proposal.kind === 'propose_meal_addition' && result.proposal.rawArgs) {
        // The verification gate for a user-requested dish. buildMealAddition-
        // Proposal runs it through verifyProposal — the same function every
        // generated meal passes — so an allergen, an unmeasurable ingredient
        // or a dish that can't be portioned into the slot's budget is refused
        // HERE, before any pending_actions row exists to confirm.
        if (!macros) {
          refusal = "I need your height, weight, age and sex before I can fit a meal to your targets — you can add them in Profile."
        } else {
          // "HOW MUCH SHOULD I HAVE?" IS ANSWERED WITH THE APP'S PORTION (his ruling 16 Nov 2026, "App sizes it"; his
          // device test B6, 29 Nov: it got a protein warning and "shall I do it anyway?", no portion). Read off HIS words
          // as well as the coach's flag, so a coach that forgot the flag still gets the sized answer.
          if (asksHowMuch(userSaid)) result.proposal.rawArgs = { ...result.proposal.rawArgs, as_suggestion: true }
          const addition = buildMealAdditionProposal({
            rawArgs: result.proposal.rawArgs,
            profileId: profile.id,
            targets: macros,
            mealsPerDay: profile.meals_per_day,
            skipBreakfast: skipsBreakfast(profile),
            includeSnacks: profile.include_snacks,
            dietaryPreferences: mealRestrictionsOf(profile),
            dislikedFoods: profile.disliked_foods ?? [],
            todayDate: getSessionDateContext(profile.id).date,
          })
          if (addition.ok) built = { scopeKey: addition.scopeKey, preconditions: addition.preconditions, payload: addition.payload as unknown as Record<string, unknown>, diff: addition.diff }
          else refusal = addition.reason
        }
      } else if (result.proposal.kind === 'propose_meal_log' && result.proposal.rawArgs) {
        // "I just had greek yoghurt with honey." Ashley's ruling, 7 Sep 2026:
        // ask first, log on confirm. Nothing is written until the tap.
        //
        // The macros are NOT recomputed here. They came from the verified food
        // database inside the edge function, and the coach has already quoted
        // them in the turn before this card; recomputing would give the card a
        // second opinion about one meal, which is the disagreement this repo
        // keeps finding. buildMealLogProposal verifies what arrived — a real
        // slot, real numbers, and the same coverage floor every generated meal
        // has to pass — and refuses rather than logging a number too low to
        // trust.
        // THE + SHEET'S HAND-OFF (batch 1 review, 4 Dec 2026; narrowed 3B): an estimate he asked for from "It's not listed"
        // is filed under the meal and day he picked there, as an extra, the same as the screen's own log. TAKEN by this
        // card, whatever then happens to it, so it never reaches a later log.
        const handoff = takeFoodLogHandoff(profile.id)
        const logged = buildMealLogProposal({
          rawArgs: handoff ? { ...result.proposal.rawArgs, meal_slot: handoff.slot } : result.proposal.rawArgs,
          computed: (result.proposal as { computed?: MealLogComputed }).computed ?? { kcal: NaN, protein: NaN, carbs: NaN, fat: NaN },
          assumptions: (result.proposal as { assumptions?: string[] }).assumptions ?? [],
          profileId: profile.id,
          todayDate: getSessionDateContext(profile.id).date,
        })
        if (logged.ok) built = {
          scopeKey: logged.scopeKey, preconditions: logged.preconditions,
          payload: (handoff ? { ...logged.payload, date: handoff.date, asExtra: true } : logged.payload) as unknown as Record<string, unknown>,
          diff: handoff ? { ...logged.diff, implications: [...(logged.diff.implications ?? []), { severity: 'info' as const, text: handoffCardLine(handoff.slot) }] } : logged.diff,
        }
        else refusal = logged.reason
      } else if (result.proposal.kind === 'propose_meal_food_add' && result.proposal.rawArgs) {
        // A food JOINING a meal already on the plan. Ashley, 3 Sep 2026:
        // "add a banana to my breakfast" was routed to propose_meal_addition,
        // treated as a whole new dish called "Banana", and refused for every
        // food she tried. The meal currently in the slot — its own ingredient
        // lines, as the coach's meal summary already carries them — plus the
        // stated food go through verifyProposal in keepPortions mode, the same
        // gate as a custom meal, and the confirmed option rides the same
        // executor and undo. The day re-fits around it in assembleDay.
        if (!macros) {
          refusal = "I need your height, weight, age and sex before I can fit a day around a meal — you can add them in Profile."
        } else {
          const slotName = String(result.proposal.rawArgs.meal_slot ?? '').trim().toLowerCase()
          const onDay = mealOnDay(slotName, result.proposal.rawArgs.date)
          const current = onDay.item
          if (onDay.unseen) { refusal = onDay.unseen } else {
          const foodAdd = buildMealFoodAddProposal({
            rawArgs: result.proposal.rawArgs,
            userSaid,
            currentMeal: current
              ? { name: current.name, ingredients: current.ingredients ?? [], macros: { calories: current.calories, protein: current.protein, carbs: current.carbs, fat: current.fat } }
              : null,
            profileId: profile.id,
            targets: macros,
            mealsPerDay: profile.meals_per_day,
            skipBreakfast: skipsBreakfast(profile),
            includeSnacks: profile.include_snacks,
            dietaryPreferences: mealRestrictionsOf(profile),
            dislikedFoods: profile.disliked_foods ?? [],
            todayDate: getSessionDateContext(profile.id).date,
            afterEating: await slotEatenToday(slotName),
          })
          // WHAT ELSE CHANGES, READ OFF A TRIAL (test log H9): the app's own
          // week served with and without this food, the same function the
          // screen's sheet is handed. No trial available: the card says so.
          if (foodAdd.ok) built = { scopeKey: foodAdd.scopeKey, preconditions: foodAdd.preconditions, payload: foodAdd.payload as unknown as Record<string, unknown>, diff: withKnockOn(foodAdd.diff, await mealKnockOn(foodAdd.payload)) }
          else refusal = foodAdd.reason
          }
        }
      } else if (result.proposal.kind === 'propose_meal_move') {
        // MOVING A WHOLE MEAL TO ANOTHER SLOT. Resolved here, not on the
        // server, for the same reason every meal proposal is: only the client
        // knows what is in each slot today and what each slot's budget is, and
        // the resize is computed from both.
        if (!macros) {
          refusal = "I need your height, weight, age and sex before I can move a meal around — you can add them in Profile."
        } else {
          const mealsBySlot: Partial<Record<MealSlotName, { name: string; ingredients: string[]; macros: MacroTargets; cookedElsewhere?: boolean }>> = {}
          for (const day of mealPlan) {
            const slot = day.meal.toLowerCase() as MealSlotName
            const item = day.items[0]
            if (!item) continue
            mealsBySlot[slot] = {
              name: item.name,
              ingredients: item.ingredients ?? [],
              macros: { calories: item.calories, protein: item.protein, carbs: item.carbs, fat: item.fat },
              // A meal cooked for him elsewhere: the builder refuses to move it or to move a meal into it.
              cookedElsewhere: item.cooked_elsewhere === true,
            }
          }
          const moved = buildMealMoveProposal({
            rawArgs: result.proposal.rawArgs ?? {},
            mealsBySlot,
            profileId: profile.id,
            targets: macros,
            mealsPerDay: profile.meals_per_day,
            skipBreakfast: skipsBreakfast(profile),
            includeSnacks: profile.include_snacks,
            dietaryPreferences: mealRestrictionsOf(profile),
            dislikedFoods: profile.disliked_foods ?? [],
            todayDate: getSessionDateContext(profile.id).date,
          })
          // READ OFF A TRIAL, the screen's own (2 Nov 2026): every other meal that moves, and the day's total as served.
          let moveTrial: MealKnockOn | null = null
          if (moved.ok && onMealKnockOnMove) {
            try { moveTrial = await onMealKnockOnMove(moved.payload.date, moved.payload.legs.map(l => ({ slot: l.slot, option: l.payload.option }))) }
            catch (err) { console.error('chat: the move trial failed', err) }
          }
          if (moved.ok) built = { scopeKey: moved.scopeKey, preconditions: moved.preconditions, payload: moved.payload as unknown as Record<string, unknown>, diff: withKnockOn(moved.diff, moveTrial) }
          else refusal = moved.reason
        }
      } else if (
        result.proposal.kind === 'propose_meal_food_remove'
        || result.proposal.kind === 'propose_meal_food_replace'
        || result.proposal.kind === 'propose_meal_food_resize'
        // DEAD ALTERNATIVE REMOVED, 17 Sep 2026: propose_meal_move was listed
        // here as a fourth and is handled by its own branch thirty lines
        // above, so this test could never be true for it. Harmless to run and
        // actively misleading to read — it implied a meal move shared the
        // food-edit builders, which it does not.
      ) {
        // CHANGING ONE FOOD ALREADY IN THE MEAL — the same door as the add
        // above, opening the other way. One branch for all three because the
        // only thing that differs is which builder runs: they take the same
        // input, return the same shape, and share one verification.
        if (!macros) {
          refusal = "I need your height, weight, age and sex before I can change a meal around — you can add them in Profile."
        } else {
          const rawArgs = result.proposal.rawArgs ?? {}
          const slotName = String(rawArgs.meal_slot ?? '').trim().toLowerCase()
          const onDay = mealOnDay(slotName, rawArgs.date)
          const current = onDay.item
          const build =
            result.proposal.kind === 'propose_meal_food_remove' ? buildMealFoodRemoveProposal
            : result.proposal.kind === 'propose_meal_food_replace' ? buildMealFoodReplaceProposal
            : buildMealFoodResizeProposal
          if (onDay.unseen) { refusal = onDay.unseen } else {
          const edit = build({
            userSaid,
            rawArgs,
            currentMeal: current
              ? { name: current.name, ingredients: current.ingredients ?? [], macros: { calories: current.calories, protein: current.protein, carbs: current.carbs, fat: current.fat } }
              : null,
            profileId: profile.id,
            targets: macros,
            mealsPerDay: profile.meals_per_day,
            skipBreakfast: skipsBreakfast(profile),
            includeSnacks: profile.include_snacks,
            dietaryPreferences: mealRestrictionsOf(profile),
            dislikedFoods: profile.disliked_foods ?? [],
            // WHAT SHE IS ALREADY BEING SERVED, so the swaps offered when a
            // food comes out lead with foods from her own plan rather than
            // whatever the database happens to match on macros.
            pantryFoods: mealPlan.flatMap(m => m.items.flatMap(i => i.ingredients ?? [])),
            todayDate: getSessionDateContext(profile.id).date,
            afterEating: await slotEatenToday(slotName),
          })
          // WHAT ELSE CHANGES, READ OFF A TRIAL — the add-a-food card's rule, on the other three edits too (whole-app
          // test #11: an amount change swapped tonight's dinner and no card said so).
          if (edit.ok) built = { scopeKey: edit.scopeKey, preconditions: edit.preconditions, payload: edit.payload as unknown as Record<string, unknown>, diff: withKnockOn(edit.diff, await mealKnockOn(edit.payload)) }
          else refusal = edit.reason
          }
        }
      } else if (result.proposal.kind === 'propose_custom_meal' && result.proposal.rawArgs) {
        // Same gate as an addition — verifyProposal, in keepPortions mode.
        // The stated amounts are facts; what gets checked is whether the
        // foods resolve, whether they clash with restrictions, and nothing
        // about whether they fit a budget — the pinned-slot rebalance in
        // assembleDay is what fits the day instead.
        if (!macros) {
          refusal = "I need your height, weight, age and sex before I can plan a day around a meal — you can add them in Profile."
        } else {
          const custom = buildCustomMealProposal({
            rawArgs: result.proposal.rawArgs,
            profileId: profile.id,
            targets: macros,
            mealsPerDay: profile.meals_per_day,
            skipBreakfast: skipsBreakfast(profile),
            includeSnacks: profile.include_snacks,
            dietaryPreferences: mealRestrictionsOf(profile),
            dislikedFoods: profile.disliked_foods ?? [],
            todayDate: getSessionDateContext(profile.id).date,
          })
          // The same trial as adding a food: her meal pinned, the week served again.
          if (custom.ok) built = { scopeKey: custom.scopeKey, preconditions: custom.preconditions, payload: custom.payload as unknown as Record<string, unknown>, diff: withKnockOn(custom.diff, await mealKnockOn(custom.payload)) }
          else refusal = custom.reason
        }
      } else if (result.proposal.kind === 'propose_exercise_swap' && result.proposal.rawArgs) {
        // "I DON'T HAVE BANDS" IS ABOUT THE KIT, NOT ONE EXERCISE (live test, 19 Oct 2026). The coach answered it with
        // a swap of one exercise for today and every other band exercise stayed; its own rules (§3b2) say a kit
        // statement takes the kit change. Nothing in code held that, so this does: when her message says she does not
        // have something, the kit card is offered instead, priced across the whole plan. It still waits for her tap.
        // If the kit card cannot be built (nothing on the plan needs that kit), the swap goes ahead as asked.
        const notOwned = kitItemsSaidNotOwned(userSaid)
        const kitCard = notOwned.length > 0 ? await buildKitChangeProposal({ mode: 'hasnt', items: notOwned }, userSaid) : null
        if (kitCard && !('refusal' in kitCard)) {
          built = { scopeKey: kitCard.scopeKey, preconditions: kitCard.preconditions, payload: kitCard.payload, diff: kitCard.diff }
          kindOverride = 'propose_kit_change'
        } else {
          // A CHIP ANSWER CARRIES THE ASK BEHIND IT (28 Nov 2026, found driving a near-copy swap): "Do it anyway" names no
          // lift, so the replacement HE named in the turn the app asked about was replaced by the swap list's first.
          const swap = await buildExerciseSwapProposal(result.proposal.rawArgs, wordsBehindChip(messages, userSaid))
          if (swap.ok) { built = { scopeKey: swap.scopeKey, preconditions: swap.preconditions, payload: swap.payload as unknown as Record<string, unknown>, preImage: swap.preImage, diff: swap.diff }; advice = swap.advice }
          else refusal = swap.reason
        }
      } else if (result.proposal.kind === 'propose_injury_adaptation' && result.proposal.rawArgs) {
        const adaptation = await buildInjuryAdaptationProposal(result.proposal.rawArgs)
        if (adaptation) built = { scopeKey: adaptation.scopeKey, preconditions: adaptation.preconditions, payload: adaptation.payload as unknown as Record<string, unknown>, preImage: adaptation.preImage, diff: adaptation.diff }
        else refusal = injuryAdaptationRefusal(result.proposal.rawArgs)
      } else if (result.proposal.kind === 'propose_injury_as_lasting' && result.proposal.rawArgs) {
        const lasting = await buildLastingInjuryProposal(result.proposal.rawArgs)
        if (lasting) built = { scopeKey: lasting.scopeKey, preconditions: lasting.preconditions, payload: lasting.payload as unknown as Record<string, unknown>, preImage: lasting.preImage, diff: lasting.diff }
        else {
          const area = String(result.proposal.rawArgs.affected_area ?? '')
          refusal = !area
            ? 'Which area is it? Tell me and I can make it a lasting part of your plan.'
            : profile.injuries.includes(area)
              ? `That's already on your injuries list, so every plan already works around ${areaInWords(area)}.`
              : `Nothing in your plan from today loads ${areaInWords(area)}, so there's nothing to change.`
        }
      } else if (result.proposal.kind === 'propose_injury_recovered' && result.proposal.rawArgs) {
        const recovered = buildInjuryRecoveredProposal(result.proposal.rawArgs)
        if ('refusal' in recovered) refusal = recovered.refusal
        else built = { scopeKey: recovered.scopeKey, preconditions: recovered.preconditions, payload: recovered.payload as unknown as Record<string, unknown>, diff: recovered.diff }
      } else if (result.proposal.kind === 'propose_kit_change' && result.proposal.rawArgs) {
        // userSaid, not the tool's quote: see buildKitChangeProposal.
        const kitCard = await buildKitChangeProposal(result.proposal.rawArgs, userSaid)
        if ('refusal' in kitCard) refusal = kitCard.refusal
        else built = { scopeKey: kitCard.scopeKey, preconditions: kitCard.preconditions, payload: kitCard.payload, diff: kitCard.diff }
      } else if (result.proposal.kind === 'propose_equipment_adaptation' && result.proposal.rawArgs) {
        const adaptation = await buildEquipmentAdaptationProposal(result.proposal.rawArgs)
        if (adaptation && 'refusal' in adaptation) refusal = adaptation.refusal
        else if (adaptation) built = { scopeKey: adaptation.scopeKey, preconditions: adaptation.preconditions, payload: adaptation.payload as unknown as Record<string, unknown>, preImage: adaptation.preImage, diff: adaptation.diff }
      } else if (result.proposal.kind === 'propose_volume_change' && result.proposal.rawArgs
        // ONE LIFT'S WEIGHT IS NOT THE DAY'S VOLUME (his device test B7): "heavier on deadlifts" is the dose card's.
        // The day is resolved as every chat edit resolves it (the lead's review S3): "today", "tomorrow" and a weekday
        // ahead, each in its own plan week.
        && oneLiftWeightAsk(userSaid, liftsOnDay(String(result.proposal.rawArgs.day ?? '')).names)) {
        const on = liftsOnDay(String(result.proposal.rawArgs.day ?? ''))
        refusal = oneLiftWeightReply(oneLiftWeightAsk(userSaid, on.names)!, on.sayDay)
      } else if (result.proposal.kind === 'propose_volume_change' && result.proposal.rawArgs) {
        const volume = buildVolumeChangeProposal(result.proposal.rawArgs)
        if (volume && 'refusal' in volume) refusal = volume.refusal
        else if (volume) {
          built = { scopeKey: volume.scopeKey, preconditions: volume.preconditions, payload: volume.payload as unknown as Record<string, unknown>, preImage: volume.preImage, diff: volume.diff }
          // AN ONGOING CUT IN THE BLOCK THAT BUILDS THE WORK UP ASKS FIRST (18 Nov 2026; coded 14 Sep, never reached).
          advice = volumeAdvice(volume.payload as { dayName: string; direction: 'lighter' | 'heavier'; weekNumbers: number[] })
        }
        else refusal = "There's no room to move that session — everything on it is already at a limit."
      } else if (result.proposal.kind === 'propose_session_shorten' && result.proposal.rawArgs) {
        const shorten = buildSessionShortenProposal(result.proposal.rawArgs)
        if (shorten && 'refusal' in shorten) refusal = shorten.refusal
        else if (shorten) built = { scopeKey: shorten.scopeKey, preconditions: shorten.preconditions, payload: shorten.payload as unknown as Record<string, unknown>, preImage: shorten.preImage, diff: shorten.diff }
        else refusal = "I couldn't work out which session you meant — tell me the day and how long you've got."
      } else if (result.proposal.kind === 'propose_session_rebuild' && result.proposal.rawArgs) {
        const rebuilt = await buildSessionRebuildProposal(result.proposal.rawArgs)
        if (rebuilt && 'refusal' in rebuilt) refusal = rebuilt.refusal
        else if (rebuilt) built = { scopeKey: rebuilt.scopeKey, preconditions: rebuilt.preconditions, payload: rebuilt.payload as unknown as Record<string, unknown>, preImage: rebuilt.preImage, diff: rebuilt.diff }
        else refusal = "I couldn't work out which session you meant — tell me the day."
      } else if (result.proposal.kind === 'propose_session_kind_today' && result.proposal.rawArgs) {
        const kindCard = await buildKindTodayCard(result.proposal.rawArgs, userSaid)
        if (kindCard && 'refusal' in kindCard) refusal = kindCard.refusal
        else if (kindCard) built = { scopeKey: kindCard.scopeKey, preconditions: kindCard.preconditions, payload: kindCard.payload as unknown as Record<string, unknown>, preImage: kindCard.preImage, diff: kindCard.diff }
        else refusal = "I can't see today's session just now, so nothing has changed."
      } else if (result.proposal.kind === CONDITIONING_WEEK_KIND) {
        const cw = buildConditioningWeekProposal()
        if ('refusal' in cw) refusal = cw.refusal
        else { built = { scopeKey: cw.scopeKey, preconditions: cw.preconditions, payload: cw.payload as unknown as Record<string, unknown>, preImage: cw.preImage, diff: cw.diff }; kindOverride = 'propose_cardio_session' }
      } else if (result.proposal.kind === 'propose_cardio_session' && result.proposal.rawArgs && sportConditioningAsk(userSaid)) {
        // A SPORT-CONDITIONING ASK IS ANSWERED WITH THE APP'S CONDITIONING WEEK, NEVER ONE CARDED SESSION (6 Dec 2026, his
        // "I want to fit some cardio in to improve my mauy thai cardio" got one card for the day that already held it).
        // The coach's server answers it before the model once deployed; this holds the same rule on the phone.
        refusal = conditioningTurn(profile, weekShapeFrom(shownPlan.find(w => w.week_number === activeSession.liveWeek)))
      } else if (result.proposal.kind === 'propose_cardio_session' && result.proposal.rawArgs) {
        // userSaid, not the tool's quote: see buildCardioSessionProposal.
        const cardio = buildCardioSessionProposal(result.proposal.rawArgs, userSaid)
        if (cardio && 'refusal' in cardio) refusal = cardio.refusal
        else if (cardio) built = { scopeKey: cardio.scopeKey, preconditions: cardio.preconditions, payload: cardio.payload as unknown as Record<string, unknown>, preImage: cardio.preImage, diff: cardio.diff }
        else refusal = "I couldn't work out which day, or how long — tell me the day, roughly how many minutes, and how hard."
      } else if (result.proposal.kind === 'propose_schedule_change' && result.proposal.rawArgs) {
        const schedule = buildScheduleChangeProposal(result.proposal.rawArgs)
        if (schedule) built = { scopeKey: schedule.scopeKey, preconditions: schedule.preconditions, payload: schedule.payload as unknown as Record<string, unknown>, preImage: schedule.preImage, diff: schedule.diff }
        else {
          // NOT A DEAD END. This used to be the whole reply whenever the
          // model reached for this tool by mistake, so a user who asked
          // "what's the exercises I should be doing today" was told, twice
          // and word for word, that her training days were unchanged —
          // an answer to a question she had not asked (measured live,
          // 1 Sep 2026). The prompt now keeps the tool away from that
          // question; this says the honest thing if it ever gets here
          // anyway: what the days ARE, and that it may have misread.
          const current = (profile.training_days ?? []).filter(d => d.available).map(d => d.day)
          refusal = current.length > 0
            ? `You're already training ${current.join(', ')} — nothing to change there. If you were asking something else, like what today's session is, say so and I'll answer that instead.`
            : "Nothing to change there. If you were asking something else, like what today's session is, say so and I'll answer that instead."
        }
      } else if (result.proposal.kind === 'propose_session_length' && result.proposal.rawArgs) {
        const len = buildSessionLengthProposal(result.proposal.rawArgs)
        if (len) built = { scopeKey: len.scopeKey, preconditions: len.preconditions, payload: len.payload as unknown as Record<string, unknown>, preImage: len.preImage, diff: len.diff }
        else {
          // The two ways this can come back null, said apart. Naming the
          // TODAY tool here matters: the whole failure mode of this pair is
          // somebody asking for one and getting the other.
          const current = DURATION_OPTIONS.find(o => o.value === profile.session_duration_preference)?.label ?? 'that length'
          refusal = `Your sessions are already set to ${current}. If you just mean today, tell me how long you have and I'll cut this one down instead.`
        }
      } else if (result.proposal.kind === 'propose_running_goal' && result.proposal.rawArgs) {
        const run = raceDateMissing(userSaid, result.proposal.rawArgs.goal, result.proposal.rawArgs.race_date)
          ? { refusal: RACE_DATE_QUESTION } : buildRunningGoalProposal(result.proposal.rawArgs)
        if (run && 'refusal' in run) refusal = run.refusal
        else if (run) built = { scopeKey: run.scopeKey, preconditions: run.preconditions, payload: run.payload as unknown as Record<string, unknown>, preImage: run.preImage, diff: run.diff }
        else {
          const current = isRunningGoal(profile.running_goal) ? runningGoalLabel(profile.running_goal).toLowerCase() : 'no running goal'
          refusal = `You're already set to ${current}, so there's nothing to change. Tell me a distance (20 minutes non-stop, 5 km, 10 km or a half marathon) or a race date and I'll build it in.`
        }
      } else if (result.proposal.kind === 'propose_style_change' && result.proposal.rawArgs) {
        const style = buildStyleChangeProposal(result.proposal.rawArgs)
        if (style) built = { scopeKey: style.scopeKey, preconditions: style.preconditions, payload: style.payload as unknown as Record<string, unknown>, preImage: style.preImage, diff: style.diff }
        else {
          // Same honesty as the schedule branch: say what the style IS, and
          // that a one-off session is a different request.
          const current = STYLE_OPTIONS.find(o => o.value === (profile.training_style ?? 'hybrid'))?.label ?? 'this style'
          refusal = `You're already training ${current} — nothing to change there. If you meant just today's session, say so and I'll sort that instead.`
        }
      } else if (result.proposal.kind === 'propose_goal_change' && result.proposal.rawArgs) {
        const goal = buildGoalChangeProposal(result.proposal.rawArgs)
        if (goal) built = { scopeKey: goal.scopeKey, preconditions: goal.preconditions, payload: goal.payload as unknown as Record<string, unknown>, preImage: goal.preImage, diff: goal.diff }
        else {
          // Same honesty as the style branch, with one thing added: the goal
          // is the field people most often ASK about rather than instruct, so
          // a no-change here usually means a question was read as a request.
          // Name the goal they already have and leave the door open.
          const current = GOAL_OPTIONS.find(o => o.value === profile.fitness_goal)?.label ?? 'that'
          refusal = `You're already training for ${current.toLowerCase()} — nothing to change there. If you're weighing up a switch, tell me what you're after and I'll talk it through with you.`
        }
      } else if (result.proposal.kind === 'propose_meal_rebalance' || (result.proposal.kind === 'propose_meal_refit' && rebalanceSaid(userSaid).kind !== 'none')) {
        // MOVING CALORIES FROM ONE MEAL TO ANOTHER (20 Oct 2026). Nothing here decides anything: the ask, its amounts,
        // the two new sizes and what else changes all come from the builder the Move sheet calls, over the live week.
        //
        // THE BACKSTOP (the 19 Oct defect): she named two meals and a direction — "move some of lunch's calories to
        // dinner" — and the coach reached for the whole-day resize, which refused with "tell me which". When the refit
        // tool arrives and her own words name two meals and a move, this runs instead; with no readable direction,
        // the app asks which way, with both as buttons. Her words, not the tool's quote, as the kit backstop reads them.
        const raw = result.proposal.rawArgs ?? {}
        const said = rebalanceSaid(userSaid)
        const fromModel = result.proposal.kind === 'propose_meal_rebalance'
        const args = fromModel
          // The amount is HIS when he gave one (the button he tapped, or a number he typed): never the coach's, and
          // never lost because the coach did not repeat it (C6: the app asked "How much?" again, for ever).
          ? { from_slot: raw.from_slot, to_slot: raw.to_slot, kcal: kcalSaid(userSaid) ?? raw.kcal, date: raw.date }
          : said.kind === 'ordered' ? { from_slot: said.from, to_slot: said.to, kcal: said.kcal ?? undefined } : null
        if (!onMealRebalance) {
          refusal = REBALANCE.refusals.noBody
        } else if (!args && said.kind === 'unordered') {
          const [a, b] = said.slots
          refusal = `${REBALANCE.refusals.whichWay(a, b)}\n[QUICK_REPLIES: "${REBALANCE.refusals.whichWayChip(a, b)}" | "${REBALANCE.refusals.whichWayChip(b, a)}"]`
        } else {
          const moved = await onMealRebalance.plan(args ?? {})
          if (moved.ok) {
            built = { scopeKey: moved.scopeKey, preconditions: moved.preconditions, payload: moved.payload as unknown as Record<string, unknown>, diff: moved.diff }
            kindOverride = 'propose_meal_rebalance'
          } else {
            // "HOW MUCH?" IS THE APP'S QUESTION, with the amounts as buttons whose words carry the amount and the meal.
            refusal = moved.ask ? rebalanceAskText(moved.reason, moved.ask) : moved.reason
          }
        }
      } else if (result.proposal.kind === 'propose_fat_loss_change') {
        const fl = buildFatLossProposal(result.proposal.rawArgs ?? {})
        if (fl.ok) built = { scopeKey: fl.scopeKey, preconditions: fl.preconditions, payload: fl.payload, diff: fl.diff }
        else refusal = fl.refusal
      } else if (result.proposal.kind === 'propose_meal_refit') {
        const refit = buildMealRefitProposal(result.proposal.rawArgs ?? {})
        if (refit) built = { scopeKey: refit.scopeKey, preconditions: refit.preconditions, payload: refit.payload, diff: refit.diff }
        else if (!macros) {
          refusal = "I need your height, weight, age and sex before I can work out whether your meals fit — you can add them in Profile."
        } else {
          // NO CARD, AND A REASON RATHER THAN A SHRUG. Two different days land
          // here and they deserve different sentences: one where the meals
          // already fit, and one where they do not fit and resizing would not
          // fix it. The second is the goal-change shape — calories move and
          // protein does not, so scaling everything to reach the calories
          // drags protein further out than it started. Saying "no" and saying
          // WHY is what stops the next message being the same request again.
          refusal = mealRefit
            ? "Resizing wouldn't fix these — they're the wrong shape for your numbers rather than the wrong size, so the portions can't get there. Want me to build you a new set of meals around your current targets instead?"
            // NEVER "TELL ME WHICH" WHEN SHE ALREADY DID (19 Oct 2026). Two meals named with a move reach the calorie
            // move above; two named without one ("lunch and dinner are over") get the sentence that offers it.
            : REBALANCE.refitFits(mealsNamed(userSaid).length >= 2)
        }
      } else if (result.proposal.kind === 'propose_eating_out') {
        const out = await buildEatingOutProposal(result.proposal.rawArgs ?? {}, userSaid)
        if (out.ok) built = { scopeKey: out.scopeKey, preconditions: out.preconditions, payload: out.payload as unknown as Record<string, unknown>, diff: out.diff }
        else refusal = out.refusal
      } else if (result.proposal.kind === 'propose_cardio_log') {
        const cardio = buildCardioLogProposal(result.proposal.rawArgs ?? {})
        if (cardio.ok) built = { scopeKey: cardio.scopeKey, preconditions: cardio.preconditions, payload: cardio.payload as unknown as Record<string, unknown>, diff: cardio.diff }
        else refusal = cardio.refusal
      } else if (result.proposal.kind === 'propose_circuit_score') {
        const sc = buildCircuitScoreProposal(userSaid)
        if (sc.ok) built = { scopeKey: sc.scopeKey, preconditions: sc.preconditions, payload: sc.payload, diff: sc.diff }
        else refusal = sc.refusal
      } else if (result.proposal.kind === 'propose_circuit_log') {
        const circuit = buildCircuitLogProposal(result.proposal.rawArgs ?? {})
        if (circuit.ok) built = { scopeKey: circuit.scopeKey, preconditions: circuit.preconditions, payload: circuit.payload as unknown as Record<string, unknown>, diff: circuit.diff }
        else refusal = circuit.refusal
      } else if (result.proposal.kind === 'propose_plan_pause') {
        const pp = buildPlanPauseProposal(result.proposal.rawArgs ?? {})
        if (pp.ok) built = { scopeKey: pp.scopeKey, preconditions: pp.preconditions, payload: pp.payload, diff: pp.diff }
        else refusal = pp.refusal
      } else if (result.proposal.kind === 'propose_block_decision') {
        const bd = await buildBlockDecisionProposal(result.proposal.rawArgs ?? {})
        if (bd.ok) built = { scopeKey: bd.scopeKey, preconditions: bd.preconditions, payload: bd.payload, diff: bd.diff }
        else refusal = bd.refusal
      } else if (result.proposal.kind === 'propose_readiness_lighter') {
        const rd = await buildReadinessProposal(result.proposal.rawArgs ?? {}, userSaid)
        if (rd.ok) built = { scopeKey: rd.scopeKey, preconditions: rd.preconditions, payload: rd.payload, diff: rd.diff }
        else refusal = rd.refusal
      } else if (result.proposal.kind === 'propose_plan_update') {
        const upd = await buildPlanUpdateProposal(result.proposal.rawArgs ?? {})
        if (upd.ok) built = { scopeKey: upd.scopeKey, preconditions: upd.preconditions, payload: upd.payload, diff: upd.diff }
        else refusal = upd.refusal
      } else if (result.proposal.kind === 'propose_plan_restart') {
        const restart = buildPlanRestartProposal(result.proposal.rawArgs ?? {})
        if (restart.ok) built = { scopeKey: restart.scopeKey, preconditions: restart.preconditions, payload: restart.payload, diff: restart.diff }
        else refusal = restart.refusal
      } else if (result.proposal.kind === 'propose_meal_top_up') {
        const topUp = await buildMealTopUpProposal(result.proposal.rawArgs ?? {})
        if (topUp.ok) built = { scopeKey: topUp.scopeKey, preconditions: topUp.preconditions, payload: topUp.payload, diff: topUp.diff }
        else refusal = topUp.refusal
      } else if (result.proposal.kind === 'propose_meal_day_move') {
        // SWAPPING A MEAL WITH ANOTHER DAY'S. Nothing here decides anything:
        // the dishes, the other meals the swap changes, the days that fall out
        // of target and the shopping list all come from the same builder the
        // Move sheet uses, run over the live week. The model supplied a meal
        // and two days and no numbers.
        const raw = result.proposal.rawArgs ?? {}
        if (!onMealDayMovePlan) {
          refusal = DAY_MOVE.refusals.noBody
        } else {
          const moved = await onMealDayMovePlan({ meal_slot: String(raw.meal_slot ?? ''), from_date: String(raw.from_date ?? ''), to_date: String(raw.to_date ?? ''), to_slot: String(raw.to_meal_slot ?? '') })
          if (moved.ok) built = { scopeKey: moved.scopeKey, preconditions: moved.preconditions, payload: moved.payload as unknown as Record<string, unknown>, diff: moved.diff }
          else refusal = moved.reason
        }
      } else if (result.proposal.kind === 'propose_concurrent_activity' && result.proposal.rawArgs) {
        const activity = buildConcurrentActivityProposal(result.proposal.rawArgs, userSaid)
        if (activity) built = { scopeKey: activity.scopeKey, preconditions: activity.preconditions, payload: activity.payload as unknown as Record<string, unknown>, preImage: activity.preImage, diff: activity.diff }
        else {
          // Either it is already recorded exactly like that, or no day the
          // app recognises survived — both are "nothing to propose", and the
          // honest reply names what IS recorded rather than pretending.
          const have = (profile.concurrent_activities ?? []).map(describeActivity)
          refusal = have.length > 0
            ? `I've already got ${have.join(' and ')} down, and the plan is built around it. If the days have changed, tell me the new ones and I'll move things.`
            : "I couldn't tell which days that's on — which evenings is it? Then I'll rebuild the week around it."
        }
      } else if (result.proposal.kind === 'propose_rest_day' && result.proposal.rawArgs) {
        const addedOn = addedSessionOnDate(result.proposal.rawArgs)
        const rest = addedOn ? null : buildRestDayProposal(result.proposal.rawArgs)
        // A REST DAY ON THE PLAN HOLDING A SESSION HE ADDED (5 Dec 2026): "make today a rest day" recorded a rest he
        // chose over a day the plan already rests. It is already one; the card offers to take his session off instead.
        if (addedOn) {
          const rm = buildAddedSessionRemoveProposal(addedOn)
          if (rm.ok) { built = { scopeKey: rm.scopeKey, preconditions: rm.preconditions, payload: rm.payload as unknown as Record<string, unknown>, preImage: rm.preImage, diff: { ...rm.diff, lead: `${rm.payload.sayDay ?? addedOn} is already a rest day on your plan. ${rm.diff.lead}` } }; advice = rm.advice; kindOverride = 'propose_exercise_remove' }
          else refusal = `${rm.reason} It's already a rest day on your plan.`
        } else if (rest) built = { scopeKey: rest.scopeKey, preconditions: rest.preconditions, payload: rest.payload as unknown as Record<string, unknown>, diff: rest.diff }
        else refusal = "There's no session on that day to rest from — it's already a rest day on your plan."
      } else if (result.proposal.kind === 'propose_weigh_in' && result.proposal.rawArgs) {
        // A weight told to the coach that is far from the last one: asked
        // about, not saved (Ashley, 9 Oct 2026). The card's question is worked
        // out from the app's own read of the weigh-ins — weigh-in-proposal.ts.
        const weighIn = buildWeighInProposal(profile.id, result.proposal.rawArgs, await getWeighInPicture(profile.id))
        if (weighIn) built = { scopeKey: weighIn.scopeKey, preconditions: weighIn.preconditions, payload: weighIn.payload as unknown as Record<string, unknown>, diff: weighIn.diff }
        else refusal = "That weight doesn't look right — could you give it to me in kilograms (e.g. 86.4)?"
      } else if (['propose_meals_elsewhere', 'propose_freestyle_day', 'propose_cardio_days', 'propose_enjoyed_training', 'propose_macro_split', 'propose_water_target', 'propose_profile_answer'].includes(result.proposal.kind)) {
        const route = await buildRouteCard(result.proposal.kind, result.proposal.rawArgs ?? {}, userSaid)
        if ('refusal' in route) refusal = route.refusal
        else built = { scopeKey: route.scopeKey, preconditions: route.preconditions, payload: route.payload, preImage: route.preImage, diff: route.diff }
      } else if (result.proposal.kind === 'propose_exercise_dose') {
        const dose = await buildExerciseDoseProposal(result.proposal.rawArgs ?? {}, userSaid)
        if (dose.ok) built = { scopeKey: dose.scopeKey, preconditions: dose.preconditions, payload: dose.payload as unknown as Record<string, unknown>, preImage: dose.preImage, diff: dose.diff }
        else refusal = dose.reason
      } else if (result.proposal.kind === 'propose_lift_effort') {
        const le = await buildLiftEffortProposal(result.proposal.rawArgs ?? {})
        if (le.ok) built = { scopeKey: le.scopeKey, preconditions: le.preconditions, payload: le.payload as unknown as Record<string, unknown>, diff: le.diff }
        else refusal = le.reason
      } else if (result.proposal.kind === 'propose_own_workout') {
        const ow = buildOwnWorkoutProposal(result.proposal.rawArgs ?? {}, userSaid)
        if (ow.ok) built = { scopeKey: ow.scopeKey, preconditions: ow.preconditions, payload: ow.payload as unknown as Record<string, unknown>, diff: ow.diff }
        else refusal = ow.reason
      } else if (result.proposal.kind === 'propose_train_today') {
        const tt = buildTrainTodayProposal(result.proposal.rawArgs ?? {})
        if (tt.ok) built = { scopeKey: tt.scopeKey, preconditions: tt.preconditions, payload: tt.payload as unknown as Record<string, unknown>, diff: tt.diff }
        else refusal = tt.reason
      } else if (result.proposal.kind === 'propose_session_activity_swap' && result.proposal.rawArgs) {
        const sw = buildSwapForActivityProposal(result.proposal.rawArgs)
        if (sw) built = { scopeKey: sw.scopeKey, preconditions: sw.preconditions, payload: sw.payload as unknown as Record<string, unknown>, diff: sw.diff }
        else {
          // A REST DAY HAS NOTHING TO SWAP, AND THAT IS NEVER THE ANSWER (28 Nov 2026, his "Add a weight session just
          // for today" answered "There's no session on Saturday to swap"): weights asked for today become the borrow
          // card, so his sentence works before the chat-gemini deploy; anything else is offered, never refused.
          const raw = result.proposal.rawArgs
          const onToday = !raw.date || raw.date === activeSession.date
          const wantsWeights = asksForWeightsSession(`${String(raw.activity_name ?? '')} ${userSaid}`)
          const tt = onToday && wantsWeights ? buildTrainTodayProposal({}) : null
          if (tt?.ok) {
            built = { scopeKey: tt.scopeKey, preconditions: tt.preconditions, payload: tt.payload as unknown as Record<string, unknown>, diff: tt.diff }
            kindOverride = 'propose_train_today'
          } else refusal = tt && !tt.ok ? tt.reason
            : "That's already a rest day on your plan, so there's no session to swap. I can bring one of this week's sessions onto it, or put some cardio on it instead."
        }
      } else if (result.proposal.kind === 'propose_exercise_add' && result.proposal.rawArgs) {
        const ad = await buildExerciseAddProposal(result.proposal.rawArgs)
        if (ad.ok) { built = { scopeKey: ad.scopeKey, preconditions: ad.preconditions, payload: ad.payload as unknown as Record<string, unknown>, preImage: ad.preImage, diff: ad.diff }; advice = ad.advice }
        else refusal = ad.reason
      } else if (result.proposal.kind === 'propose_exercise_ban' && result.proposal.rawArgs) {
        const bn = await buildExerciseBanProposal(result.proposal.rawArgs)
        if (bn.ok) {
          built = { scopeKey: bn.scopeKey, preconditions: bn.preconditions, payload: bn.payload as unknown as Record<string, unknown>, preImage: bn.preImage, diff: bn.diff }
          // A BAN OF THE LIFT THE BLOCK IS BUILT ON ASKS FIRST (18 Nov 2026; coded 14 Sep, never reached). Read off
          // this week: the day where the named lift is the main lift, if there is one.
          advice = banAdvice(String((bn.payload as { exerciseName?: unknown }).exerciseName ?? result.proposal.rawArgs.item ?? ''))
        }
        else refusal = bn.reason
      } else if (result.proposal.kind === 'propose_session_delete' && result.proposal.rawArgs) {
        const sd = await buildSessionDeleteProposal(result.proposal.rawArgs)
        if (sd.ok) built = { scopeKey: sd.scopeKey, preconditions: sd.preconditions, payload: sd.payload as unknown as Record<string, unknown>, diff: sd.diff }
        else refusal = sd.reason
      } else if (result.proposal.kind === 'propose_log_remove') {
        // A MEAL, FOOD OR WATER ENTRY OFF TODAY'S LOG (Batch 2 item 1): which, from his words and today's own logs.
        const { decideLogRemove, LOG_REMOVE_WORDS } = await import('@/lib/log-remove-chat')
        const { readLogsForDate } = await import('@/lib/water-store')
        const date = activeSession.date
        // AN UNEXPECTED 'what' IS NOT A MEAL (the lead's review, 5 Dec 2026): only 'meal', 'food' and 'water' are read.
        const rawWhat = String(result.proposal.rawArgs?.what ?? '').toLowerCase()
        const what: 'meal' | 'water' | null = rawWhat === 'water' ? 'water' : rawWhat === 'meal' || rawWhat === 'food' ? 'meal' : null
        // A MEAL READ THAT DID NOT REACH THE SERVER IS SAID (the lead's re-review): never "no meals logged" off a cold cache.
        const { readTodayLedger } = await import('@/lib/meal-store')
        const mealRead = what === 'meal' ? await readTodayLedger(profile.id, date, macros ?? { calories: 0, protein: 0, carbs: 0, fat: 0 }).catch(() => null) : null
        const events = what === 'meal' ? (mealRead?.fromServer ? mealRead.ledger.events : null) : []
        // A FAILED WATER READ IS SAID, never read as "no water logged" (readLogsForDate says whether the database answered).
        const waterRead = what === 'water' ? await readLogsForDate(profile.id, date).catch(() => ({ rows: [], readFailed: true })) : { rows: [], readFailed: false }
        const water = waterRead.readFailed ? null : waterRead.rows
        if (what === null) refusal = 'Which do you want taken off today\'s log: a meal, a food or a water entry?'
        else if (events === null || water === null) refusal = "I couldn't read today's log just now. Try again in a moment."
        else {
          const d = decideLogRemove({ what, item: String(result.proposal.rawArgs?.item ?? ''), userSaid: userSaid ?? '', events, water })
          if (d.kind === 'ask') refusal = d.say
          else built = {
            scopeKey: `${profile.id}:propose_log_remove:${date}:${d.kind === 'meal' ? d.events.map(e => e.clientId).join(',') : d.rows.map(r => r.id).join(',')}`,
            preconditions: {},
            payload: d.kind === 'meal'
              ? { what: 'meal', date, line: d.line, events: d.events as unknown as Record<string, unknown>[] }
              : { what: 'water', date, line: d.line, row: d.row as unknown as Record<string, unknown>, rows: d.rows as unknown as Record<string, unknown>[], sameAmount: water.filter(r => r.amount_ml === d.row.amount_ml).length },
            diff: { lead: LOG_REMOVE_WORDS.lead(d.line), rows: [], reversible: true },
          }
        }
      } else if (result.proposal.kind === 'propose_set_delete') {
        // ONE SET OFF TODAY'S LOG (Batch 2 item 4): which set, from his words and today's own log, or what to ask.
        const { decideSetDelete, SET_DELETE_WORDS } = await import('@/lib/set-delete-chat')
        const d = decideSetDelete({ exercisePhrase: String(result.proposal.rawArgs?.exercise ?? ''), userSaid: userSaid ?? '', todayLogs: activeSession.logs })
        if (d.kind === 'ask') refusal = d.say
        else {
          const r = d.row
          const key = { exerciseId: r.exercise_id ?? '', setNumber: r.set_number, isWarmup: !!r.is_warmup, dropIndex: r.drop_index ?? 0 }
          built = {
            scopeKey: `${profile.id}:propose_set_delete:${activeSession.date}:${key.exerciseId}:${key.setNumber}:${key.isWarmup}:${key.dropIndex}`,
            preconditions: {},
            payload: { date: activeSession.date, key, line: d.line, row: r as unknown as Record<string, unknown>, ...(r.circuit ? { scoreId: scoreHolding(profile.id ?? '', activeSession.date, key) } : {}) },
            diff: { lead: SET_DELETE_WORDS.lead(d.line), rows: [], reversible: true },
          }
        }
      } else if (result.proposal.kind === 'propose_cardio_remove' && result.proposal.rawArgs) {
        // TODAY'S SESSION BEFORE THE LOG (5 Dec 2026): "remove the face pull session I just added" offered his walk. A
        // request naming today's session goes to the session; the log only when HIS words name what is logged.
        const when = chatLogDay(result.proposal.rawArgs.date)
        const routed = when.kind === 'today' ? await removeRouteToday(String(result.proposal.rawArgs.activity ?? ''), userSaid ?? '') : null
        if (routed?.route === 'session') {
          const rm = routed.exercise ? buildExerciseRemoveProposal({ item: routed.exercise, day: 'today' }) : buildAddedSessionRemoveProposal('today')
          if (rm.ok) { built = { scopeKey: rm.scopeKey, preconditions: rm.preconditions, payload: rm.payload as unknown as Record<string, unknown>, preImage: rm.preImage, diff: rm.diff }; advice = rm.advice; kindOverride = 'propose_exercise_remove' }
          else refusal = rm.reason
        } else if (routed?.route === 'ask') {
          // Nothing his words name: the log tool still says what the day holds when the model's word matches nothing
          // ("I couldn't find "swim" logged today. It has: Walk…"); only a log it would PICK without his word is asked.
          const cr = await buildCardioRemoveProposal(result.proposal.rawArgs)
          refusal = cr.ok ? routed.ask : cr.reason
        } else {
          const cr = await buildCardioRemoveProposal(result.proposal.rawArgs)
          if (cr.ok) built = { scopeKey: cr.scopeKey, preconditions: cr.preconditions, payload: cr.payload as unknown as Record<string, unknown>, diff: cr.diff }
          else refusal = cr.reason
        }
      } else if (result.proposal.kind === 'propose_exercise_remove' && result.proposal.rawArgs) {
        const rm = buildExerciseRemoveProposal(result.proposal.rawArgs)
        if (rm.ok) { built = { scopeKey: rm.scopeKey, preconditions: rm.preconditions, payload: rm.payload as unknown as Record<string, unknown>, preImage: rm.preImage, diff: rm.diff }; advice = rm.advice }
        else {
          // A LOGGED ACTIVITY IS NOT ON THE PLAN (27 Nov 2026, his "I accidentally added a walk today. Remove it",
          // answered "I couldn't match Walk to anything on Thursday"): when the named thing is not in the session
          // but IS logged on that day, the card offers to take the log off. Only for today, the day a log is made.
          const rawDay = String(result.proposal.rawArgs.day ?? '').trim().toLowerCase()
          const today = !rawDay || rawDay === 'today' || rawDay === new Date(`${activeSession.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
          const logged = today ? await buildCardioRemoveProposal({ date: activeSession.date, activity: result.proposal.rawArgs.item }) : null
          // Only a log HIS words name (5 Dec 2026): the model's item alone never picks one.
          if (logged?.ok && removeRoute({ said: userSaid ?? '', session: null, logged: [logged.payload.log.activity_name ?? ''] }) === 'log') {
            built = { scopeKey: logged.scopeKey, preconditions: logged.preconditions, payload: logged.payload as unknown as Record<string, unknown>, diff: logged.diff }
            kindOverride = 'propose_cardio_remove'
          } else refusal = rm.reason
        }
      } else if (result.proposal.kind === 'propose_exercise_reorder' && result.proposal.rawArgs) {
        const ro = buildExerciseReorderProposal(result.proposal.rawArgs)
        if (ro.ok) { built = { scopeKey: ro.scopeKey, preconditions: ro.preconditions, payload: ro.payload as unknown as Record<string, unknown>, preImage: ro.preImage, diff: ro.diff }; advice = ro.advice }
        else refusal = ro.reason
      } else if (result.proposal.kind === 'propose_missed_session' && result.proposal.rawArgs) {
        const missed = buildMissedSessionProposal(result.proposal.rawArgs)
        if (missed) built = { scopeKey: missed.scopeKey, preconditions: missed.preconditions, payload: missed.payload as unknown as Record<string, unknown>, diff: missed.diff }
        else refusal = "I can't mark that as missed — either there's no session on that day, or it hasn't happened yet. If it's still coming up, I can move it or rest it instead."
      } else if (result.proposal.kind === 'propose_session_move' && result.proposal.rawArgs) {
        const ra = result.proposal.rawArgs
        const isoArg = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
        // DO BOTH (his 28 Nov ruling), when the coach read it as both: refused with its reason, never turned into a swap.
        const bothOn = ra.how === 'both' ? isoArg(ra.to_date) ?? activeSession.date : null
        const source = isoArg(ra.from_date)
        const at = (d: string) => sessionForDate({ date: d, plan: planForDate(d), moves: movesAround }).day
        const second = bothOn && source && source !== bothOn && dayHasSession(at(bothOn)) && !trainedOnDate(source) ? at(source) : null
        const both = bothOn && second && dayHasSession(second) ? sessionAsOwnWorkout(second, bothOn) : null
        if (both?.ok) {
          // It MOVES: a session still to come is not also due on its own day.
          const restOn = source! >= activeSession.date ? source! : null
          const { replaces: _asked, ...payload } = both.payload as unknown as Record<string, unknown>
          void _asked
          kindOverride = 'propose_own_workout'
          built = { scopeKey: both.scopeKey, preconditions: both.preconditions, payload: { ...payload, ...(restOn ? { restOn } : {}) }, diff: { ...both.diff, lead: ask(`add ${second!.focus} to ${bothOn === activeSession.date ? 'today' : dayNameOf(bothOn!)}, as well as what's already there`), editable: undefined, implications: [{ severity: 'warn', text: 'Two sessions in one day is a lot: expect less in the second, and an easier day after.' }, ...(restOn ? [{ severity: 'info' as const, text: `${dayNameOf(restOn)} is then a rest day: it isn't owed twice.` }] : [])] } }
        }
        const move = both ? { ok: false as const, reason: both.ok ? '' : both.reason } : buildSessionMoveProposal(ra, userSaid)
        if (both?.ok) { /* built above */ }
        else if (move.ok) built = { scopeKey: move.scopeKey, preconditions: move.preconditions, payload: move.payload as unknown as Record<string, unknown>, diff: move.diff }
        else refusal = move.reason
      } else if (APPEND_PROPOSAL_KINDS.has(result.proposal.kind) && result.proposal.rawArgs) {
        // Structural fix: record_fact/record_goal/add_to_grocery_list/
        // check_off_grocery_item/log_water now arrive here too whenever
        // classifyImperative didn't confidently classify the request —
        // previously a bare offer with nothing to resolve on a later "yes".
        // A GOAL MISSING A NUMBER IS ASKED ABOUT, NEVER CARDED (goal-ask.ts):
        // "Set goal: Barbell Bench Press" with no target could only fail on Apply.
        // And a card that IS offered says both numbers, so she can see what Apply sets.
        const ga = result.proposal.rawArgs
        const goal = result.proposal.kind === 'record_goal' ? {
          metric: String(ga.metric || ''),
          trackable: ga.trackable === 'measurable' ? 'measurable' as const : 'directional' as const,
          metricRef: ga.metric_ref ? String(ga.metric_ref).trim() : undefined,
          baselineValue: goalStart(ga).baselineValue,
          targetValue: typeof ga.target_value === 'number' ? ga.target_value : undefined,
        } : null
        const goalQuestion = goal ? goalAsk(goal) : null
        // "I DON'T LIKE SALMON" ARRIVES HERE TOO, as a record_fact proposal when the coach did not save it outright (15 Nov
        // 2026, browser test: a "Remember — salmon" Apply card AND the "just this meal, or never?" question). The ask is
        // his ruling ("Ask, and hold Tuesday"), so the card is not built and the question is the turn, asked once.
        const dislikeToAsk = result.proposal.kind === 'record_fact' && ga.kind === 'food_preference' && ga.polarity !== 'like'
          ? foodDislikesToAsk(userSaid ?? '') : []
        if (goalQuestion) refusal = goalQuestion
        else if (dislikeToAsk.length > 0) refusal = DISLIKE_ASK.turn(dislikeToAsk)
        else {
          built = buildIntentProposal(result.proposal.kind, ga, profile.id, todaySteps)
          if (goal && goal.trackable === 'measurable' && built.diff.rows[0]) {
            built.diff.rows[0].after = goalLabel(goal.metric, goal.metricRef, goal.baselineValue as number, goal.targetValue as number)
          }
        }
      } else if (result.proposal.diff && result.proposal.payload && result.proposal.scopeKey) {
        built = { scopeKey: result.proposal.scopeKey, preconditions: result.proposal.preconditions ?? {}, payload: result.proposal.payload, preImage: result.proposal.preImage, diff: result.proposal.diff }
      }

      // EVERY COACH REBUILD: the start she asked for, and a card read off a trial of the rebuild (run 5, H28).
      if (built && REBUILD_CARD_KINDS.has(result.proposal.kind)) {
        const finished = await finishRebuildCard(result.proposal.kind, built as Parameters<typeof finishRebuildCard>[1], result.proposal.rawArgs ?? {})
        if ('refusal' in finished) { built = null; refusal = finished.refusal } else built = finished.built
      }

      if (!built) {
        // WHAT THE COACH IS TOLD (31 Dec 2026): the app's reason, handed back so the coach answers in its own words or calls
        // the right tool. Never for what must be exact: pain or a symptom, a GP hold, pregnancy, or a food against his rules.
        // Nor when the app has already asked a clear question with its answers on buttons: a second go is only a slower one.
        const asked = /\[QUICK_REPLIES:/.test(refusal ?? '')
        const exact = wordsProblem?.rule === 'triaged' || wordsProblem?.rule === 'gp' || !!gpPlanSay(profile) || isPregnant(profile) || SYMPTOM_WORDS.test(userSaid) || mentionsPain(userSaid)
          || (FOOD_OFFER_KINDS.has(result.proposal.kind) && !MEAL_PLACE_KINDS.has(result.proposal.kind))
        if (!exact && !asked) handBackRef.current = { tool: result.proposal.kind, args: result.proposal.rawArgs ?? {}, why: refusal ?? UNKNOWN_PROPOSAL_REFUSAL }
        // A QUESTION IS NEVER ANSWERED WITH A BARE QUESTION (5 Dec 2026, refusal-turn.ts): on a turn where he asked, the
        // coach's answer stays first and the app adds its recommendation or how-to-decide line before its own question.
        return { text: refusalTurn({ kind: result.proposal.kind, args: result.proposal.rawArgs, said: userSaid, answer: answerFirstText(result), refusal: refusal ?? UNKNOWN_PROPOSAL_REFUSAL, profile }), outcome: 'refused' }
      }

      // A DAY HE MARKED (rested, missed, swapped, moved) IS EDITED WITH A WORD ABOUT THE MARK (28 Nov 2026, his "we just
      // guide them and tell them the whys"): editTarget no longer refuses it, and its note goes on the card first.
      if (DAY_NOTE_KINDS.has(kindOverride ?? result.proposal.kind)) {
        const ref = sessionRefForDayArg(String(result.proposal.rawArgs?.day ?? ''), { todayDate: activeSession.date, cells: dayCells, weekNumber: activeSession.liveWeek })
        const note = 'refusal' in ref ? undefined : (() => { const t = editTarget(ref); return t.ok ? t.note : undefined })()
        if (note) built = { ...built, diff: { ...built.diff, implications: [{ severity: 'info', text: note }, ...(built.diff.implications ?? [])] } }
      }

      // A SCOPE HE HAS ALREADY SAID IS NOT ASKED AGAIN (17 Nov 2026): "for today" keeps one Apply, no "Just today".
      {
        const scopeNow = (built.payload as { scope?: unknown }).scope
        const editable = built.diff.editable
        if (typeof scopeNow === 'string' && editable?.some(e => e.field === 'scope' && e.options.includes('today') && e.options.includes('permanent'))
          && !scopeChoiceNeeded(scopeNow, userSaid)) {
          const rest = editable.filter(e => e.field !== 'scope')
          built = { ...built, diff: { ...built.diff, editable: rest.length > 0 ? rest : undefined } }
        }
      }

      // ---------------------------------------------------------------
      // WHAT IT COSTS THE GOAL — one step, every path that computed it.
      //
      // Deliberately AFTER the per-kind branches and BEFORE the pending row
      // is written, because those are the two facts that make it correct: by
      // here the trial has been run by whichever builder owns it, and nothing
      // has been persisted yet, so a tier-2 ask can still choose not to
      // create a card at all.
      //
      // TIER 2 RETURNS A QUESTION AND NO ROW. That is the decision recorded on
      // 14 Sep 2026 and the reason this sits here rather than on the card: an
      // ask that still wrote a pending action would be a warning with a
      // Confirm button under it, which is the thing it was chosen over.
      // MEALS JOIN THE SAME STEP, rather than getting a second one beside it.
      // Derived from the built payload, so every meal kind that produces a
      // verified option is covered by construction — including any added
      // later, which a per-branch wiring would silently miss. Only when a
      // per-kind branch has not already produced advice (none do today; this
      // is the precedence a future exercise/meal hybrid would need).
      if (!advice && built) {
        advice = adviseMealEdit(
          kindOverride ?? result.proposal.kind,
          built.payload,
          typeof result.proposal.rawArgs?.food === 'string' ? result.proposal.rawArgs.food : undefined,
        )
      }

      if (advice) {
        const guards = { alreadyAsked: readAskedKeys(), sessionRunning: activeSession.status === 'running' }

        // WHY, BEFORE WHAT IT COSTS. docs/how-the-app-talks-about-a-change.md
        // §3: "the bench is busy", "my shoulder hurts" and "I hate this
        // exercise" are three different problems, and answering all three with
        // the same swap gets two of them wrong.
        //
        // ONLY WHEN THE VERDICT IS NOT ALREADY A QUESTION. A tier 2 asks its
        // own, and since 15 Sep its chips ARE these chips — so asking here too
        // would be the same question twice. That is the whole reason the reason
        // ask sits before the tier-2 block rather than replacing it.
        //
        // The guards are the existing ones, deliberately: once per block per
        // thing, and never mid-session for a today change. A separate counter
        // would let someone be asked twice about one exercise in one block by
        // two different mechanisms, which is exactly the nagging §10's shape
        // rules exist to prevent. The key is prefixed so it cannot collide
        // with the trade-off's own.
        const r = advice.reasoned
        if (r && !r.reasonGiven && advice.verdict.tier !== 2) {
          const reasonKey = `reason:${advice.key}`
          if (askIsAllowed(reasonKey, advice.scope, guards)) {
            markAsked(reasonKey)
            return { text: askText({
              tier: 2,
              cost: null,
              alternatives: reasonChipsFor(r.kind),
              question: reasonQuestion(r.kind, r.exerciseName),
              reason: 'no reason given with the request',
            }) }
          }
        }

        // A SIZED ANSWER IS NEVER REPLACED BY A QUESTION (device test B6): he asked how much, so the portion is the
        // answer and what it costs the day goes on the card beside it.
        const sizedAnswer = (kindOverride ?? result.proposal.kind) === 'propose_meal_addition' && result.proposal.rawArgs?.as_suggestion === true
        if (!sizedAnswer && shouldAsk(advice.verdict, advice.key, advice.scope, guards)) {
          markAsked(advice.key)
          return { text: askText(advice.verdict) }
        }
        // Guarded out — asked already this block, or they are mid-session.
        // It still cost something, so it goes on the card instead of vanishing.
        built = { ...built, diff: applyTradeoff(built.diff, downgradeToCard(advice.verdict)) }
      }

      // THE COACH'S OWN "REASON" IS NEVER A LINE ON THE CARD (his live report, 18 Dec 2026; card-rationale.ts): every kind.
      built = { ...built, diff: withoutCoachReason(built.diff, result.proposal.rawArgs) }

      const proposalKind = kindOverride ?? result.proposal.kind
      const row = await createPendingAction({
        profileId: profile.id,
        actionClass: APPEND_PROPOSAL_KINDS.has(proposalKind) ? 'append' : 'plan_mutation',
        kind: proposalKind,
        scopeKey: built.scopeKey,
        preconditions: built.preconditions,
        payload: built.payload,
        preImage: built.preImage,
        diff: built.diff,
      })
      const pendingAction: ChatPendingActionView = { id: row.id, kind: row.kind, status: row.status, diff: row.diff, expiresAt: row.expires_at }
      // ONE OFFER, ONE CARD (6 Dec 2026, his live chat: the coach re-sent the same offer, the store handed back the open
      // row, and two cards shared it; Apply on one left the other asking "Want me to put...?" beside its receipt). The
      // newest turn carries the card; the older message loses its buttons and its question (the coach's history keeps both).
      setMessages(prev => prev.map(m => m.pendingAction?.id === row.id ? { ...m, pendingAction: undefined, shownContent: withoutOfferWords(m.content, describeProposalClientSide(m.pendingAction)) } : m))
      // THE OFFER THIS ONE REPLACED goes grey now, not at its next tap (QA walk N1): one live offer per thing on screen.
      // A NEWER OFFER FOR THE SAME DAY REPLACES THE OLDER ONE, whatever kind each is (31 Dec 2026): the old card simply goes.
      if (SAME_DAY_KINDS.has(row.kind)) {
        setMessages(prev => prev.map(m => m.pendingAction && m.pendingAction.id !== row.id && SAME_DAY_KINDS.has(m.pendingAction.kind) && ['pending', 'expired'].includes(m.pendingAction.status)
          ? { ...m, pendingAction: { ...m.pendingAction, status: 'stale', superseded: true } } : m))
        void supabase.from('pending_actions').update({ status: 'stale' }).eq('profile_id', profile.id).eq('status', 'pending').in('kind', [...SAME_DAY_KINDS]).neq('id', row.id).then(() => {})
      }
      if (row.supersededId) {
        const old = row.supersededId
        setMessages(prev => prev.map(m => m.pendingAction?.id === old && m.pendingAction.status === 'pending'
          ? { ...m, pendingAction: { ...m.pendingAction, status: 'stale', superseded: true } }
          : m))
      }
      // A QUESTION GETS ITS ANSWER FIRST (his ruling 16 Nov 2026, "Answer, then offer"): the server sends the coach's
      // short answer only when he asked and it passed its checks; this side refuses one claiming a change all the same.
      // ...AND A REST DAY IT NAMES ABOVE A MOVE IS ONE ON THE WEEK AFTER THE MOVE (6 Dec 2026, T1's live run: "a rest day
      // before Monday's deadlifts" with Sunday and Monday both training). A wrong one drops the answer, never the offer.
      const firstAnswer = answerFirstText(result)
      const moved = proposalKind === 'propose_session_move' ? built.payload as { fromDate?: string; fromDayName?: string; toDayName?: string } : null
      const answer = firstAnswer && moved?.fromDate && moved.fromDayName && moved.toDayName
        && wrongRestDayClaim(firstAnswer, trainingDaysAfterMove(planForDate(moved.fromDate).filter(d => dayHasSession(d)).map(d => d.day), moved.fromDayName, moved.toDayName))
        ? '' : firstAnswer
      const offerWords = describeProposalClientSide(pendingAction)
      return { text: answer ? `${answer}\n\n${offerWords}` : offerWords, pendingAction }
    }
    if (result.receipt) {
      return { text: result.receipt.title, receipt: result.receipt }
    }
    if (result.moveLoggedSets) return moveLoggedSetsFromChat(result.moveLoggedSets.from_phrase, result.moveLoggedSets.to_phrase, userSaid ?? '')
    if (result.logWorkout) {
      const entries: WorkoutEntryInput[] = result.logWorkout.entries.map(e => ({
        rawText: e.raw_text,
        exercisePhrase: e.exercise_phrase,
        setsPhrase: e.sets_phrase,
      }))
      // WHICH DAY (19 Nov 2026): the date the coach passed used to be dropped here, and "I did squats yesterday" was
      // written onto today. Any earlier day from the plan's start is written to that day (fix 20, 28 Nov); a day still
      // to come, one before the plan, or a date that is not a date is refused.
      const day = chatLogDay(result.logWorkout.date, true)
      if (day.kind === 'refused') return { text: day.say }
      const one = await correctOneSet(userSaid ?? '', day)
      if (one) return one
      // A CORRECTION TO AN EARLIER DAY NEVER ADDS SETS: that road writes new ones after the day's own.
      if (day.kind === 'past' && result.logWorkout.corrects_previous === true) return { text: LOG_WORDS.whichSetOn(day.label) }
      const logged = resolveAndMaybeLog(entries, result.logWorkout.corrects_previous === true, userSaid, day.kind === 'past' ? day : null)
      return logged.past ? await logToPastDay(logged.past.groups, logged.past.day) : logged
    }
    if (result.memoryIntent) {
      // "I DON'T LIKE X" IS ASKED ABOUT FIRST (his "Ask, and hold Tuesday", 14 Nov 2026): a food dislike said only with a
      // like-verb is not saved; the app asks "just this meal, or never?", and "Never give me X" saves it.
      const toAsk = foodDislikesToAsk(userSaid ?? '')
      const args = result.memoryIntent.rawArgs
      if (result.memoryIntent.tool === 'record_fact' && args?.kind === 'food_preference' && args?.polarity !== 'like' && toAsk.length > 0) {
        return { text: DISLIKE_ASK.turn(toAsk) }
      }
      const saved = textBesideSave(await resolveAndSaveMemory(result.memoryIntent), result.reply)
      // A MEAL HE LIKES CAN GO IN THE PLAN (16 Nov 2026): a like that is a whole meal for a named meal is followed by the
      // app's offer, with buttons. Each button is his instruction to the add-a-meal route, so nothing is written here.
      const likedMeal = result.memoryIntent.tool === 'record_fact' && args?.kind === 'food_preference' && args?.polarity === 'like' ? wholeMealLike(userSaid ?? '') : null
      if (likedMeal && saved.receipt) return { ...saved, text: [saved.text?.trim(), MEAL_LIKE_OFFER.turn(likedMeal.meal, likedMeal.slot)].filter(Boolean).join('\n\n') }
      return saved
    }
    if (result.groceryIntent) {
      return resolveAndSaveGrocery(result.groceryIntent)
    }
    if (result.waterIntent) {
      return resolveAndSaveWater(result.waterIntent)
    }
    if (result.feelIntent) {
      return resolveAndSaveFeel(result.feelIntent, result.reply ?? '')
    }
    if (result.offer) {
      // D3: a non-imperative statement downgraded to a suggestion chip —
      // no pendingAction, no Confirm button, nothing written. The offer's
      // text IS safe client-owned copy (built server-side from the
      // classifier's decision, not model free-text describing a change).
      return { text: result.offer.text }
    }

    // No proposal, no receipt, no offer: the existing immediate-action path
    // (log_weight, log_workout_session, etc. — writes the server already
    // made) is unchanged.
    //
    // D1'S MISSING HALF, closed 15 Sep 2026. The comment that stood here said
    // rendering the model's own reply was "still safe because this turn made
    // no plan-mutation claim". All the code can actually see is that no tool
    // call arrived, and it inferred no claim from that. Those are different
    // propositions: "I've swapped out today's lifting session for Muay Thai on
    // your schedule" arrived on exactly such a turn, with no tool, no row and
    // nothing to tap, and went straight to her screen.
    //
    // `action` is the discriminator, not the absence of one. log_weight,
    // ban_exercise and the two logging actions DO reach here with a write
    // already made, and their past tense is earned; a turn with no action
    // wrote nothing and may not say it did.
    //
    // THE SERVER REFUSES THIS FIRST. Two copies is deliberate: the frontend
    // merges on a push and the edge function is deployed by hand afterwards,
    // so for that window this one is the only guard running.
    if (!result.action) {
      // "Done" is true under a second yes to an offer this app has just applied.
      const last = [...messages].reverse().find(m => m.role === 'assistant')
      const trulyDone = !!last && turnOutcomeOf(last) === 'applied' && classifyConfirmationReply(userSaid ?? '') === 'confirm'
      const claim = trulyDone ? null : detectPlanClaim(result.reply ?? '')
      if (claim) {
        console.error('chat: model claimed a change on a turn that called no tool —', claim)
        // ON A SYMPTOM TURN THE SAFETY ADVICE IS THE ANSWER (T1's live run, 6 Dec 2026: "We're putting today's workout on
        // pause" to a pregnant woman who felt dizzy): only the claim goes; the floor would have thrown the advice away.
        const kept = SYMPTOM_WORDS.test(userSaid ?? '') ? withoutPlanClaims(result.reply ?? '') : ''
        return { text: kept || planClaimFloorText() }
      }
    }
    // NOR MAY IT DESCRIBE A DAY THAT IS NOT HERS (1 Nov 2026, today-claim.ts): "since it's late in the
    // evening and you've just wrapped up your workout" at 11:22 on a rest day with nothing logged. The
    // server refuses it first and retries with the facts; this copy is the last thing before the screen,
    // and the only one running until chat-gemini is deployed. It cannot retry, so it floors.
    {
      const checkNow = getAppNow(profile.id)
      const facts: TodayFacts = {
        partOfDay: partOfDay(checkNow.getHours()),
        trainedToday: trainingWeek.loading ? null : trainedTodayFacts(getSessionDateContext(profile.id).date).trainedToday,
        dayName: checkNow.toLocaleDateString('en-US', { weekday: 'long' }),
        userMessage: userSaid,
      }
      const dayClaim = detectTodayClaim(result.reply ?? '', facts)
      if (dayClaim) {
        console.error('chat: model described the day wrongly —', dayClaim)
        return { text: todayClaimFloor(facts) }
      }
    }

    let responseText = result.reply
    let action = result.action
    if (action) {
      try {
        const success = await applyPlanAction(action)
        if (success) {
          if (navigator.vibrate) navigator.vibrate([10, 50, 10])
          if (typeof success === 'string') responseText += `\n\n_${success}_`
        } else {
          responseText += '\n\n_Action failed — the change was not applied._'
          action = undefined
        }
      } catch (err) {
        console.error('Plan action failed:', err)
        responseText += '\n\n_Action failed — the change was not applied._'
        action = undefined
      }
    }

    return { text: responseText, action }
  }

  // Fix #2: Retry affordance for pending/failed messages
  const retryMessage = async (failedIndex: number) => {
    const failedMsg = messages[failedIndex]
    if (!failedMsg || failedMsg.role !== 'assistant' || isLoading) return

    const userMsg = messages.slice(0, failedIndex).reverse().find(m => m.role === 'user')
    if (!userMsg) return

    setIsLoading(true)
    setMessages(prev => prev.map((m, i) =>
      i === failedIndex ? { ...m, status: 'pending' as const, content: '' } : m
    ))

    if (failedMsg.id && profile.id) {
      supabase.from('chat_messages').update({ status: 'pending', content: '' }).eq('id', failedMsg.id).then(({ error }) => {
        if (error) console.error('retryMessage: could not reset the failed row to pending -- it will still read as failed on reload even if the retry below succeeds', error)
      })
    }

    try {
      const result = await callGemini(userMsg.content, failedMsg.id, undefined, userMsg.replyTo ?? null)
      const processed = await processResponse(result, userMsg.content)
      const quickReplies = extractQuickReplies(processed.text)
      // THE SAME FLOOR AS THE SEND PATH. Without it a retried blank came back
      // blank AND cleared lastFailedInput below, so the button that produced
      // it disappeared — a failure that looked like a success.
      const retryFloor = floorReply(stripTags(processed.text), !!(
        processed.action || processed.pendingAction || processed.receipt
        || processed.clarification || quickReplies.length > 0
      ))
      const cleanedText = retryFloor.text

      setMessages(prev => prev.map((m, i) =>
        i === failedIndex ? {
          ...m,
          content: cleanedText,
          status: retryFloor.blank ? 'failed' as const : 'complete' as const,
          action: processed.action,
          pendingAction: processed.pendingAction,
          receipt: processed.receipt,
          clarification: processed.clarification,
          outcome: processed.outcome,
          quickReplies,
        } : m
      ))
      setQuickRepliesDismissed(false)
      // Keep Retry armed when the retry itself came back empty.
      if (!retryFloor.blank) setLastFailedInput(null)
      const retryLesson = retryFloor.blank ? null : lessonTaughtIn(processed.text, offeredLessonRef.current)
      finalizePlaceholder(failedMsg.id, cleanedText, retryFloor.blank ? 'failed' : 'complete', processed.action, retryLesson)
      noteLessonTaught(retryLesson)
    } catch {
      setMessages(prev => prev.map((m, i) =>
        i === failedIndex ? {
          ...m,
          content: '_Retry failed. Tap to try again._',
          status: 'failed' as const,
        } : m
      ))
      finalizePlaceholder(failedMsg.id, 'Response failed', 'failed')
    } finally {
      setIsLoading(false)
    }
  }

  // Fix #1: Full message lifecycle with placeholder
  const sendMessage = async () => {
    if ((!input.trim() && !photo) || isLoading) return
    if (navigator.vibrate) navigator.vibrate(10)

    // A phone's curly apostrophe is made plain before the app's readers see it (plainTyped, QA 14 Nov 2026).
    // A PHOTO goes with this one message and is then dropped; the chat keeps only a line saying one was sent.
    sendingPhotoRef.current = photo
    setPhoto(null)
    const userText = photo ? photoMessageText(plainTyped(input.trim())) : plainTyped(input.trim())
    // The + sheet's "Ask the coach to estimate it": armed only by its own ask, as it stands (food-log-handoff.ts, 3B).
    armFoodLogHandoff(userText)
    const now = new Date().toISOString()
    // A REPLY TO ONE MESSAGE (22 Nov 2026, chat-reply.ts): the quote goes with this message and the strip closes.
    const reply = replyingTo
    setReplyingTo(null)
    const userId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined
    const sent = { id: userId, replyTo: reply }
    const userMessage: ChatMessage = { ...(userId ? { id: userId } : {}), role: 'user', content: userText, status: 'complete', created_at: now, ...(reply ? { replyTo: reply } : {}) }
    setMessages(prev => [...prev, userMessage])
    // HE CARRIES A PEN AND DESCRIBES A REACTION (his answer 2, 15 Nov 2026, "Use your pen, call 999"): the app's own
    // first-aid line goes under his message at once, before the coach has answered. Nothing on the plan changes.
    if (carriesPen(allergiesOf(profile)) && describesReaction(userText)) {
      setMessages(prev => [...prev, { role: 'assistant' as const, content: REACTION_FIRST_LINE, status: 'complete' as const }])
    }
    // WHAT SHE SENDS IS ON SCREEN (1 Nov 2026, whole-app test): scrolled up, or after a long reply, the chat only
    // followed new messages while she was already near the bottom, so her own message landed out of sight. Sending
    // is her saying "I'm here now": follow from this message on.
    // SOMEBODY IN CRISIS (his "Yes add it", 1 Jan 2027; crisis.ts): the app answers at once, signal or not, before an open card, a
    // timer ask or the coach can read it. Nothing on the plan changes, and nothing unprompted for 48 hours, here or on the phone.
    if (saysCrisis(userText)) {
      setInput('')
      persistUserMessage(userText, sent)
      const lineId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined
      setMessages(prev => [...prev, { id: lineId, role: 'assistant' as const, content: CRISIS_LINE, status: 'complete' as const, created_at: new Date().toISOString() }])
      setQuickRepliesDismissed(true)
      isNearBottomRef.current = true
      scrollToBottom()
      if (profile.id) {
        const pid = profile.id
        void supabase.from('chat_messages').insert({ ...(lineId ? { id: lineId } : {}), profile_id: pid, role: 'assistant', content: CRISIS_LINE, status: 'complete' })
          .then(({ error }) => { if (error) console.error('crisis line: not saved', error) })
        // Quiet, with no "did you get it looked at?" afterwards: that question is for a symptom.
        const state = { ...redFlagStateAt(getAppNow(pid).getTime()), checkedIn: true }
        writeRedFlag(pid, state)
        void import('@/lib/coach-app').then(m => m.mergeSwitches(pid, { quiet_until: new Date(state.until).toISOString() }))
      }
      return
    }
    isNearBottomRef.current = true
    setShowScrollPill(false)
    // INSTANT, NOT SMOOTH (17 Nov 2026): replies now land all at once, and a smooth scroll still running when one
    // landed carried the window past the start of a long answer (anchorLongReply).
    scrollToBottom()
    setInput('')

    // Fix — confirmation-card stuck loop: a clear free-text yes/no to a
    // still-open proposal resolves it directly through the SAME path
    // ProposalCard's own Confirm/Not now buttons use, never sent to the
    // model — the model has no tool that means "the user just confirmed,"
    // so a bare "Yes" would otherwise get re-classified as a failed
    // imperative and re-propose the identical question forever (only "No"
    // could escape by accident, since declining needs no tool call at all).
    // AS A REPLY, ONLY THE OFFER IT REPLIES TO (22 Nov 2026): a "yes" to an older message is the coach's to read,
    // never a tap on whichever offer is newest.
    const answeredIdx = offerAnsweredBy(messages, reply)
    // Only a bare or purely restating yes applies here (classifyConfirmationReply); anything more goes to the coach's server,
    // where health-check.ts reads what else he said before any card comes back.
    const openPendingIdx = answeredIdx
    if (openPendingIdx !== -1) {
      // A yes that restates the card ("Yes, add it to Wednesday") is read against that card's own words.
      const open = messages[openPendingIdx]
      const verdict = classifyConfirmationReply(userText, open.pendingAction ? `${open.content}\n${describeProposalClientSide(open.pendingAction)}\n${(open.pendingAction.diff?.rows ?? []).map(r => `${r.field} ${r.after}`).join('\n')}` : open.content)
      if (verdict !== 'ambiguous') {
        persistUserMessage(userText, sent)
        setIsLoading(true)
        try {
          if (verdict === 'confirm') await handleConfirmProposal(openPendingIdx)
          else await handleRejectProposal(openPendingIdx)
        } finally {
          setIsLoading(false)
        }
        return
      }
    }

    // "OPEN THE PLATE CALCULATOR" (his request 16 Nov 2026, "I want to be able to do everything from chat"): a plain
    // ask to open a screen is the app's to answer, at once, with no coach call. The coach had answered with directions
    // to the Tools tab, the one thing the app promises never to do. The screen opens; the chat keeps a line and a
    // button to open it again.
    // "JUST REMEMBER IT" (16 Nov 2026): the answer to the app's own offer after a meal he likes. The like is already saved;
    // the app says so, and nothing else happens. No coach call.
    if (userText.trim() === MEAL_LIKE_OFFER.justRemember) {
      persistUserMessage(userText, sent)
      const lineId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined
      setMessages(prev => [...prev, { id: lineId, role: 'assistant' as const, content: MEAL_LIKE_OFFER.remembered, status: 'complete' as const, created_at: new Date().toISOString() }])
      if (profile.id) void supabase.from('chat_messages').insert({ ...(lineId ? { id: lineId } : {}), profile_id: profile.id, role: 'assistant', content: MEAL_LIKE_OFFER.remembered, status: 'complete' })
        .then(({ error }) => { if (error) console.error('meal like: the line was not saved', error) })
      return
    }

    // "START A 40S TIMER" IS THE APP'S (his live report, 4 Dec 2026): it starts the countdown at that length on Tools and
    // keeps a line with a button to open it again, before the coach is asked (timer-request.ts).
    // THE THREE ASKS THE APP ANSWERS ITSELF are read by ONE function (app-answered.ts), the one the coach exam reads.
    const appAsk = appAnsweredAsk(userText, { isReply: !!reply })
    const timerAsk = appAsk?.kind === 'timer' ? appAsk.timer : null
    if (timerAsk) {
      persistUserMessage(userText, sent)
      const line = startRequestedTimer(timerAsk)
      const lineId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined
      setMessages(prev => [...prev, { id: lineId, role: 'assistant' as const, content: line, status: 'complete' as const, created_at: new Date().toISOString() }])
      if (profile.id) {
        void supabase.from('chat_messages').insert({ ...(lineId ? { id: lineId } : {}), profile_id: profile.id, role: 'assistant', content: line, status: 'complete' })
          .then(({ error }) => { if (error) console.error('timer request: the line was not saved', error) })
      }
      return
    }

    // START OR FINISH TODAY'S SESSION (tidy-up item 13, his ruling 4 Dec 2026): answered by the app, with a button.
    // A REPLY TO ONE MESSAGE IS THE COACH'S (the lead's second review, nit 14): "finish my session" quoting a message
    // is about that message, so the app does not answer it itself.
    const sessionAsk = appAsk?.kind === 'session' ? appAsk.session : null
    if (sessionAsk) {
      persistUserMessage(userText, sent)
      const working = (todayPlan?.exercises ?? []).filter(ex => !isMovementPrepRow(ex)).map(ex => ({ id: ex.id, name: ex.name, sets: ex.sets }))
      const progress = plannedSetProgress(activeSession.logs, working)
      // HOME'S OWN READING OF TODAY (the lead's review, 5 Dec 2026): the same cell, the same block, a planned walk or cardio
      // counted as a session (dayHasSession), a moved session named.
      const todayCell = trainingWeek.days.find(d => d.date === activeSession.date)
      const sessionDay = !todayMovedTo && dayHasSession(todayResolved.day) ? todayResolved.day : undefined
      const line = sessionLineFor(sessionAsk, {
        status: activeSession.status,
        focus: sessionDay?.focus ?? null,
        activityOnly: !!sessionDay && !todayPlan,
        done: progress.done, planned: progress.planned,
        blockedBy: todayStartBlockedBy(todayCell),
        swappedFor: todayCell?.swappedForActivity || todayCell?.swappedLine || null,
        dueDatePauseLine: pausedForDueDateOf(profile.id) ? PAUSE_WORDS.dueDateLine : null,
        movedTo: todayMovedTo?.dayName ?? null,
        unknown: !trainingWeek.readOk,
      })
      const lineId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined
      // Stamped on the APP's clock, so the line's date is the day it answered (its button works on that day only).
      const lineAt = getAppNow(profile.id).toISOString()
      setMessages(prev => [...prev, { id: lineId, role: 'assistant' as const, content: line, status: 'complete' as const, created_at: lineAt }])
      if (profile.id) {
        void supabase.from('chat_messages').insert({ ...(lineId ? { id: lineId } : {}), profile_id: profile.id, role: 'assistant', content: line, status: 'complete', created_at: lineAt })
          .then(({ error }) => { if (error) console.error('session request: the line was not saved', error) })
      }
      return
    }

    // "SHOW ME THE FULL WEEK" UNDER THE APP'S CONDITIONING ANSWER is answered by the app from the same facts, never the coach.
    const lastShown = [...messages].reverse().find(m => m.role === 'assistant')
    if (userText === CONDITIONING_BUTTONS.week && lastShown && [...(lastShown.quickReplies ?? []), ...extractQuickReplies(lastShown.content)].includes(userText)) {
      persistUserMessage(userText, sent)
      const line = conditioningFullWeek(profile, weekShapeFrom(shownPlan.find(w => w.week_number === activeSession.liveWeek)))
      const lineId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined
      setMessages(prev => [...prev, { id: lineId, role: 'assistant' as const, content: stripTags(line), quickReplies: extractQuickReplies(line), status: 'complete' as const, created_at: new Date().toISOString() }])
      // Its own buttons show: a tap on the last turn's button had put the chips away.
      setQuickRepliesDismissed(false)
      if (profile.id) {
        void supabase.from('chat_messages').insert({ ...(lineId ? { id: lineId } : {}), profile_id: profile.id, role: 'assistant', content: line, status: 'complete' })
          .then(({ error }) => { if (error) console.error('conditioning week: the line was not saved', error) })
      }
      return
    }

    const openAsk = appAsk?.kind === 'open' ? appAsk.open : null
    if (openAsk) {
      persistUserMessage(userText, sent)
      const line = openedLine(openAsk.target, openAsk.kg)
      // THE LINE CARRIES ITS SAVED ROW'S ID FROM THE START (his live test, 16 Nov: every line showed twice). A line with
      // no id was unknown to the history re-read, which added the saved copy beside it.
      const lineId = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined
      setMessages(prev => [...prev, { id: lineId, role: 'assistant' as const, content: line, status: 'complete' as const, created_at: new Date().toISOString() }])
      if (profile.id) {
        void supabase.from('chat_messages').insert({ ...(lineId ? { id: lineId } : {}), profile_id: profile.id, role: 'assistant', content: line, status: 'complete' })
          .then(({ error }) => { if (error) console.error('open request: the line was not saved', error) })
      }
      requestOpen(openAsk.target, openAsk.kg)
      return
    }

    setIsLoading(true)

    // Save user message immediately (fire-and-forget, 0ms latency)
    persistUserMessage(userText, sent)

    // The turn's facts start reading NOW, alongside the placeholder save, not after it.
    const turnFacts = readTurnFacts()
    turnFacts.catch(() => {})
    // Insert DB placeholder for assistant response
    const placeholderId = await insertPlaceholder()

    // Add pending placeholder to UI
    const placeholderMsg: ChatMessage = {
      id: placeholderId,
      role: 'assistant',
      content: '',
      status: 'pending',
    }
    setMessages(prev => [...prev, placeholderMsg])

    let responseText: string | undefined
    let action: PlanAction | undefined
    let pendingAction: ChatPendingActionView | undefined
    let turnOutcome: TurnOutcome | undefined
    let receipt: ChatReceiptView | undefined
    let clarification: ChatClarificationView | undefined
    let failed = false

    let coachSavedAFoodDislike = false
    // A TAPPED CARDIO-DAYS BUTTON IS HIS NUMBER, SO THE APP BUILDS THE CARD ITSELF (5 Dec 2026, cardio-days-advice.ts):
    // only a button the app's own offer just showed, read as the count it names; nothing changes before Apply.
    const lastCoach = [...messages].reverse().find(m => m.role === 'assistant')
    const cardioChip = lastCoach && [...(lastCoach.quickReplies ?? []), ...extractQuickReplies(lastCoach.content)].includes(userText)
      ? readCardioDaysChip(userText) : null
    // THE CONDITIONING WEEK'S BUTTONS ARE THE APP'S (5 Dec 2026, conditioning-week.ts): "Add these to my plan" builds
    // the card from the same function the answer came from; only a button the last coach turn showed.
    // A TYPED YES TO THAT OFFER IS THE SAME TAP (6 Dec 2026): "yes" or "yes, add them" under the app's conditioning answer
    // builds its card; it had gone to the coach, which carded one session for one day.
    const lastChips = lastCoach ? [...(lastCoach.quickReplies ?? []), ...extractQuickReplies(lastCoach.content)] : []
    const conditioningAdd = !!lastCoach && lastChips.some(isConditioningAdd)
      && ((isConditioningAdd(userText) && lastChips.includes(userText)) || (!reply && classifyConfirmationReply(userText, lastCoach.content) === 'confirm'))
    try {
      const result: ChatApiResponse = cardioChip !== null
        ? { reply: '', proposal: { kind: 'propose_cardio_days', rawArgs: { days: cardioChip } } } as ChatApiResponse
        : conditioningAdd ? { reply: '', proposal: { kind: CONDITIONING_WEEK_KIND, rawArgs: {} } } as ChatApiResponse
        : await callGemini(userText, placeholderId, turnFacts, reply)
      // Either road the coach took with a food dislike (an outright save, or a record_fact proposal the turn above turns
      // into the question) means the turn has dealt with it: the backstop below must not ask a second time.
      const dislikeFact = (kind: unknown, a: Record<string, unknown> | undefined) => kind === 'record_fact' && a?.kind === 'food_preference' && a?.polarity !== 'like'
      coachSavedAFoodDislike = dislikeFact(result.memoryIntent?.tool, result.memoryIntent?.rawArgs)
        || dislikeFact(result.proposal?.kind, result.proposal?.rawArgs as Record<string, unknown> | undefined)
      handBackRef.current = null
      let processed = await processResponse(result, userText)
      // ONE MORE GO, FOR THE COACH (hand-back.ts on the server): its tool could not run here, so it is told why and
      // answers or calls the right one. If that fails, the app's own sentence stands.
      const back = handBackRef.current as { tool: string; args: Record<string, unknown>; why: string } | null
      if (back && processed.outcome === 'refused') {
        const second = await callGemini(userText, placeholderId, turnFacts, reply, back).then(r => processResponse(r, userText)).catch(() => null)
        if (second && second.outcome !== 'refused' && (second.text?.trim() || second.pendingAction || second.receipt)) processed = second
      }
      responseText = processed.text
      // A COACH REPLY WEARING THE APP'S "Opened ..." LINE IS MADE TRUE (his live test, 16 Nov): the coach copied the line
      // from the chat above and nothing opened. The screen opens now, at the weight he named.
      const mimic = openTargetInReply(responseText)
      if (mimic && !processed.action && !processed.pendingAction) {
        const kg = mimic.kg ?? (mimic.target === 'plate' ? kgInText(userText) : null)
        responseText = openedLine(mimic.target, kg)
        requestOpen(mimic.target, kg)
      }
      action = processed.action
      pendingAction = processed.pendingAction
      receipt = processed.receipt
      clarification = processed.clarification
      turnOutcome = processed.outcome
      setLastFailedInput(null)
    } catch (err: unknown) {
      // Fix 0.13 (ux-sweep) — every failure path used to funnel through
      // here into one of two states, and only ONE of them was honest: a
      // server-classified error (`retryable`, set explicitly by callGemini
      // on a non-ok response) got the real "something went wrong, tap
      // Retry" treatment, but anything else — critically, a raw network
      // failure (offline, DNS, CORS — `fetch` itself rejecting with no
      // `.retryable` field) — fell into an `else` branch that silently
      // faked success: a local keyword-matched canned reply, persisted
      // with status 'complete', identical in every visible way to a real
      // answer. Offline is the single most common way this branch was hit,
      // and it was the one case where the user's message provably never
      // reached the coach at all. Every failure now gets the same honest
      // "didn't go through, tap Retry" treatment — there is no longer a
      // silent-success path.
      failed = true
      const error = err as { message?: string; retryable?: boolean }
      const isTimeout = err instanceof DOMException && err.name === 'AbortError'
      // error.retryable is only ever set by callGemini's own deliberate
      // throws, whose .message is written for display. Anything else (a
      // raw fetch rejection — offline, DNS, CORS) carries a message meant
      // for a console, not a user, so it's replaced with the same honest
      // copy rather than surfacing "Failed to fetch" verbatim.
      const displayMessage = error.retryable
        ? (error.message && error.message !== 'Something went wrong on my side.' ? error.message : COACH_ERROR_LINE)
        : COACH_OFFLINE_LINE
      // AND ONLY FROM HOME'S OWN TODAY (the lead's re-review): if that cell has not loaded, no plan answer at all.
      if (asksWhatToday(userText) && !trainingWeek.loading && trainingWeek.days.some(d => d.date === activeSession.date)) {
        // THE APP ANSWERS IT (his ruling 1 Dec 2026, "App answers it"): today's session from the plan, and one line that
        // the coach is briefly unavailable. An answer, not a failure: no retry is armed.
        failed = false
        setLastFailedInput(null)
        // HOME'S TODAY (the lead's review, MUST 6): the same cell the Home card reads, so a pause, a due-date pause, a
        // chosen rest day, a swap or a move answers as Home does.
        const homeToday = trainingWeek.days.find(d => d.date === activeSession.date)
        responseText = `${todayAnswer(homeToday!.session ?? null, homeToday!.movedTo?.dayName ?? null, { state: homeToday!.state, swappedFor: homeToday!.swappedForActivity ?? homeToday!.swappedLine ?? null, pausedForDueDate: pausedForDueDateOf(profile.id) })}\n\n_${COACH_DOWN_LINE}_`
      } else {
        const errorLine = isTimeout
          ? `_That took too long to answer. ${COACH_ERROR_LINE.replace(/^Your coach can't answer right now\. /, '')}_`
          : `_${displayMessage}_`
        // A RED FLAG IS NEVER ONLY AN ERROR (the testers' report, 4 Dec 2026, S1): the app says the safety part itself,
        // above the error line. The retry stays armed so the coach's own triage still gets the message.
        const safety = safetyAnswerWhenDown(userText, { pregnant: isPregnant(profile) })
        responseText = safety ? `${safety}\n\n${errorLine}` : errorLine
        setLastFailedInput(userText)
      }
    }

    const quickReplies = extractQuickReplies(responseText!)
    const strippedText = stripTags(responseText!)
    const lessonTaught = failed ? null : lessonTaughtIn(responseText!, offeredLessonRef.current)

    // NEVER A BARE AVATAR. Reported live 15 Sep 2026 with a screenshot: three
    // messages in a row — including "Hello" — came back as a coach bubble with
    // no text in it at all. Nothing to read, nothing to tap, nothing to retry.
    //
    // WHY THE EXISTING FLOOR DID NOT CATCH IT. There is one, and it is in the
    // right place for the case it was written for: the edge function's plain
    // turn runs `resolvePlainReply` with a fallback sentence, so a model that
    // skips a turn still says something. But the CLIENT had no floor at all,
    // and several server paths return `reply: ""` on purpose — log_workout and
    // the memory intents hand back an empty string because the client is meant
    // to author the copy itself. So any turn that returns "" and then fails to
    // produce its own copy renders as silence, and no check anywhere noticed.
    //
    // EMPTY IS ONLY A DEFECT WHEN THERE IS NOTHING ELSE. A card, a receipt, a
    // clarification or a row of chips IS the response for some turns, and
    // forcing a sentence above one would be noise. So this fires only when the
    // bubble would otherwise be completely blank.
    //
    // IT SAYS WHAT HAPPENED RATHER THAN INVENTING AN ANSWER. Guessing at a
    // coaching reply here would be the silent-success path the error branch
    // above was written to remove — worse than silence, because it looks real.
    const hasSomethingElse = !!(action || pendingAction || receipt || clarification || quickReplies.length > 0)
    const floored = floorReply(strippedText, hasSomethingElse)
    const cleanedText = floored.text
    const blank = floored.blank
    if (blank) {
      console.error('chat: empty reply with nothing to render — the coach said nothing at all')
      // ARM RETRY, or the sentence above tells her to tap a button that is not
      // there. `lastFailedInput` is what the Retry affordance reads, and until
      // now only the catch block set it — a turn that came back 200-and-empty
      // was never treated as a failure at all.
      setLastFailedInput(userText)
    }

    const finalStatus = failed || blank ? 'failed' as const : 'complete' as const
    const assistantMessage: ChatMessage = {
      id: placeholderId,
      role: 'assistant',
      content: cleanedText,
      status: finalStatus,
      action,
      pendingAction,
      receipt,
      clarification,
      outcome: turnOutcome,
      quickReplies,
    }

    // Replace placeholder with final message
    setMessages(prev => {
      const idx = prev.findIndex(m => m.id === placeholderId && m.role === 'assistant' && m.status === 'pending')
      if (idx >= 0) {
        const updated = [...prev]
        updated[idx] = assistantMessage
        return updated
      }
      return [...prev.filter(m => !(m.role === 'assistant' && m.status === 'pending' && !m.content)), assistantMessage]
    })
    // A just-arrived reply gets the typewriter reveal; restored history
    // never does (see TypewriterMarkdown.tsx and the
    // render check below).
    if (placeholderId && cleanedText) setAnimatingMessageId(placeholderId)
    // ...and once it is drawn, a long one is read from its start (a smooth scroll begun on send would carry on past it).
    requestAnimationFrame(() => requestAnimationFrame(() => { anchorLongReply() }))
    setIsLoading(false)
    setQuickRepliesDismissed(false)

    finalizePlaceholder(placeholderId, cleanedText, finalStatus, action, finalStatus === 'complete' ? lessonTaught : null)
    if (finalStatus === 'complete') noteLessonTaught(lessonTaught)

    // A RED FLAG PARKS THE SESSION AND THE COACH GOES QUIET (his ruling 14 Nov 2026, "Park it, go quiet"): a symptom in
    // his words, answered by a referral. The open workout ends where it stands (every set kept, the rest banner with
    // it), nothing unprompted for 48 hours on this phone or from the server, the pause is offered, and a later open
    // asks how he is, once.
    if (!failed && finalStatus === 'complete' && isRedFlagTurn(userText, cleanedText) && profile.id) {
      const state = redFlagStateAt(getAppNow(profile.id).getTime())
      writeRedFlag(profile.id, state)
      // Read fresh and merged, so no other setting is written over.
      const pid = profile.id
      void import('@/lib/coach-app').then(m => m.mergeSwitches(pid, { quiet_until: new Date(state.until).toISOString() }))
      const wasRunning = activeSession.status === 'running'
      if (wasRunning) await activeSession.finishSession().catch(() => null)
      else if (activeSession.restEndsAt) activeSession.dismissRest()
      const turn = RED_FLAG_WORDS.turn(wasRunning, !!profile.plan_paused_since)
      setMessages(prev => [...prev, { role: 'assistant' as const, content: stripTags(turn), quickReplies: extractQuickReplies(turn), status: 'complete' as const }])
    }

    // The food backstop, after the coach's own turn has landed: its tick sits
    // under the reply, one per food, each with Undo like any saved fact.
    if (!failed && !coachSavedAFoodDislike) {
      const ticks = await saveFoodsSaidInPassing(userText)
      if (ticks.length > 0) {
        setMessages(prev => [...prev, ...ticks.map(r => ({ role: 'assistant' as const, content: r.title, status: 'complete' as const, receipt: r }))])
      }
      // The coach recorded nothing and he said "I don't like X": the app asks, once, under the coach's reply.
      const toAsk = foodDislikesToAsk(userText)
      if (toAsk.length > 0) {
        const turn = DISLIKE_ASK.turn(toAsk)
        setMessages(prev => [...prev, { role: 'assistant' as const, content: stripTags(turn), quickReplies: extractQuickReplies(turn), status: 'complete' as const }])
      }
    }

    // THE APP OFFERS WHAT THE COACH ONLY TALKED ABOUT (browser test, 15 Nov 2026). "I'm 20 weeks pregnant" became three
    // memory notes while the Pregnant tick, the calories and the food rule stayed off; "pause my plan for a week, I'm on
    // holiday" got "have a fantastic holiday" and nothing paused. When the turn carried no card, the app raises the one
    // the words asked for. Nothing changes until it is tapped.
    let sportCard = false
    const pauseOffer = !failed && !pendingAction && asksToPause(userText) ? buildPlanPauseProposal({ action: 'pause', origin_verbatim_quote: userText }) : null
    if (!failed && !pendingAction) {
      if (saidPregnant(userText) && !isPregnant(profile)) await offerFromApp('propose_pregnancy_tick', buildPregnancyTickProposal(userText))
      // HER DUE DATE, said in the chat (his ruling 11 Dec 2026): the app offers to save it; saved, the plan follows her
      // weeks at once, the same rebuild as Profile's date.
      else if (isPregnant(profile) && saidDueDate(userText)) await offerFromApp('propose_due_date', buildDueDateProposal(userText, saidDueDate(userText)!))
      // "I'M ALLERGIC TO TREE NUTS" offers the allergy card (his ruling 15 Nov 2026); never saved silently.
      else if (allergensSaid(userText).some(x => !allergiesOf(profile).some(r => r.allergen === x))) {
        await offerFromApp('propose_allergy_record', buildAllergyRecordProposal(userText, allergensSaid(userText).filter(x => !allergiesOf(profile).some(r => r.allergen === x))))
      }
      // WHAT HE ASKED FOR COMES FIRST (the lead's review, 5 Dec 2026): "I have high blood pressure, pause my plan" had
      // got only the condition card and no pause. An explicit pause is the request, so that turn offers the pause only;
      // the condition is not offered then, and is offered the next time he says he has it.
      else if (asksToPause(userText) && !profile.plan_paused_since && pauseOffer?.ok) await offerFromApp('propose_plan_pause', pauseOffer)
      // "MY GP SAYS I'M FINE" (gp-hold.ts): said in the chat it clears nothing; the app offers the same tap.
      else if (waitsForGp(profile) && saysGpCleared(userText)) await offerFromApp('propose_gp_clear', {
        scopeKey: `${profile.id}:propose_gp_clear`, preconditions: {}, payload: {},
        diff: { lead: GP_WORDS.clearAsk, rows: [], unchanged: [], rationale: userText, reversible: false },
      })
      // A CONDITION A DOCTOR SAID TO WATCH (his ruling 4 Dec 2026, "Offer it"): offered, never saved silently.
      else if (conditionsSaid(userText).some(c => !healthConditionsOf(profile).includes(c))) {
        await offerFromApp('propose_health_condition', buildHealthConditionProposal(userText, conditionsSaid(userText).filter(c => !healthConditionsOf(profile).includes(c))))
      }
      // "I DO MUAY THAI TUESDAYS AND THURSDAYS" offers other training, read off the same seeded rebuild trial as the
      // coach's own card (device test W5); never only a memory note.
      else {
        const sport = sportToOffer(userText, profile.concurrent_activities)
        const ca = sport ? buildConcurrentActivityProposal({ name: sport.name, days: sport.days, intensity: sport.intensity, movement_demands: sport.movement_demands, ...(sport.timeOfDay ? { time_of_day: sport.timeOfDay } : {}) }) : null
        if (ca) {
          const finished = await finishRebuildCard('propose_concurrent_activity', { scopeKey: ca.scopeKey, preconditions: ca.preconditions, payload: ca.payload as unknown as Record<string, unknown>, preImage: ca.preImage, diff: ca.diff }, {})
          if (!('refusal' in finished)) sportCard = await offerFromApp('propose_concurrent_activity', finished.built)
        }
      }
    }
    // THE HELD SPORT NOTE (S4): no other-training card was made this turn, so what he said is kept as a note after all.
    const held = heldSportNote.current
    heldSportNote.current = null
    // ANY other-training card this turn counts as made, the coach's own as well as the app's (the lead's re-review), and
    // a note already kept is never kept twice.
    if (pendingAction?.kind === 'propose_concurrent_activity') sportCard = true
    if (held && !sportCard && profile.id && !alreadyNoted({ displayText: held.displayText, rawPhrase: held.rawPhrase }, [...memoryContextFacts, ...notesThisSession.current])) {
      const receipt = await saveContextNote(held.rawPhrase, held.displayText).catch(() => null)
      if (receipt) setMessages(prev => [...prev, { role: 'assistant' as const, content: '', status: 'complete' as const, receipt }])
    }
  }

  /** A card the APP raises (never the coach): stored like any offer, so Apply runs the same confirm. */
  const offerFromApp = async (kind: string, built: { scopeKey: string; preconditions: Record<string, unknown>; payload: Record<string, unknown>; preImage?: MesocycleWeek[]; diff: import('@/lib/pending-actions-store').ProposalDiff }) => {
    if (!profile.id) return false
    // WAITING FOR A GP (gp-hold.ts): the app's own offers of training are held too.
    if (gpPlanSay(profile) && (gpGated(kind) || kind === CONDITIONING_WEEK_KIND)) return false
    try {
      const row = await createPendingAction({ profileId: profile.id, actionClass: 'plan_mutation', kind, scopeKey: built.scopeKey, preconditions: built.preconditions, payload: built.payload, preImage: built.preImage, diff: built.diff })
      const pa: ChatPendingActionView = { id: row.id, kind: row.kind, status: row.status, diff: row.diff, expiresAt: row.expires_at }
      setMessages(prev => [...prev, { role: 'assistant' as const, content: describeProposalClientSide(pa), status: 'complete' as const, pendingAction: pa }])
      return true
    } catch { /* an offer that could not be stored is simply not shown */ return false }
  }

  /** "Record your tree-nut allergy?": the allergy card's offer from the chat (docs/plans/allergy-card.md). */
  const buildAllergyRecordProposal = (said: string, allergens: Allergen[]) => {
    const records = allergens.map(x => recordFor(x, said))
    const names = records.map(allergyName).join(' and ')
    return {
      scopeKey: `${profile.id}:propose_allergy_record`,
      preconditions: { recorded: allergiesOf(profile).map(r => r.allergen).join(',') },
      payload: { records } as Record<string, unknown>,
      diff: {
        lead: ask(ALLERGY_OFFER_WORDS.offer(names)),
        rows: [{ field: 'Allergies', before: allergiesOf(profile).map(allergyLine).join('; ') || 'None recorded', after: [...allergiesOf(profile), ...records].map(allergyLine).join('; ') }],
        unchanged: [ALLERGY_OFFER_WORDS.unchanged],
        rationale: said,
        reversible: false,
      },
    }
  }

  /** "Add high blood pressure?": a condition on Profile's list, said in the chat (his ruling 4 Dec 2026, "Offer it"). */
  const buildHealthConditionProposal = (said: string, codes: string[]) => {
    const names = codes.map(conditionOfferName)
    const after = healthConditionsInWords([...healthConditionsOf(profile), ...codes])
    return {
      scopeKey: `${profile.id}:propose_health_condition`,
      preconditions: {},
      payload: { codes } as Record<string, unknown>,
      diff: {
        lead: ask(HEALTH_CONDITION_OFFER_WORDS.offer(names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0])),
        rows: [{ field: 'What a doctor has said to watch', before: healthConditionsInWords(healthConditionsOf(profile)) || 'Nothing', after }],
        unchanged: [PREGNANCY_TICK_WORDS.unchanged],
        rationale: said,
        reversible: false,
      },
    }
  }

  /** A due date she stated, when it is new (not the one saved). */
  const saidDueDate = (text: string): string | null => {
    const d = dueDateSaid(text, getLocalDateString(getAppNow(profile.id)))
    return d && d !== (profile.due_date ?? null) ? d : null
  }
  /** "Save your due date as ...?": the date she said, saved on her tap, and the plan follows her weeks. */
  const buildDueDateProposal = (said: string, dueDate: string) => ({
    scopeKey: `${profile.id}:propose_due_date`,
    preconditions: { due_date: profile.due_date ?? null },
    payload: { dueDate } as Record<string, unknown>,
    diff: {
      lead: ask(DUE_DATE_REBUILD_WORDS.offer(shortDate(dueDate))),
      rows: [{ field: 'Due date', before: profile.due_date ? shortDate(profile.due_date) : 'Not set', after: shortDate(dueDate) }],
      unchanged: [PREGNANCY_TICK_WORDS.unchanged],
      rationale: said,
      reversible: false,
    },
  })

  /** "Tick Pregnant?": the one switch for exercise, calories and food (his rulings 15 Nov 2026). */
  const buildPregnancyTickProposal = (said: string) => ({
    scopeKey: `${profile.id}:propose_pregnancy_tick`,
    preconditions: { pregnant: false },
    payload: { code: 'pregnancy' } as Record<string, unknown>,
    diff: {
      lead: ask(PREGNANCY_TICK_WORDS.offer),
      rows: [{ field: 'What a doctor has said to watch', before: healthConditionsInWords(healthConditionsOf(profile)) || 'Nothing', after: 'Pregnant' }],
      unchanged: [PREGNANCY_TICK_WORDS.unchanged],
      rationale: said,
      reversible: false,
    },
  })

  // Resets to a single fresh greeting: clears the in-memory list, the
  // localStorage mirror, and the server rows (so a reload doesn't resurrect
  // the old conversation via loadChatHistory).
  const handleClearChat = () => {
    // ARMED-THEN-CONFIRM, NOT window.confirm.
    //
    // This repo documents the reason twice already (SetGrid's set delete,
    // ProfileScreen's memory delete): an installed PWA can suppress
    // window.confirm entirely, and a suppressed confirm here returned false —
    // so on the one surface most likely to be installed, the Clear chat button
    // did nothing at all, forever, with no way to tell. Two taps within three
    // seconds is the pattern the rest of the app already uses for a delete
    // with no undo, and it cannot be suppressed by anything.
    if (!clearArmed) {
      setClearArmed(true)
      if (clearArmTimer.current) clearTimeout(clearArmTimer.current)
      clearArmTimer.current = setTimeout(() => setClearArmed(false), 3000)
      return
    }
    if (clearArmTimer.current) clearTimeout(clearArmTimer.current)
    setClearArmed(false)
    // Re-seeded, so the ref that identifies the untouched opener follows it —
    // and the finalize gate is re-armed, because clearing puts the conversation
    // back in exactly the state that gate exists for.
    const greeting = buildInitialGreeting()
    seededGreetingRef.current = greeting
    openerFinalizedRef.current = false
    openerDeadlineRef.current = null
    setMessages([{ role: 'assistant', content: greeting, status: 'complete', created_at: new Date().toISOString() }])
    setHasMoreMessages(false)
    setQuickRepliesDismissed(false)
    // A cleared chat has nothing to reply to.
    setReplyingTo(null)
    setMessageMenu(null)
    setLastFailedInput(null)
    if (profile.id) {
      clearChatCache(profile.id)
      // UNDO AFTER CLEARING (17 Nov 2026, the chat review; his "Undo line" rulings of 8 Nov in the same shape). The
      // conversation goes from the screen at once and the delete WAITS ten seconds with an Undo; Undo puts every
      // message back as it was. The delete still happens: when the window ends, or at once if the app is hidden or
      // the chat closes first, so a clear is never quietly lost. A failed delete is logged (a reload would show the
      // old conversation again).
      if (clearUndo.current) clearUndo.current.flush()
      const kept = messages
      const keptSummary = chatSummaryRef.current
      const profileId = profile.id
      // The summary goes with the conversation; Undo brings both back.
      chatSummaryRef.current = null
      saveChatSummaryLocally(profileId, null)
      let done = false
      const flush = () => {
        if (done) return
        done = true
        if (clearUndo.current?.flush === flush) clearUndo.current = null
        setClearedAt(null)
        void supabase.from('fitness_profiles').update({ chat_summary: null }).eq('id', profileId).then(() => {})
        supabase.from('chat_messages').delete().eq('profile_id', profileId).then(({ error }) => {
          if (error) console.error('handleClearChat: server-side delete failed -- old messages will reappear on the next reload', error)
        })
      }
      const timer = setTimeout(flush, CLEAR_UNDO_MS)
      clearUndo.current = {
        flush: () => { clearTimeout(timer); flush() },
        undo: () => {
          if (done) return
          done = true
          clearTimeout(timer)
          clearUndo.current = null
          setClearedAt(null)
          setMessages(kept)
          chatSummaryRef.current = keptSummary
          saveChatSummaryLocally(profileId, keptSummary)
        },
      }
      setClearedAt(Date.now())
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
      // On a phone this key is the IME's "Go" action, whose default is to put
      // the keyboard away. See composer-focus.ts — same defect the onboarding
      // composer was measured failing.
      refocusComposer(composerRef.current)
    }
  }

  /** REPLY TO THIS MESSAGE (22 Nov 2026): the strip over the box names it, and the box takes the typing. */
  const startReply = (m: ChatMessage) => {
    setMessageMenu(null)
    setReplyingTo(replyRefFor(m))
    if (navigator.vibrate) navigator.vibrate(10)
    // After the menu has closed and handed focus back, so the keyboard opens on the box.
    setTimeout(() => composerRef.current?.focus(), 0)
  }
  /** A TAPPED QUOTE goes back to the message it quotes, and marks it for a moment. */
  const jumpToMessage = (index: number) => {
    const target = messages[index]
    if (!target) return
    const key = target.id || `msg-${index}`
    const el = scrollRef.current?.querySelector<HTMLElement>(`[data-reply-key="${CSS.escape(key)}"]`)
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    setFlashedKey(key)
    setTimeout(() => setFlashedKey(prev => (prev === key ? null : prev)), 1600)
  }

  /**
   * "OFFER IT AGAIN" UNDER A CARD THAT TIMED OUT (Builder E15, his hotel report): his own request before the card goes
   * again, so the offer is rebuilt against the day as it is now and checked at the tap like any other.
   */
  const offerAgainFor = (i: number): (() => void) | undefined => {
    const asked = [...messages.slice(0, i)].reverse().find(m => m.role === 'user' && typeof m.content === 'string' && m.content.trim())?.content
    return asked ? () => handleQuickReply(asked) : undefined
  }

  const handleQuickReply = (text: string) => {
    if (isLoading) return
    if (navigator.vibrate) navigator.vibrate(10)
    // "GOT IT" AND THE TRAINING-TIME ANSWERS ARE THE APP'S (his 22 Dec 2026 brief): no coach turn, one tap clears it.
    const newest = messages[messages.length - 1]
    // The finished plan's one message: its yes opens the restart card here, and its no is a no.
    if (newest?.reminder?.moment === 'plan_done' && newest.role === 'assistant') {
      setReplyingTo(null)
      void answerInApp(newest, text)
      const next = text !== 'Not yet' ? buildPlanRestartProposal({}) : null
      if (next) void (next.ok ? offerFromApp('propose_plan_restart', next) : setMessages(prev => [...prev, { role: 'assistant' as const, content: next.refusal, status: 'complete' as const }]))
      return
    }
    if (newest?.reminder && newest.role === 'assistant' && (text === 'Got it' || (newest.reminder.moment === 'ask_time' && TRAINING_TIME_CHIPS.some(c => c.chip === text)))) {
      setReplyingTo(null)
      void answerInApp(newest, text)
      return
    }
    setQuickRepliesDismissed(true)
    // "FEELING GOOD" OPENS TODAY'S SESSION (his ruling 4 Dec 2026, "Four, balanced"): under the hello or the session
    // reminder it is the yes, and the yes is the button that does it. His answer is kept in the chat (so the coach
    // knows how he said he felt, feeling-asked.ts) without asking the coach for a reply, and the moment is marked
    // tapped, as the shortcut it replaces did.
    const last = messages[messages.length - 1]
    if (opensTodaysSession(text, last)) {
      setReplyingTo(null)
      const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : undefined
      setMessages(prev => [...prev, { ...(id ? { id } : {}), role: 'user', content: READY_YES, status: 'complete', created_at: getAppNow(profile.id).toISOString() }])
      if (profile.id) {
        void markMomentAnswered(profile.id, 'tapped', last.id ?? null, getAppNow(profile.id).getTime())
        supabase.from('chat_messages').insert({ ...(id ? { id } : {}), profile_id: profile.id, role: 'user', content: READY_YES, status: 'complete' })
          .then(({ error }) => { if (error) console.error('ready tap: insert failed -- this answer will not survive a reload', error) })
      }
      openStripLink('exercise')
      return
    }
    // A chip answers the newest message, never the one a reply strip names (22 Nov 2026).
    setReplyingTo(null)
    setInput(text)

    // Use the full lifecycle by delegating to the send flow
    setTimeout(() => {
      const el = document.querySelector<HTMLButtonElement>('[data-chat-send]')
      if (el) el.click()
    }, 0)
  }

  const getQuickRepliesForLastMessage = (): string[] => {
    if (quickRepliesDismissed || isLoading) return []
    const lastMsg = messages[messages.length - 1]
    if (!lastMsg || lastMsg.role !== 'assistant') return []
    // An empty chat (only the greeting) offers what he can ask, unless the greeting brought its own chips.
    return chatStarters(messages)
  }

  /**
   * Confirm-exactly-once gate (§2.5): claimPendingAction's conditional
   * UPDATE is the real correctness mechanism — this handler can be invoked
   * by a double-tap and only one call will see `outcome: 'claimed'`.
   *
   * The preconditions check is `async () => true` here — always-pass — an
   * interim placeholder until propose_exercise_swap/propose_meal_swap
   * (C15/C16) supply a real content-fingerprint check against the live
   * plan/pool. Nothing can produce a pendingAction message to click
   * Confirm on until those tools exist, so this is forward-built plumbing
   * like C2/C3 before it.
   *
   * On a successful claim, dispatches by kind to the matching executor and
   * replaces the card with a terminal ReceiptCard — never a blanket
   * "Done!" when the receipt shows a partial/failed op.
   */
  const handleConfirmProposal = async (msgIndex: number, editedScope?: string) => {
    const msg = messages[msgIndex]
    if (!msg.pendingAction || !profile.id) return
    // THE CARD IS CHECKED AGAINST THE DAY AND THE PLAN AS THEY ARE NOW (29 Oct 2026). It was `async () => true`: a card
    // offered ten minutes ago wrote over whatever the day had become since (a session moved onto it, sets logged on
    // it, the exercise it names swapped on the screen). One that no longer describes them turns "stale" and says so.
    const claimResult = await claimPendingAction(msg.pendingAction.id, async (_pre, pending) => !(gpPlanSay(profile) && (gpGated(pending.kind) || pending.kind === CONDITIONING_WEEK_KIND)) && offerStillHolds(pending.kind, pending.payload, {
      profileId: profile.id ?? '',
      today: activeSession.date,
      planForDate,
      weekOf: (d: string) => getActiveMesocycleWeek(planCreatedAt ?? profile.created_at, new Date(`${d}T12:00:00`), mesocycle.length > 0 ? mesocycle.length : 4),
      mesocycle,
      loggedMealSlotsToday: async () => {
        if (!profile.id || !macros) return null
        const ledger = await getTodayLedger(profile.id, getSessionDateContext(profile.id).date, macros)
        return Object.entries(loggedEventsBySlot(ledger.events)).filter(([, ev]) => (ev?.length ?? 0) > 0).map(([slot]) => slot)
      },
      liveProfile: profile as unknown as Record<string, unknown>,
      setLogsToday: activeSession.logs,
      mealEventsToday: async () => {
        if (!profile.id) return null
        const { readTodayLedger } = await import('@/lib/meal-store')
        const read = await readTodayLedger(profile.id, activeSession.date, macros ?? { calories: 0, protein: 0, carbs: 0, fat: 0 }).catch(() => null)
        return read?.fromServer ? read.ledger.events.map(e => ({ clientId: e.clientId, eventType: e.eventType })) : null
      },
      waterRowsToday: async () => {
        if (!profile.id) return null
        const { readLogsForDate } = await import('@/lib/water-store')
        const r = await readLogsForDate(profile.id, activeSession.date)
        return r.readFailed ? null : r.rows
      },
    }))

    // EVERY non-claimed outcome has to change the card. This used to handle
    // 'stale' alone and `return` on the rest, so a proposal older than the
    // ten-minute window (outcome 'expired') or one whose row had gone
    // ('not_found') left the card exactly as it was — still offering Confirm,
    // no message, no error. The button did nothing, and kept doing nothing
    // however many times it was pressed. Ten minutes is short enough that
    // "read the message, get distracted, come back" reached it easily, and it
    // survived a reload because the chat is restored from a local cache with
    // the card still showing Confirm.
    //
    // 'not_found' maps to the same card state as 'expired': the two differ in
    // cause, not in anything the user can do about it, and ProposalCard's
    // copy covers both.
    //
    // 'already_resolved' is the one case where the card must NOT invent a
    // reason — the row was resolved by some other tap and could have been
    // applied, declined or failed. Re-reading it costs one query on a rare
    // path and is the difference between showing what happened and guessing.
    // NO CONNECTION: the offer is still good, so it stays live, says why nothing happened, and the same tap works later.
    if (claimResult.outcome === 'unreachable') {
      setMessages(prev => prev.map((m, i) =>
        i === msgIndex && m.pendingAction
          ? { ...m, pendingAction: { ...m.pendingAction, notice: OFFER_UNREACHABLE } }
          : m
      ))
      return
    }
    if (claimResult.outcome !== 'claimed') {
      let nextStatus: ChatPendingActionView['status'] =
        claimResult.outcome === 'stale' ? 'stale' : 'expired'
      if (claimResult.outcome === 'already_resolved') {
        const current = await getPendingAction(msg.pendingAction.id).catch(() => null)
        nextStatus = current?.status ?? 'expired'
      }
      setMessages(prev => prev.map((m, i) =>
        i === msgIndex && m.pendingAction
          ? { ...m, pendingAction: { ...m.pendingAction, status: nextStatus } }
          : m
      ))
      return
    }

    const row = claimResult.row
    await markExecuting(row.id)

    let title: string
    let rows: { label: string; detail: string }[] = []
    let receipt: PendingActionReceipt
    let undoToken: string | undefined
    // Set only by the append-kinds branch below — resolveAndSaveMemory/
    // Grocery/Water already build a complete, ready-to-render ChatReceiptView
    // (title/rows/status/undoToken/resolvedAt), richer than the generic
    // title/rows reconstruction every other branch does. When present, the
    // tail below uses this verbatim instead of rebuilding it.
    let richReceipt: ChatReceiptView | undefined
    // An app-written question that follows the receipt (the ease-off question after a run), saved before it is shown.
    let followUp: { text: string; chips: string[] } | null = null
    // The scope the card was applied with, when she chose it with a button (today / rest of block). Kept on the
    // receipt so Undo puts back what was written, not what was offered.
    let appliedScope: string | undefined

    if (row.kind === 'propose_exercise_swap') {
      const payload = row.payload as unknown as ExerciseSwapPayload
      const scope: SwapScope = editedScope === 'permanent' ? 'permanent' : payload.scope
      appliedScope = scope
      const result = await onLatestPlan(profile.id, mesocycle, plan => executeExerciseSwap(profile, plan, { ...payload, scope, exIndex: rowNow(mesocycle, plan, payload.weekNumber, payload.dayName, payload.exIndex) }, { profile: poolProfile, exclusions: exerciseExclusions, latestDate: editReachesUntil(scope, payload.weekNumber) }, planCreatedAt ?? profile.created_at))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      receipt = sayReceipt(result.receipt, payload)
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_exercise_swap'].done : RECEIPTS['propose_exercise_swap'].failed
      const onlyThatDay = scope === 'today' ? justDayLabel(payload.date, activeSession.date) : null
      rows = ok ? [{ label: payload.oldExerciseName, detail: `→ ${payload.newExerciseName}${onlyThatDay ? ` · ${onlyThatDay.replace(/^Just /, '')} only` : ''}` }] : []
      undoToken = ok ? row.id : undefined // undo (C17) re-fetches row.pre_image by this id — no need to re-capture it here
    } else if (row.kind === 'propose_meal_swap') {
      const payload = row.payload as unknown as MealSwapPayload
      const result = await executeMealSwap(profile.id, payload)
      receipt = result.receipt
      let ok = receipt.failed.length === 0 && !!result.appliedName
      if (ok && result.appliedName) {
        // The step that actually makes the swap visible — without this the
        // receipt would claim a swap the Nutrition tab never shows.
        // Awaited and checked: a receipt must never say "Swapped" for a
        // pick that didn't actually persist (fire-and-forget here would
        // reintroduce the exact bug the pool-level swap fix just closed).
        // AN UPCOMING DAY'S SWAP LANDS ON THAT DATE, through the strip's own
        // write; today's through today's. No date is today, as it always was.
        const persisted = payload.date
          ? (await onUpcomingMealPickApplied?.(payload.date, payload.slot, result.appliedName)) ?? false
          : await onMealSwapApplied(payload.slot, result.appliedName)
        if (!persisted) {
          receipt = { ...receipt, failed: [...receipt.failed, { op: 'save', error: didNotSave('The swap') }] }
          ok = false
        }
      }
      title = ok ? RECEIPTS['propose_meal_swap'].done : RECEIPTS['propose_meal_swap'].failed
      rows = ok ? [{ label: payload.date ? `${weekdayLong(payload.date)} ${payload.slot}` : payload.slot, detail: `→ ${result.appliedName}` }] : []
      // NO HEART. A confirmed swap used to heart the new meal as well, so the
      // coach's own pick came back to it as a "favourite" to prioritise, and
      // it survived a regenerate as if she had asked for it. Since 27 Sep 2026
      // a heart is also a like, and her ruling was that nothing is learnt
      // behind her back. The same swap on screen never hearted anything.
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_meal_pool_refresh') {
      const slot = (row.payload as { slot: MealSlotName }).slot
      const result = await onFindMoreMealOptions(slot)
      const ok = result.added.length > 0
      if (ok) {
        // The new options join the pool, so "you've seen them all" is
        // genuinely over — clearing the record is what lets the next swap
        // propose one of them instead of re-offering the refresh forever.
        mealOptionsSeenRef.current[slot] = []
      }
      receipt = ok
        ? { landed: result.added.map(n => `${slot}: + ${n}`), failed: [] }
        : { landed: [], failed: [{ op: 'propose_meal_pool_refresh', error: result.error ?? `Couldn't find any new ${slot} options that fit your targets` }] }
      title = ok ? `${result.added.length} new option${result.added.length === 1 ? '' : 's'}` : "Couldn't find new options"
      rows = ok ? result.added.map(n => ({ label: slot, detail: n })) : []
      // No undo: generating already cost a model call, and undoing would only
      // delete options the user can ignore for free.
    } else if (row.kind === 'propose_meal_log') {
      // THE WHOLE WRITE, and it is one call. recordMealEvent queues the event
      // locally, returns synchronously with its client_id, notifies every
      // meal-store listener so the Nutrition tab's numbers move before any
      // promise settles, and syncs in the background — offline included. That
      // is exactly why the edge function does not write this itself: a
      // server-side insert would land somewhere she cannot see, would not
      // survive being offline, and would have no undo.
      const payload = row.payload as unknown as MealLogPayload
      const event = recordMealEvent({
        profileId: payload.profileId,
        date: payload.date,
        slot: payload.slot,
        // An extra under its meal when it came from the + sheet's hand-off, never that meal eaten (batch 1 review).
        eventType: payload.asExtra ? 'extra' : 'confirmed',
        mealName: payload.mealName,
        macros: payload.macros,
        source: 'chat',
      })
      // AN UNDO ON THIS RECEIPT (Batch 2 item 1, the lead's ask, his "Undo line" pattern): it voids exactly the event this
      // tap wrote, the way the meal row's circle takes a log off. The event's id rides on the receipt for the Undo.
      receipt = { landed: [`${payload.slot}: ${payload.mealName} — ${payload.macros.kcal} kcal`], failed: [], mealEventId: event.clientId }
      title = 'Logged'
      rows = [{ label: payload.slot, detail: `${payload.mealName} · ${payload.macros.kcal} kcal` }]
      undoToken = row.id
      // recordMealEvent has already notified every meal-store listener, and
      // this component subscribes, so the coach's own view of the day updates
      // without a refetch.
      bumpOwnWrites()
    } else if (row.kind === 'propose_meal_addition' || row.kind === 'propose_custom_meal' || row.kind === 'propose_meal_food_add'
               || row.kind === 'propose_meal_food_remove' || row.kind === 'propose_meal_food_replace' || row.kind === 'propose_meal_food_resize') {
      // ONE executor for all three, on purpose: a custom meal IS an addition once
      // verified — same pool insert, same pick, same rollback — the only
      // difference was upstream, in how the option's portions were derived.
      const payload = row.payload as unknown as MealAdditionPayload
      // Pool write, pick, and roll back the pool write if the pick fails —
      // all of it in applyMealOptionToSlot, which the Nutrition screen calls
      // too so an edit made by tapping and the same edit made by asking land
      // identically. Today goes through onMealSwapApplied, the same path a
      // confirmed swap uses and the only one that also updates what the
      // Nutrition tab is rendering right now; a future date has no on-screen
      // state to update, so it writes the pick directly.
      // Captured, not read through `profile` inside the callback: the
      // narrowing that makes profile.id a string here does not survive into
      // a closure, and the id is the same one either way.
      const editProfileId = profile.id
      const result = await applyMealOptionToSlot(editProfileId, payload, async p => {
        if (p.date === getSessionDateContext(editProfileId).date) return await onMealSwapApplied(p.slot, p.option.name)
        // AN UPCOMING DAY HAS A SCREEN TOO since the day strip (QA, 14 Nov 2026: avocado added to tomorrow's lunch was
        // saved and Nutrition went on showing the old lunch). The strip's own pick path saves, shows and re-reads the pool.
        if (onUpcomingMealPickApplied) return await onUpcomingMealPickApplied(p.date, p.slot, p.option.name)
        try { await setMealPick(editProfileId, p.date, p.slot, p.option.name); return true } catch { return false }
      })
      receipt = result.receipt
      // EVERY DAY, WHEN ASKED (16 Nov 2026, "every breakfast this week"): the one option is picked for each later day by the
      // same path an upcoming day's pick takes. A day that does not save is said, never passed over.
      if (receipt.failed.length === 0 && payload.alsoDates?.length) {
        for (const d of payload.alsoDates) {
          let saved = false
          try {
            saved = onUpcomingMealPickApplied ? await onUpcomingMealPickApplied(d, payload.slot, payload.option.name) : (await setMealPick(editProfileId, d, payload.slot, payload.option.name), true)
          } catch { saved = false }
          if (saved) receipt.landed.push(`${payload.slot} ${d}: ${payload.option.name}`)
          else receipt.failed.push({ op: 'save', error: `${payload.option.name} didn't go in for ${datesLabel([d])}. Try again in a moment.` })
        }
      }
      const ok = receipt.failed.length === 0
      const EDIT_TITLES: Partial<Record<typeof row.kind, string>> = {
        propose_custom_meal: 'Set as your meal',
        propose_meal_food_add: 'Added to your meal',
        propose_meal_food_remove: 'Taken out',
        propose_meal_food_replace: 'Swapped',
        propose_meal_food_resize: 'Amount changed',
      }
      title = ok ? (EDIT_TITLES[row.kind] ?? 'Added') : "Couldn't change the meal"
      rows = ok ? [{ label: payload.slot, detail: `+ ${payload.option.name}` }] : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_meal_move') {
      // BOTH LEGS OR NEITHER — executeMealMove rolls the first back if the
      // second fails, so a swap can never leave the same meal in two slots.
      const payload = row.payload as unknown as MealMovePayload
      const moveProfileId = profile.id
      // WHAT EACH MEAL HELD BEFORE, read before anything is written, so Undo puts each back (an unreadable read is
      // "none", as on the Move sheet: Undo then clears to the day's own choice).
      const picksBefore = await getMealPicksForDate(moveProfileId, payload.date).catch(() => ({} as Partial<Record<MealSlotName, string>>))
      receipt = await executeMealMove(moveProfileId, payload, async p => {
        if (p.date === getSessionDateContext(moveProfileId).date) return await onMealSwapApplied(p.slot, p.option.name)
        if (onUpcomingMealPickApplied) return await onUpcomingMealPickApplied(p.date, p.slot, p.option.name)
        try { await setMealPick(moveProfileId, p.date, p.slot, p.option.name); return true } catch { return false }
      })
      const ok = receipt.failed.length === 0
      title = ok
        ? (payload.legs.length === 2 ? 'Swapped over' : 'Moved')
        : "Couldn't move the meal"
      rows = ok ? payload.legs.map(l => ({ label: l.slot, detail: `${l.originalName} · ${l.afterKcal} kcal` })) : []
      // IT CAN BE PUT BACK (the chat walk, 18 Nov 2026, C11). The Move sheet has had an Undo since 2 Nov; this receipt
      // had none ("moving it back is one more move"). The receipt keeps each meal's pick from before, and Undo runs
      // the sheet's own function.
      if (ok) receipt = { ...receipt, previousPicks: Object.fromEntries(payload.legs.map(l => [l.slot, picksBefore[l.slot] ?? null])) }
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_fat_loss_change') {
      // ONE WRITE PATH FOR BOTH SURFACES: Nutrition's buttons call this same controller (App's fatLossController).
      // It re-reads the trend at the tap and refuses if the offer no longer holds (fat-loss-store.ts).
      const payload = row.payload as unknown as { option: FatLossOption; step?: FatLossReading['step'] }
      const r = fatLoss ? await fatLoss.apply(payload.option, payload.step) : { ok: false as const, reason: didNotSave('The change') }
      receipt = r.ok ? { landed: [r.line], failed: [], fatLossRecord: r.record } : { landed: [], failed: [{ op: 'propose_fat_loss_change', error: r.reason }] }
      title = r.ok ? RECEIPTS['propose_fat_loss_change'].done : RECEIPTS['propose_fat_loss_change'].failed
      rows = r.ok ? [{ label: optionLabel(payload.option, profile.show_numbers !== false), detail: r.line }] : []
      undoToken = r.ok ? row.id : undefined
    } else if (row.kind === 'propose_meal_refit') {
      // ONE WRITE PATH FOR BOTH SURFACES. The Nutrition tab's own Resize
      // button calls exactly this function; the coach does not have a second
      // copy of the write, so the two cannot drift and a fix to one is a fix
      // to both. It also means the resize runs against the plan as it stands
      // NOW rather than replaying portions computed when the card was built —
      // the same deferral the swap card makes, for the same reason.
      const result = onMealRefitConfirm ? await onMealRefitConfirm() : null
      const ok = !!result && result.updated > 0
      receipt = ok
        ? {
          landed: [`${result.updated} meal${result.updated === 1 ? '' : 's'} resized`],
          // A PARTIAL WRITE IS REPORTED AS PARTIAL. Reporting only the
          // successes would put a plain "Resized" on a day where some meals
          // are still their old size, which is the receipt lying by omission.
          failed: result.failed > 0 ? [{ op: 'propose_meal_refit', error: `${result.failed} didn't save and are still their old size` }] : [],
        }
        : { landed: [], failed: [{ op: 'propose_meal_refit', error: didNotSave('The resize') }] }
      title = ok ? RECEIPTS['propose_meal_refit'].done : RECEIPTS['propose_meal_refit'].failed
      rows = ok ? (row.payload as { slots?: string[] }).slots?.map(slot => ({ label: slot, detail: 'resized' })) ?? [] : []
      // NO UNDO, and named rather than quietly absent. Undoing means putting
      // every option in every slot back to the portion it had, which is a
      // stored pre-image this proposal deliberately does not carry — the
      // payload is three numbers precisely so the write reads live state.
      // Asking again after a target move re-offers, which is the way back.
      undoToken = undefined
    } else if (row.kind === 'propose_eating_out') {
      // ONE WRITE FOR BOTH SURFACES: the meal sheet's sizes call this same function.
      const payload = row.payload as unknown as { date: string; slot: MealSlotName; size: EatingOutSize }
      const today = getSessionDateContext(profile.id).date
      const r = onEatingOut ? await onEatingOut.mark(payload.date, payload.slot, payload.size) : { ok: false as const, reason: EATING_OUT_WORDS.notSaved }
      receipt = r.ok ? { landed: [`${payload.slot}: ${EATING_OUT_WORDS.label}`], failed: [], previousMeal: r.previous } : { landed: [], failed: [{ op: 'propose_eating_out', error: r.reason }] }
      title = r.ok ? RECEIPTS['propose_eating_out'].done : RECEIPTS['propose_eating_out'].failed
      rows = r.ok ? [{ label: DAY_MOVE.rowLabel(dayLabel(payload.date, today), payload.slot), detail: `${EATING_OUT_WORDS.sizeLabel[payload.size]}, ${eatingOutRangeWords(r.option.macros.calories)}` }] : []
      undoToken = r.ok ? row.id : undefined
    } else if (row.kind === 'propose_cardio_log') {
      const payload = row.payload as unknown as CardioLogPayload
      const result = await executeCardioLog(profile, payload, editedScope === 'instead')
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_cardio_log'].done : RECEIPTS['propose_cardio_log'].failed
      rows = receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } })
      undoToken = receipt.landed.length > 0 ? row.id : undefined
      onLogsUpdated?.()
      // THE ONE QUESTION after a run while a knee, ankle or hip is being eased off: asked, never blocking.
      if (receipt.landed.length > 0) {
        // Only an ease-off that had begun by the day of the run: a run three weeks back says nothing about a knee eased off
        // since (fix 20 opened every past day to this card).
        const q = easeOffQuestion(payload.activityName, activeAdaptations.filter(a => (planStartDate(a.starts_at) ?? '') <= payload.date), getAppNow(profile.id))
        if (q) followUp = { text: q.text, chips: [q.fine, q.hurtMessage] }
      }
    } else if (row.kind === 'propose_circuit_score') {
      // THE SHEET'S OWN SAVE (saveCircuitScore): one function for both surfaces. No stations from here.
      const p = row.payload as unknown as { date: string; name: string; config: RoundConfig; score: CircuitScore }
      const out = p.date === activeSession.date ? await saveCircuitScore({
        profileId: profile.id, date: p.date, name: p.name, config: p.config, score: p.score, entries: null, effort: undefined, timerMinutes: null,
        liveWeek: activeSession.liveWeek ?? null, nowIso: new Date().toISOString(), logOwnSet: activeSession.logOwnSet,
        taken: exId => activeSession.logs.filter(l => (l.exercise_id ?? getExerciseId(l.exercise_name)) === exId).map(l => l.set_number),
      }) : null
      const saved = out && typeof out !== 'string' ? out : null
      receipt = saved ? { landed: [`${splitActivity(p.name).name}: ${saved.line}`], failed: [], scoreSaved: { id: saved.id, before: saved.before } } : { landed: [], failed: [{ op: 'propose_circuit_score', error: p.date === activeSession.date ? "it didn't save on this phone" : 'that was for another day' }] }
      const ok = !!saved
      title = !ok ? RECEIPTS['propose_circuit_score'].failed : saved?.before ? CIRCUIT_SCORE_WORDS.scoreChanged : RECEIPTS['propose_circuit_score'].done
      rows = saved ? [{ label: splitActivity(p.name).name, detail: saved.before ? scoreLine(p.score) : saved.line }] : []
      undoToken = ok ? row.id : undefined
      onLogsUpdated?.()
    } else if (row.kind === 'propose_circuit_log') {
      const result = await executeCircuitLog(profile, row.payload as unknown as CircuitLogPayload)
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_circuit_log'].done : RECEIPTS['propose_circuit_log'].failed
      rows = ok ? receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } }) : []
      undoToken = ok ? row.id : undefined
      onLogsUpdated?.()
    } else if (row.kind === 'propose_allergy_record') {
      // The same column Profile's Allergies row writes (one record, two roads).
      const added = allergiesOf({ allergies: (row.payload as { records?: unknown }).records })
      const next = [...allergiesOf(profile), ...added.filter(a => !allergiesOf(profile).some(r => r.allergen === a.allergen))]
      const { error } = await supabase.from('fitness_profiles').update({ allergies: next }).eq('id', profile.id)
      const ok = !error
      const why = error && isMissingColumnError(error, 'allergies') ? ALLERGY_OFFER_WORDS.notOn : ALLERGY_OFFER_WORDS.failed
      receipt = ok ? { landed: added.map(allergyLine), failed: [] } : { landed: [], failed: [{ op: 'propose_allergy_record', error: why }] }
      title = ok ? RECEIPTS['propose_allergy_record'].done : why
      rows = ok ? [{ label: added.map(allergyLine).join('; '), detail: ALLERGY_OFFER_WORDS.done }] : []
      undoToken = undefined
      if (ok) onProfileChanged({ allergies: next })
    } else if (row.kind === 'propose_gp_clear') {
      const failed = await requestGpClear(profile.id)
      receipt = failed ? { landed: [], failed: [{ op: 'propose_gp_clear', error: failed }] } : { landed: [GP_WORDS.clearTap], failed: [] }
      title = failed ? RECEIPTS['propose_gp_clear'].failed : RECEIPTS['propose_gp_clear'].done
      rows = []
      undoToken = undefined
    } else if (row.kind === 'propose_health_condition') {
      // The same column Profile's taps write, and the same rebuild offer (a condition caps the plan's effort).
      const codes = Array.isArray(row.payload?.codes) ? (row.payload.codes as unknown[]).filter((c): c is string => typeof c === 'string' && isHealthCondition(c) && c !== 'pregnancy') : []
      const next = [...new Set([...healthConditionsOf(profile), ...codes])]
      const { error } = codes.length ? await supabase.from('fitness_profiles').update({ health_conditions: next }).eq('id', profile.id) : { error: { message: 'nothing to add' } }
      const ok = !error
      receipt = ok ? { landed: codes.map(conditionOfferName), failed: [] } : { landed: [], failed: [{ op: 'propose_health_condition', error: HEALTH_CONDITION_OFFER_WORDS.failed }] }
      title = ok ? RECEIPTS['propose_health_condition'].done : RECEIPTS['propose_health_condition'].failed
      rows = ok ? [{ label: codes.map(c => { const n = conditionOfferName(c); return n.charAt(0).toUpperCase() + n.slice(1) }).join(', '), detail: HEALTH_CONDITION_OFFER_WORDS.done }] : []
      undoToken = undefined
      if (ok) {
        onProfileChanged({ health_conditions: next })
        const offer = detectPlanInvalidation(profile, { health_conditions: next })
        if (offer) onPlanInvalidated?.(offer)
      }
    } else if (row.kind === 'propose_due_date') {
      // SAVED FIRST, THEN THE PLAN FOLLOWS (his ruling 11 Dec 2026): the same automatic rebuild Profile's date runs.
      const dueDate = String((row.payload as { dueDate?: string }).dueDate ?? '')
      const { error } = await supabase.from('fitness_profiles').update({ due_date: dueDate }).eq('id', profile.id)
      const ok = !error && /^\d{4}-\d{2}-\d{2}$/.test(dueDate)
      receipt = ok ? { landed: [DUE_DATE_REBUILD_WORDS.saved], failed: [] } : { landed: [], failed: [{ op: 'propose_due_date', error: DUE_DATE_REBUILD_WORDS.saveFailed }] }
      title = ok ? RECEIPTS['propose_due_date'].done : RECEIPTS['propose_due_date'].failed
      rows = ok ? [{ label: 'Due date', detail: shortDate(dueDate) }] : []
      undoToken = undefined
      if (ok) {
        onProfileChanged({ due_date: dueDate })
        const offer = detectPlanInvalidation(profile, { due_date: dueDate })
        if (offer) onPlanInvalidated?.(offer)
      }
    } else if (row.kind === 'propose_pregnancy_tick') {
      // The same column and the same rebuild offer as Profile's tick (one switch, two roads).
      const next = [...new Set([...healthConditionsOf(profile), 'pregnancy'])]
      const { error } = await supabase.from('fitness_profiles').update({ health_conditions: next }).eq('id', profile.id)
      const ok = !error
      receipt = ok ? { landed: ['Pregnant ticked'], failed: [] } : { landed: [], failed: [{ op: 'propose_pregnancy_tick', error: PREGNANCY_TICK_WORDS.failed }] }
      title = ok ? RECEIPTS['propose_pregnancy_tick'].done : RECEIPTS['propose_pregnancy_tick'].failed
      rows = ok ? [{ label: 'Pregnant', detail: PREGNANCY_TICK_WORDS.done }] : []
      undoToken = undefined
      if (ok) {
        onProfileChanged({ health_conditions: next })
        const offer = detectPlanInvalidation(profile, { health_conditions: next })
        if (offer) onPlanInvalidated?.(offer)
      }
    } else if (row.kind === 'propose_plan_pause') {
      // ONE FUNCTION FOR BOTH SURFACES: App's handlePlanPause, which Profile's switch also calls.
      const pause = (row.payload as { pause?: boolean }).pause !== false
      const failed = onPlanPause ? await onPlanPause(pause) : PAUSE_WORDS.notLive
      const ok = failed === null
      receipt = ok
        ? { landed: [pause ? 'Plan paused' : 'Plan running again'], failed: [] }
        : { landed: [], failed: [{ op: 'propose_plan_pause', error: failed ?? PAUSE_WORDS.notLive }] }
      title = ok ? RECEIPTS['propose_plan_pause'].done : RECEIPTS['propose_plan_pause'].failed
      rows = ok ? [{ label: 'Plan', detail: pause ? PAUSE_WORDS.card : 'Running' }] : []
      undoToken = undefined
    } else if (row.kind === 'propose_block_decision') {
      // ONE CONTROLLER FOR EVERY SURFACE (smart-blocks-controller.ts): the offer is worked out again at the tap and
      // applied only if it is still the one on the card.
      const payload = row.payload as { key?: unknown; offer?: unknown }
      const out = smartBlocks ? await smartBlocks.confirm(String(payload.key ?? '')) : { ok: false, text: SMART_BLOCK_WORDS.failed }
      receipt = out.ok
        ? { landed: [out.text], failed: [] }
        : { landed: [], failed: [{ op: 'propose_block_decision', error: out.text }] }
      title = out.ok ? RECEIPTS['propose_block_decision'].done : RECEIPTS['propose_block_decision'].failed
      rows = out.ok ? [{ label: 'Plan', detail: out.text }] : []
      undoToken = out.ok && payload.offer !== 'reset' ? row.id : undefined
    } else if (row.kind === 'propose_readiness_lighter') {
      // ONE CONTROLLER FOR EVERY SURFACE (readiness-controller.ts): today's session must still be the one on the card.
      const payload = row.payload as { key?: unknown }
      const out = readiness ? await readiness.confirm(String(payload.key ?? '')) : { ok: false, text: READINESS_WORDS.failed }
      receipt = out.ok
        ? { landed: [out.text], failed: [] }
        : { landed: [], failed: [{ op: 'propose_readiness_lighter', error: out.text }] }
      title = out.ok ? RECEIPTS['propose_readiness_lighter'].done : RECEIPTS['propose_readiness_lighter'].failed
      rows = out.ok ? [{ label: 'Today', detail: out.text }] : []
      undoToken = out.ok ? row.id : undefined
    } else if (row.kind === 'propose_plan_update') {
      // ONE CONTROLLER FOR EVERY SURFACE (plan-update.ts): the same seeded rebuild the card was read off, and the same
      // put-back the Exercise line's Undo uses.
      const out = planUpdate ? await planUpdate.confirm(String((row.payload as { seedKey?: unknown }).seedKey ?? '')) : { ok: false, text: PLAN_UPDATE_WORDS.failed }
      receipt = out.ok
        ? { landed: [out.text], failed: [] }
        : { landed: [], failed: [{ op: 'propose_plan_update', error: out.text }] }
      title = out.ok ? RECEIPTS['propose_plan_update'].done : RECEIPTS['propose_plan_update'].failed
      rows = out.ok ? [{ label: 'Plan', detail: 'The latest version, from today' }] : []
      undoToken = out.ok ? row.id : undefined
    } else if (row.kind === 'propose_plan_restart') {
      // ONE FUNCTION FOR BOTH SURFACES: App's handleRestartPlan, which the Exercise tab's
      // "Start again from week 1" also calls. No Undo: the old plan is replaced, and the
      // way back is the week the calendar would have been in, which no longer exists.
      const failed = onRestartPlan ? await onRestartPlan() : didNotSave('The restart')
      const ok = failed === null
      receipt = ok
        ? { landed: ['Week 1, starting today'], failed: [] }
        : { landed: [], failed: [{ op: 'propose_plan_restart', error: failed ?? didNotSave('The restart') }] }
      title = ok ? RECEIPTS['propose_plan_restart'].done : RECEIPTS['propose_plan_restart'].failed
      rows = ok ? [{ label: 'Plan', detail: 'Week 1, with a calibration week' }] : []
      undoToken = undefined
    } else if (row.kind === 'propose_meal_top_up') {
      // ONE RUN FOR BOTH SURFACES. The Nutrition tab's "Get more options"
      // calls exactly this function; the coach has no second copy, so the two
      // cannot drift. It reads the shopping list and the pools as they stand
      // NOW, not as they stood when the card was built: the card promised
      // which days stay, and the run keeps that promise against the live list.
      const outcome = onMealTopUpConfirm ? await onMealTopUpConfirm(editedScope === 'tomorrow') : null
      const ok = !!outcome && outcome.added > 0
      receipt = ok
        ? {
          landed: [`${outcome.added} new meal${outcome.added === 1 ? '' : 's'}`],
          // A PARTIAL LANDING IS REPORTED AS PARTIAL, for the reason the
          // resize receipt does: a plain "Added" over fewer meals than asked
          // for would be the receipt lying by omission.
          failed: outcome.added < outcome.asked
            ? [{ op: 'propose_meal_top_up', error: `${outcome.asked - outcome.added} of the ${outcome.asked} didn't come back, so there's room to try again` }]
            : [],
        }
        : { landed: [], failed: [{ op: 'propose_meal_top_up', error: outcome?.why ?? didNotSave('The top-up') }] }
      title = ok ? RECEIPTS['propose_meal_top_up'].done : RECEIPTS['propose_meal_top_up'].failed
      rows = ok && outcome
        ? [
          ...(Object.entries(outcome.addedBy) as [MealSlotName, number][])
            .filter(([, n]) => n > 0)
            .map(([slot, n]) => ({ label: REFIT_SLOT_LABEL[slot], detail: `+${n} option${n === 1 ? '' : 's'}` })),
          { label: 'Starting', detail: outcome.startLabel.replace(/^on /, '') },
          // Only on the sooner pick: the list's days changed (or could not), and the receipt says which.
          ...(outcome.listUpdated === true ? [{ label: 'Shopping list', detail: 'Updated to match' }]
            : outcome.listUpdated === false ? [{ label: 'Shopping list', detail: 'Not updated: rebuild it before you shop' }] : []),
        ]
        : []
      // NO UNDO, named: generating already cost a model call, and undoing
      // would only delete options she can ignore for free. The pool refresh
      // makes the same call for the same reason.
      undoToken = undefined
    } else if (row.kind === 'propose_meal_day_move') {
      // ONE WRITE FOR BOTH SURFACES. The Move sheet calls this same function.
      // It re-plans against the live week and writes only if every day still
      // gets the dish the card named, both picks or neither.
      const payload = row.payload as unknown as MealDayMovePayload
      const today = getSessionDateContext(profile.id).date
      receipt = onMealDayMoveConfirm
        ? await onMealDayMoveConfirm(payload)
        : { landed: [], failed: [{ op: 'propose_meal_day_move', error: DAY_MOVE.why.saveFailed }] }
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_meal_day_move'].done : RECEIPTS['propose_meal_day_move'].failed
      rows = receipt.landed.length > 0
        ? payload.legs.map(l => ({ label: DAY_MOVE.rowLabel(dayLabel(l.date, today), l.slot), detail: DAY_MOVE.became(l.name) }))
        : []
      // UNDO IS THE PENDING ACTION'S OWN ROW (30 Sep 2026): its payload names
      // what each day held before and what the swap wrote, which is the whole
      // record an undo needs, so the token is the row id like every other card.
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_meal_rebalance') {
      // ONE WRITE FOR BOTH SURFACES: the Move sheet's "Move them" calls this same function. It re-plans against the live
      // week and writes only the two sizes the card showed, both or neither.
      const payload = row.payload as unknown as MealRebalancePayload
      const today = getSessionDateContext(profile.id).date
      receipt = onMealRebalance
        ? await onMealRebalance.confirm(payload)
        : { landed: [], failed: [{ op: 'propose_meal_rebalance', error: REBALANCE.why.saveFailed }] }
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_meal_rebalance'].done : RECEIPTS['propose_meal_rebalance'].failed
      rows = receipt.landed.length > 0
        ? payload.legs.map(l => ({ label: DAY_MOVE.rowLabel(dayLabel(l.date, today), l.slot), detail: REBALANCE.became(Math.round(l.option?.macros.calories ?? 0)) }))
        : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_injury_adaptation') {
      const payload = row.payload as unknown as InjuryAdaptationPayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeInjuryAdaptation(profile, mesocycle, payload, await loadEditContext()))
      // ALL OR NOTHING (B6 review, 1b): the row is recorded BEFORE the plan reaches the screen, and a row that cannot be
      // saved puts the eased weeks back, so the card never says done over an ease-off nothing can end.
      let added: PlanAdaptationRow | null = null
      if (result.receipt.failed.length === 0 && profile.id) {
        // No standard 10-minute Undo here — ending early is a separate,
        // longer-lived action (plan_adaptations.status='ended_early'), not
        // the receipt's own undo button.
        const recorded = await recordEaseOffOrPutBack({
          profileId: profile.id,
          kind: 'injury',
          injuryCode: payload.injuryCode,
          reason: payload.reason,
          affectedWeekNumbers: payload.weekNumbers,
          record: result.record,
          pendingActionId: row.id,
          durationDays: payload.durationDays,
          // (Put back to the plan it was worked out on, not the one this card was drawn from.)
        }, result.preImage, result.mesocycle)
        added = recorded.row
        if (!recorded.row) result.receipt = { landed: [], failed: [{ op: 'save', error: recorded.putBack ? didNotSave('The adaptation') : EASE_OFF_HALF_SAVED }] }
      }
      // HALF SAVED IS SAID AS SEEN (B6 fifth review): when the stored plan could not be read back either, the screen keeps
      // the plan from before, so the line does not claim it shows what was saved.
      const drawn = await planAsSavedRead(profile.id, result, mesocycle)
      onMesocycleUpdated(drawn.weeks)
      if (!drawn.readBack) result.receipt = { ...result.receipt, failed: result.receipt.failed.map(f => (f.error === EASE_OFF_HALF_SAVED ? { ...f, error: easeOffHalfSaved(false) } : f)) }
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_injury_adaptation'].done : RECEIPTS['propose_injury_adaptation'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      if (ok && added) onAdaptationsChanged?.(added)
    } else if (row.kind === 'propose_injury_as_lasting') {
      const payload = row.payload as unknown as LastingInjuryPayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeLastingInjury(profile, mesocycle, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      // executeLastingInjury already wrote fitness_profiles.injuries — keep
      // App.tsx's profile state in lockstep, same reasoning onMesocycleUpdated
      // exists for: the executor is pure and returns what changed rather than
      // mutating App.tsx's state directly.
      // ONLY WHAT WAS SAVED (B8, 14 Dec 2026): a failed receipt wrote no injury, so nothing is mirrored.
      if (result.receipt.failed.length === 0) onProfileChanged({ injuries: profile.injuries.includes(payload.injuryCode) ? profile.injuries : [...profile.injuries, payload.injuryCode] })
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_injury_as_lasting'].done : RECEIPTS['propose_injury_as_lasting'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      // No plan_adaptations row — nothing time-bounded here to expire.
    } else if (row.kind === 'propose_injury_recovered') {
      const payload = row.payload as unknown as InjuryRecoveredPayload
      if (payload.endAdaptationId) {
        // "It's cleared", said about a temporary change: end it now. One road
        // with Profile's and the Exercise tab's "End now" (App owns the plan).
        const problem = onEndAdaptation ? await onEndAdaptation(payload.endAdaptationId) : "I can't end that from here just now."
        receipt = problem
          ? { landed: [], failed: [{ op: 'propose_injury_recovered', error: problem }] }
          : { landed: [`Easing off ${areaInWords(payload.injuryCode)}: ended today`], failed: [] }
      } else {
        const result = await executeInjuryRecovered(profile, payload)
        const nextInjuries = profile.injuries.filter(i => i !== payload.injuryCode)
        receipt = result.receipt
        if (receipt.failed.length === 0 && payload.alsoEndAdaptationId) {
          const problem = onEndAdaptation ? await onEndAdaptation(payload.alsoEndAdaptationId) : "I can't end that from here just now."
          receipt = problem
            ? { landed: receipt.landed, failed: [{ op: 'propose_injury_recovered', error: problem }] }
            : { landed: [...receipt.landed, `Easing off ${areaInWords(payload.injuryCode)}: ended today`], failed: [] }
        }
        if (receipt.failed.length === 0) {
          // THE SAME OFFER, FROM THE SAME FUNCTION, AS THE PROFILE TICK (H5).
          // Asked, never silent: App shows the dialog, and only a yes rebuilds.
          // Worked out against the profile as it WAS, like Profile does.
          const offer = detectPlanInvalidation(profile, { injuries: nextInjuries })
          onProfileChanged({ injuries: nextInjuries })
          // HIS LIFTS COME BACK WHETHER OR NOT HE TAKES THE REBUILD (the lead's #12): a lift that stood in for one of his
          // because of this injury goes back to his on every day from today nobody has trained. FROM THE PLAN AS IT NOW
          // IS (B6 third review, C): when an ease-off was ended above, the plan this card was drawn on is gone, so the
          // stored one is read back; the profile is the one after the change.
          const profileAfter = { ...profile, injuries: nextInjuries }
          const planNow = payload.alsoEndAdaptationId ? (await restoreMesocycle(profile.id!).catch(() => null))?.weeks ?? null : mesocycle
          const back = planNow
            ? await onLatestPlan(profile.id, planNow, async plan => bringStandInsBack(profileAfter, plan, await loadPlanEditContext(profileAfter, plan, planCreatedAt ?? profile.created_at), exerciseExclusions))
            // No plan to read: said only when the plan on the card had a stand-in to bring back (B6 fifth review).
            : { mesocycle: null, back: 0, failed: mesocycle.some(w => w.days.some(d => d.exercises.some(e => e.stands_in_for))), why: 'read' as const }
          if (back.back > 0) {
            onMesocycleUpdated(back.mesocycle!)
            receipt = { landed: [...receipt.landed, `Your plan: ${back.back === 1 ? 'an exercise that stood in for one of yours is' : `${back.back} exercises that stood in for yours are`} back to yours`], failed: [] }
          } else if (back.failed) {
            // Said, never silent: the recovery itself landed, his lifts did not come back.
            if (back.mesocycle && back.mesocycle !== planNow) onMesocycleUpdated(back.mesocycle)
            receipt = { landed: [...receipt.landed, `Your plan: ${STAND_INS_NOT_BACK}`], failed: [] }
          }
          if (offer) onPlanInvalidated?.(offer)
        }
      }
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_injury_recovered'].done : RECEIPTS['propose_injury_recovered'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
    } else if (row.kind === 'propose_kit_change') {
      // THE SAME FUNCTION PROFILE'S TICKS SAVE THROUGH, re-run against the
      // live plan (kit-change.ts `recordKitStatement`); App takes the new plan
      // and re-reads memory, so every tab gets the kit at once.
      const payload = row.payload as unknown as { statements: KitStatement[]; rawPhrase?: string }
      const result = kitController
        ? await kitController.apply(payload.statements ?? [], { source: 'chat', rawPhrase: payload.rawPhrase ?? '' })
        : null
      receipt = result?.saved
        ? { landed: [`Your kit: ${(result.summary[0] ?? '').replace(/^Your kit: /, '')}`, `Your plan: ${result.summary[1] ?? ''}`], failed: [] }
        : { landed: [], failed: [{ op: 'propose_kit_change', error: result?.message ?? "I can't change your kit from here just now." }] }
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_kit_change'].done : RECEIPTS['propose_kit_change'].failed
      rows = ok ? receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } }) : []
    } else if (row.kind === 'propose_equipment_adaptation') {
      const payload = row.payload as unknown as EquipmentAdaptationPayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeEquipmentAdaptation(profile, mesocycle, payload, await loadEditContext()))
      let added: PlanAdaptationRow | null = null
      if (result.receipt.failed.length === 0 && profile.id) {
        const recorded = await recordEaseOffOrPutBack({
          profileId: profile.id,
          kind: 'equipment',
          equipmentOverride: payload.equipmentTier,
          reason: payload.reason,
          affectedWeekNumbers: payload.weekNumbers,
          record: result.record,
          pendingActionId: row.id,
          durationDays: payload.durationDays,
          // (Put back to the plan it was worked out on, not the one this card was drawn from.)
        }, result.preImage, result.mesocycle)
        added = recorded.row
        if (!recorded.row) result.receipt = { landed: [], failed: [{ op: 'save', error: recorded.putBack ? didNotSave('The adaptation') : EASE_OFF_HALF_SAVED }] }
      }
      const drawn = await planAsSavedRead(profile.id, result, mesocycle)
      onMesocycleUpdated(drawn.weeks)
      if (!drawn.readBack) result.receipt = { ...result.receipt, failed: result.receipt.failed.map(f => (f.error === EASE_OFF_HALF_SAVED ? { ...f, error: easeOffHalfSaved(false) } : f)) }
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_equipment_adaptation'].done : RECEIPTS['propose_equipment_adaptation'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      if (ok && added) onAdaptationsChanged?.(added)
    } else if (row.kind === 'propose_session_shorten') {
      const payload = row.payload as unknown as SessionShortenPayload
      const result = await onLatestPlan(profile.id, mesocycle, mesocycle => executeSessionShorten(profile, mesocycle, payload))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      receipt = sayReceipt(result.receipt, payload)
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_session_shorten'].done : RECEIPTS['propose_session_shorten'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_session_rebuild') {
      const payload = row.payload as unknown as SessionRebuildPayload
      const result = await onLatestPlan(profile.id, mesocycle, mesocycle => executeSessionRebuild(poolProfile, mesocycle, payload, planCreatedAt ?? profile.created_at))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      receipt = sayReceipt(result.receipt, payload)
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_session_rebuild'].done : RECEIPTS['propose_session_rebuild'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_session_kind_today') {
      const payload = row.payload as unknown as SessionKindTodayPayload
      // Sets logged TODAY decide a started session; a later day's card has none (fix 8 (5)).
      const forToday = !payload.date || payload.date === activeSession.date
      const result = await onLatestPlan(profile.id, mesocycle, mesocycle => executeSessionKindToday(poolProfile, mesocycle, payload, forToday ? activeSession.logs.filter(isPlanSet).length : 0))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      receipt = sayReceipt(result.receipt, payload)
      const ok = receipt.failed.length === 0
      title = ok ? (payload.offer.added ? SESSION_KIND_BLOCK_ADDED : forToday ? RECEIPTS['propose_session_kind_today'].done : sessionKindOtherDayDone(payload.sayDay ?? payload.dayName)) : RECEIPTS['propose_session_kind_today'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_cardio_session') {
      const payload = row.payload as unknown as CardioSessionPayload
      const result = await onLatestPlan(profile.id, mesocycle, mesocycle => executeCardioSession(profile, mesocycle, payload))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_cardio_session'].done : RECEIPTS['propose_cardio_session'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_volume_change') {
      const payload = row.payload as unknown as VolumeChangePayload
      const result = await onLatestPlan(profile.id, mesocycle, mesocycle => executeVolumeChange(profile, mesocycle, payload))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      receipt = sayReceipt(result.receipt, payload)
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_volume_change'].done : RECEIPTS['propose_volume_change'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
      // No plan_adaptations row: this is a change to the plan itself, not a
      // time-bounded override sitting on top of one, so there is nothing to
      // expire. The 10-minute undo restores pre_image, same as a swap.
    } else if (row.kind === 'propose_schedule_change') {
      const payload = row.payload as unknown as ScheduleChangePayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeScheduleChange(profile, mesocycle, exerciseExclusions, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      // executeScheduleChange writes fitness_profiles.training_days itself —
      // same lockstep reason executeLastingInjury's branch has: the executor
      // is pure and returns what changed rather than reaching into App.tsx.
      if (result.receipt.failed.length === 0) {
        onProfileChanged({ training_days: (profile.training_days ?? []).map(d => ({ ...d, available: payload.trainingDays.some(w => w.toLowerCase() === d.day.toLowerCase()) })) })
      }
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_schedule_change'].done : RECEIPTS['propose_schedule_change'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_session_length') {
      const payload = row.payload as unknown as SessionLengthPayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeSessionLength(profile, mesocycle, exerciseExclusions, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      // executeSessionLength writes the column itself; mirror it into App
      // state the same way the style branch does, so the Profile screen and
      // today's card agree without a reload.
      if (result.receipt.failed.length === 0) onProfileChanged({ session_duration_preference: payload.sessionDuration })
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_session_length'].done : RECEIPTS['propose_session_length'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_running_goal') {
      const payload = row.payload as unknown as RunningGoalPayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeRunningGoal(profile, mesocycle, exerciseExclusions, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      if (result.receipt.failed.length === 0) onProfileChanged({ running_goal: payload.runningGoal, running_race_date: payload.raceDate, running_base_minutes: payload.baseMinutes })
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_running_goal'].done : RECEIPTS['propose_running_goal'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_style_change') {
      const payload = row.payload as unknown as StyleChangePayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeStyleChange(profile, mesocycle, exerciseExclusions, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      // executeStyleChange writes fitness_profiles.training_style itself;
      // mirror it into App state the same way the schedule branch does.
      if (result.receipt.failed.length === 0) onProfileChanged({ training_style: payload.trainingStyle })
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_style_change'].done : RECEIPTS['propose_style_change'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_goal_change') {
      const payload = row.payload as unknown as GoalChangePayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeGoalChange(profile, mesocycle, exerciseExclusions, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      // executeGoalChange writes fitness_profiles.fitness_goal itself; mirror
      // it into App state the same way the style branch does.
      //
      // AND THIS MIRROR IS THE FOOD HALF. App's macro effect is keyed on
      // fitness_goal, so this one call moves the calorie and macro targets
      // and raises the notice that says by how much — there is nothing else
      // to call for the numbers. The MEALS are the caller's job, below.
      if (result.receipt.failed.length === 0) {
        onProfileChanged({ fitness_goal: payload.fitnessGoal })
        // Ashley's ruling, 17 Sep 2026: training AND food, from this week.
        // The card said this was coming before they tapped, and it is the
        // one edit path that spends an edge call on confirm, so it happens
        // here rather than at proposal time. A failure to rebuild meals must
        // not undo the goal change: the plan and the targets are already
        // right, and the old meals are stale rather than wrong.
        await onGoalMealsNeedRebuild?.()
      }
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_goal_change'].done : RECEIPTS['propose_goal_change'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_concurrent_activity') {
      const payload = row.payload as unknown as ConcurrentActivityPayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeConcurrentActivity(profile, mesocycle, exerciseExclusions, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      // The executor writes the profile itself; mirror what it wrote into
      // App state, same lockstep as the schedule and style branches.
      if (result.receipt.failed.length === 0) {
        const others = (profile.concurrent_activities ?? []).filter(a => a.name.toLowerCase() !== payload.activity.name.toLowerCase())
        const patch: Partial<UserProfile> = { concurrent_activities: [...others, payload.activity] }
        if (payload.trainingDays) patch.training_days = (profile.training_days ?? []).map(d => ({ ...d, available: payload.trainingDays!.some(w => w.toLowerCase() === d.day.toLowerCase()) }))
        if (payload.gymTimeOfDay) patch.preferred_time = payload.gymTimeOfDay
        onProfileChanged(patch)
        if (payload.statedGymTime) await (await import('@/lib/coach-app')).noteGymTime(profile.id, payload.statedGymTime, getAppNow(profile.id).toISOString())
      }
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_concurrent_activity'].done : RECEIPTS['propose_concurrent_activity'].failed
      rows = ok ? receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_cardio_days') {
      // THE RUNNING GOAL'S ROAD (MUST 3-4): the seed the card was read from, rebuild first and write second, and the
      // receipt says the true state (a half-saved plan is said as one, never "as it was").
      const payload = row.payload as unknown as CardioDaysPayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeCardioDays(profile, mesocycle, exerciseExclusions, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      // THE COUNT SAVED IS THE COUNT THE APP SHOWS (the re-review, MUST 4), whether or not every week did.
      const countSaved = result.receipt.landed.some(l => l.startsWith('Cardio days a week'))
      if (countSaved) onProfileChanged({ cardio_days_per_week: payload.cardioDays })
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_cardio_days'].done : countSaved ? 'Half saved' : RECEIPTS['propose_cardio_days'].failed
      rows = receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } })
      // A half-saved plan keeps its Undo: putting everything back is the clean way out.
      undoToken = countSaved ? row.id : undefined
    } else if (row.kind === 'propose_enjoyed_training') {
      // THE CARDIO DAYS' ROAD: the seed the card was read from, rebuild first and write second, the true state said.
      const payload = row.payload as unknown as EnjoyedTrainingPayload
      const result = await onLatestPlan(profile.id, mesocycle, async mesocycle => executeEnjoyedTraining(profile, mesocycle, exerciseExclusions, payload, await loadEditContext()))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      const saved = result.receipt.landed.some(l => l.startsWith('Training you enjoy'))
      if (saved) onProfileChanged({ enjoyed_training: payload.picks })
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_enjoyed_training'].done : saved ? 'Half saved' : RECEIPTS['propose_enjoyed_training'].failed
      rows = receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } })
      undoToken = saved ? row.id : undefined
    } else if (row.kind === 'propose_profile_answer') {
      // WHAT PROFILE'S savePatch RUNS: the invalidation read against the profile as it was, the write, the screens
      // following, and Profile's own rebuild offer once the write has landed (experience, recovery, conditioning).
      const { PROFILE_ANSWER_WORDS } = await import('@/lib/coach-routes/profile-answer')
      const { updateProfileField } = await import('@/lib/profile-store')
      const p = row.payload as { patch: Partial<UserProfile>; lead: string; cuisines?: import('@/lib/coach-routes/profile-answer').CuisineChange }
      // CUISINES FROM THE LIST AS IT IS AT THE TAP (the lead's review, 5 Dec 2026): one added on Profile since the card
      // is kept, never written over with the card's copy of the list.
      let patch = p.patch
      if (p.cuisines) { const { applyCuisineChange } = await import('@/lib/coach-routes/profile-answer'); patch = { favorite_cuisines: applyCuisineChange(profile.favorite_cuisines, p.cuisines) } }
      const invalidation = detectPlanInvalidation(profile, patch)
      let ok = false
      try { await updateProfileField(profile.id, patch); ok = true } catch (err) { console.error('chat: the profile answer did not save', err) }
      // The offer carries this card's id, so App keeps a rebuild made from it apart from any other (the lead's re-review).
      if (ok) { onProfileChanged(patch); if (invalidation) onPlanInvalidated?.({ ...invalidation, fromChatCard: row.id }) }
      const line = ok ? PROFILE_ANSWER_WORDS.done(p.lead) : PROFILE_ANSWER_WORDS.failed
      receipt = ok ? { landed: [line], failed: [] } : { landed: [], failed: [{ op: row.kind, error: line }] }
      title = ok ? RECEIPTS['propose_profile_answer'].done : RECEIPTS['propose_profile_answer'].failed
      rows = ok ? [{ label: line, detail: '' }] : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_water_target') {
      // THE SCREEN'S OWN SAVE (Nutrition's Edit calls the same setWaterTargetMl), and the profile the screens read follows.
      const { setWaterTargetMl } = await import('@/lib/water-store')
      const { WATER_TARGET_WORDS, waterAmountWords } = await import('@/lib/coach-routes/water-target')
      const ml = Number((row.payload as Record<string, unknown>).ml)
      let ok = false
      try { await setWaterTargetMl(profile.id, ml); ok = true } catch (err) { console.error('chat: the water target did not save', err) }
      if (ok) onProfileChanged({ water_target_ml: ml })
      const line = ok ? WATER_TARGET_WORDS.done(waterAmountWords(ml)) : WATER_TARGET_WORDS.failed
      receipt = ok ? { landed: [line], failed: [] } : { landed: [], failed: [{ op: row.kind, error: line }] }
      title = ok ? RECEIPTS['propose_water_target'].done : RECEIPTS['propose_water_target'].failed
      rows = ok ? [{ label: line, detail: '' }] : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_meals_elsewhere' || row.kind === 'propose_freestyle_day' || row.kind === 'propose_macro_split') {
      // ITEM 1: THE SCREEN'S OWN WRITE, through the controller or save App passed (the same one Profile or Nutrition uses).
      const p = row.payload as Record<string, unknown>
      let ok = false
      let line = ''
      let splitBefore: Record<string, unknown> | undefined
      if (row.kind === 'propose_meals_elsewhere' && mealsElsewhere) {
        const r = await mealsElsewhere.confirm(p.req as never, p.shown as never)
        ok = r.ok; line = r.message
      } else if (row.kind === 'propose_freestyle_day' && freestyle) {
        const { confirmFreestyle } = await import('@/lib/coach-routes/freestyle')
        const r = await confirmFreestyle(freestyle, p.plan as never)
        ok = r.ok; line = r.message
      } else if (row.kind === 'propose_macro_split' && onMacroSplitChange) {
        // WHAT APPLY REPLACES is the split as it is NOW (the re-review, NICE), not as it was when the card was shown.
        splitBefore = { macro_split_preset: profile.macro_split_preset ?? null, macro_protein_per_kg: profile.macro_protein_per_kg ?? null, macro_fat_percent: profile.macro_fat_percent ?? null }
        ok = await onMacroSplitChange(p.patch as Partial<UserProfile>)
        line = ok ? 'Your split is changed; calories stay the same.' : "That didn't save, so your split is as it was."
      } else line = NOT_WIRED
      receipt = ok ? { landed: [line], failed: [], ...(splitBefore ? { splitBefore } : {}) } : { landed: [], failed: [{ op: row.kind, error: line }] }
      title = ok ? RECEIPTS[row.kind].done : RECEIPTS[row.kind].failed
      rows = ok ? [{ label: line, detail: '' }] : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_exercise_dose') {
      // THE SCREEN'S OWN FUNCTIONS, re-run at the scope he tapped against the live plan; a hard stop refuses in words.
      const payload = row.payload as unknown as ExerciseDosePayload
      const scope: SwapScope = editedScope === 'today' ? 'today' : editedScope === 'permanent' ? 'permanent' : payload.scope
      appliedScope = scope
      const result = await onLatestPlan(profile.id, mesocycle, plan => executeExerciseDose(poolProfile, plan, { ...payload, scope, exIndex: rowNow(mesocycle, plan, payload.weekNumber, payload.dayName, payload.exIndex) }, editReachesUntil(scope, payload.weekNumber)))
      onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
      receipt = sayReceipt(result.receipt, payload)
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_exercise_dose'].done : RECEIPTS['propose_exercise_dose'].failed
      rows = ok ? receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } }) : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_lift_effort') {
      // THE SCREEN'S OWN WRITE (SetGrid's sayEffort): the set as logged, with the answer. Today only.
      const payload = row.payload as unknown as LiftEffortPayload
      // AN EARLIER DAY'S ANSWER goes on that day's set at its own time; today's through the screen's own facade.
      const ok = payload.past ? await writePastEffort(payload, payload.rpe) : payload.input.date === activeSession.date && !!activeSession.logSet({ ...payload.input, rpe: payload.rpe })
      receipt = ok ? { landed: [`${payload.input.exerciseName}${payload.past ? ` (${payload.past.label})` : ''}: ${({ easy: 'too easy', right: 'about right', hard: 'too hard' } as const)[liftEffortFromRpe(payload.rpe) ?? 'right']}`], failed: [] } : { landed: [], failed: [{ op: 'propose_lift_effort', error: payload.past ? "it didn't save" : payload.input.date === activeSession.date ? "it didn't save on this phone" : 'that was for yesterday' }] }
      title = ok ? RECEIPTS['propose_lift_effort'].done : RECEIPTS['propose_lift_effort'].failed
      rows = ok ? receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } }) : []
      undoToken = ok ? row.id : undefined
      if (ok) onLogsUpdated?.()
    } else if (row.kind === 'propose_own_workout') {
      // THE SCREEN'S OWN WORKOUT STORE: started, it is on Exercise at once; saved, it is in his workouts.
      const asCarded = row.payload as unknown as OwnWorkoutPayload
      // THE DAYS STILL ALLOWED, ASKED AGAIN (the lead's second review, L3): a due date set, a shorter plan or a pause
      // started while the card sat leaves those dates off, said on the receipt.
      const allowed = asCarded.repeatDates && asCarded.repeatDates.length > 0 ? repeatStillAllowed(asCarded.repeatDates, repeatLimits()) : null
      const payload: OwnWorkoutPayload = allowed
        ? { ...asCarded, repeatDates: allowed.dates, date: allowed.dates[0] ?? asCarded.date, ...(asCarded.replacesAll ? { replacesAll: asCarded.replacesAll.filter(r => allowed.dates.includes(r.date)) } : {}) }
        : asCarded
      const leftOffNow = allowed ? (['due', 'end', 'pause'] as const).filter(k => allowed.leftOff[k] > 0).map(k => DESIGNER_WORDS.repeatLeftOff(allowed.leftOff[k], k)) : []
      // A card made before midnight and tapped after it would start a workout dated yesterday, or put one on a day gone
      // by: it says so instead (the lead's review, LOW: a saved one was never checked).
      const stale = payload.mode === 'start' ? payload.date !== activeSession.date
        : (!!payload.date && payload.date < activeSession.date) || (payload.repeatDates ?? []).some(d => d < activeSession.date) || (!!allowed && allowed.dates.length === 0)
      // THE HARD STOPS AGAIN AT APPLY (the lead's review): his injuries or the date may have changed while it sat.
      // The near-copy table first: a version he named is found by its name, never refused as unknown.
      await ensureNearCopies()
      const stopNow = stale ? null : ownWorkoutStopAtApply(payload, poolProfile, exerciseExclusions, activeSession.date)
      // Its set numbers run on after the day's logged sets AND the plan's own sets of that lift today, so ticking his
      // own Bench never fills the plan's Bench row (it is a separate workout).
      const planSets = (id: string) => (todayResolved.day?.exercises ?? []).filter(e => getExerciseId(e.name) === id).flatMap(e => Array.from({ length: Number(e.sets) || 0 }, (_, k) => k + 1))
      const ok = !stale && !stopNow && applyOwnWorkout(profile.id, payload, getAppNow(profile.id).toISOString(), id => [...activeSession.logs.filter(l => (l.exercise_id ?? getExerciseId(l.exercise_name)) === id).map(l => l.set_number), ...planSets(id)])
      // "INSTEAD OF TOMORROW'S <session>" (Builder E15): the plan's session on that day is swapped for this workout through
      // the "I'm doing X instead" road (marks the day, the plan itself untouched); a swap that does not save takes the
      // workout back off, so he is never left with both and told one.
      // A DAY ALREADY HOLDING A SWAP OF HIS IS SKIPPED AND SAID, never written over (the lead's second review, N9). A day
      // that cannot be read is a failed swap: nothing is half written.
      const keptSwaps: string[] = []
      // BY ITS ID, NEVER ITS NAME (H7, 19 Dec 2026): a day already swapped is free only when this phone marked it for THIS
      // workout, so two designs of one name never write over each other's day.
      const marksNow = readDesignerSwaps(profile.id)
      const swapFree = async (date: string, dayName: string): Promise<boolean | 'failed'> => {
        const on = await readSwappedFor(profile.id ?? '', date)
        if (on === 'failed') return 'failed'
        if (on && marksNow.find(m => m.date === date)?.workoutId !== payload.id) { keptSwaps.push(dayName); return false }
        return true
      }
      const oneFree = ok && editedScope === 'instead' && payload.replaces ? await swapFree(payload.replaces.date, payload.replaces.dayName) : false
      const swap: SwapForActivityPayload | null = ok && editedScope === 'instead' && payload.replaces && oneFree === true
        ? { date: payload.replaces.date, dayName: payload.replaces.dayName, activityName: payload.name, sessionFocus: payload.replaces.focus, durationMinutes: null, intensityRpe: null, activityPlanned: true }
        : null
      const swapped = oneFree === 'failed' ? false : swap ? (await executeSwapForActivity(profile, swap)).receipt.failed.length === 0 : true
      // A REPEATING ONE, "INSTEAD": every day it lands on that holds a plan session is swapped the same way, all or none
      // (a swap that does not save puts back the ones before it and the workout, so he is never left with half).
      const swapsAll: SwapForActivityPayload[] = ok && swapped && editedScope === 'instead' && payload.replacesAll
        ? payload.replacesAll.map(r => ({ date: r.date, dayName: r.dayName, activityName: payload.name, sessionFocus: r.focus, durationMinutes: null, intensityRpe: null, activityPlanned: true }))
        : []
      const doneAll: SwapForActivityPayload[] = []
      let allSwapped = true
      for (const sw of swapsAll) {
        const free = await swapFree(sw.date, sw.dayName)
        if (free === false) continue
        if (free === true && (await executeSwapForActivity(profile, sw)).receipt.failed.length === 0) doneAll.push(sw)
        else { allSwapped = false; break }
      }
      // BOTH ON ONE DAY: the later day it came from rests, or it would be owed twice (its mark goes with Undo).
      if (ok && payload.restOn) allSwapped = await setDeliberateRest(profile.id, payload.restOn, true)
      // EACH MARK IS KEPT WITH THE SESSION IT STOOD IN FOR, so a later rebuild that moves the plan clears it (designer-swaps.ts).
      if (allSwapped && swapped) recordDesignerSwaps(profile.id, [...(swap ? [swap] : []), ...doneAll].map(sw => ({ date: sw.date, activity: sw.activityName, focus: sw.sessionFocus ?? '', workoutId: payload.id })))
      // THE ROLLBACK IS CHECKED (the lead's review, M9): "nothing was saved" only when every put-back went through; else
      // the receipt says what is still there, so he can take it off himself.
      const stillSwapped: string[] = []
      if (!allSwapped) for (const sw of doneAll) if (!(await undoSwapForActivity(profile.id, sw))) stillSwapped.push(sw.dayName)
      const workoutKept = ok && (!swapped || !allSwapped) ? !undoOwnWorkout(profile.id, payload, getAppNow(profile.id).toISOString()).ok : false
      const leftOver = [...(workoutKept ? [`${payload.name} is still in your workouts`] : []), ...(stillSwapped.length > 0 ? [`${stillSwapped.join(' and ')} ${stillSwapped.length === 1 ? 'is' : 'are'} still swapped`] : [])]
      const circuit = payload.circuit && payload.date ? { name: payload.name, date: payload.date, ...payload.circuit } : null
      // A ROLLED-BACK APPLY IS NOT DONE (the lead's second review, N9): no done title, no Undo, only what is left over.
      const landedAll = ok && swapped && allSwapped
      receipt = landedAll ? { ...(swap ? { insteadOf: swap } : {}), ...(doneAll.length > 0 ? { insteadOfAll: doneAll } : {}), ...(circuit ? { circuit } : {}), landed: [payload.mode === 'start' ? `${payload.name}: started, on Exercise` : swap ? `${swap.dayName}: ${payload.name} instead of ${swap.sessionFocus}` : `${payload.name}: saved${payload.date ? `, on ${payload.date === activeSession.date ? 'today' : dayNameOf(payload.date)}` : ''}`, ...(keptSwaps.length > 0 ? [`Kept: ${DESIGNER_WORDS.repeatSwapKept(keptSwaps)}`] : []), ...leftOffNow.map(t => `Left off: ${t}`)], failed: [] } : { landed: [], failed: [{ op: 'propose_own_workout', error: stale ? (allowed && allowed.dates.length === 0 ? `none of its days are left: ${leftOffNow.join(' ')}` : 'that was set up for yesterday; ask me again for today') : stopNow ?? (ok ? `couldn't swap ${swap?.dayName ?? (swapsAll.find(sw => !doneAll.includes(sw))?.dayName ?? 'that day')}; ${leftOver.length === 0 ? 'nothing was saved' : `and I couldn't take it all back: ${leftOver.join(', and ')}`}` : "it didn't save on this phone") }] }
      title = landedAll ? RECEIPTS['propose_own_workout'].done : RECEIPTS['propose_own_workout'].failed
      rows = landedAll ? receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } }) : []
      undoToken = landedAll ? row.id : undefined
      if (ok) onLogsUpdated?.()
    } else if (row.kind === 'propose_train_today') {
      // THE REST DAY CARD'S OWN "TRAIN ANYWAY": the same store, so Exercise shows the session at once.
      const payload = row.payload as unknown as TrainTodayPayload
      writeBorrowedDay(profile.id, payload.date, payload.day)
      const ok = readBorrowedDay(profile.id, payload.date) === payload.day
      receipt = ok ? { landed: [`Today: ${payload.day}'s ${payload.focus}`], failed: [] } : { landed: [], failed: [{ op: 'propose_train_today', error: "it didn't save on this phone" }] }
      title = ok ? RECEIPTS['propose_train_today'].done : RECEIPTS['propose_train_today'].failed
      rows = ok ? [{ label: `${payload.day}'s ${payload.focus}`, detail: '' }] : []
      undoToken = ok ? row.id : undefined
      if (ok) onLogsUpdated?.()
    } else if (row.kind === 'propose_rest_day') {
      const payload = row.payload as unknown as RestDayPayload
      const result = await executeRestDay(profile, payload)
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_rest_day'].done : RECEIPTS['propose_rest_day'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
      // No mesocycle write and no pre_image: this marks a DAY, it does not
      // touch the plan, so there is nothing to restore beyond clearing the
      // flag — which is exactly what undoRestDay does.
      onLogsUpdated?.()
    } else if (row.kind === 'propose_weigh_in') {
      // Her yes to "is 62 kg right?". Written by the weigh-in box's own
      // function, then the same refresh a weigh-in from the box triggers —
      // which is where the calorie target is held or moved (the hold is
      // re-derived from the weigh-ins, nutrition-targets.ts).
      const payload = row.payload as unknown as WeighInPayload
      const result = await executeWeighIn(profile.id, payload)
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_weigh_in'].done : RECEIPTS['propose_weigh_in'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      if (ok) {
        const logged = await onWeightLogged?.()
        const correctedStartKg = logged ? logged.correctedStartKg : undefined
        if (correctedStartKg != null) rows.push({ label: 'Calorie target', detail: weighInCorrectionReceiptDetail(correctedStartKg) })
        else {
          const held = (await getWeighInPicture(profile.id)).heldLatest
          if (held && held.date === payload.date) rows.push({ label: 'Calorie target', detail: WEIGH_IN_RECEIPT_HOLD_DETAIL })
        }
      }
    } else if (row.kind === 'propose_session_activity_swap') {
      const payload = row.payload as unknown as SwapForActivityPayload
      const result = await executeSwapForActivity(profile, payload)
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_session_activity_swap'].done : RECEIPTS['propose_session_activity_swap'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
      // Marks a DAY, like the rest-day arm beside it — no mesocycle write and
      // no pre_image, because the plan itself is untouched.
      onLogsUpdated?.()
    } else if (row.kind === 'propose_exercise_add') {
      // THE BUTTON SHE TAPPED IS THE SCOPE (29 Oct 2026): "Rest of block" applied today only, from the offer's own scope.
      const addPayload = { ...(row.payload as unknown as ExerciseAddPayload), ...(editedScope === 'permanent' || editedScope === 'today' ? { scope: editedScope as SwapScope } : {}) }
      appliedScope = addPayload.scope
      const result = await onLatestPlan(profile.id, mesocycle, mesocycle => executeExerciseAdd(poolProfile, mesocycle, addPayload, exerciseExclusions, editReachesUntil(addPayload.scope, addPayload.weekNumber), planCreatedAt ?? profile.created_at))
      receipt = sayReceipt(result.receipt, row.payload as unknown as ExerciseAddPayload)
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_exercise_add'].done : RECEIPTS['propose_exercise_add'].failed
      rows = ok ? receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } }) : []
      undoToken = ok ? row.id : undefined
      if (ok) onMesocycleUpdated(result.mesocycle)
    } else if (row.kind === 'propose_exercise_ban') {
      // The live ban list is passed in, not read off the profile — the same
      // reason the add path does it: this surface holds the fresh one.
      const result = await executeExerciseBan(poolProfile, mesocycle, row.payload as unknown as ExerciseBanPayload, exerciseExclusions, planCreatedAt)
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_exercise_ban'].done : RECEIPTS['propose_exercise_ban'].failed
      rows = receipt.landed.map(line => ({ label: line, detail: '' }))
      undoToken = undefined // A ban is a preference, not a session edit — taken back in Profile, not here.
      if (ok) {
        onMesocycleUpdated(await planAsSaved(profile.id, result, mesocycle))
        // The fact row is what makes it stick across regenerations, so the
        // memory the coach reads has to be refreshed or it will offer the
        // banned exercise back on the next swap.
        await onMemoryChanged?.()
      }
    } else if (row.kind === 'propose_exercise_remove' || row.kind === 'propose_exercise_reorder') {
      const isRemove = row.kind === 'propose_exercise_remove'
      const tapped = editedScope === 'permanent' || editedScope === 'today' ? { scope: editedScope as SwapScope } : {}
      const editPayload = { ...(row.payload as unknown as ExerciseRemovePayload & ExerciseReorderPayload), ...tapped }
      appliedScope = editPayload.scope
      // A SESSION HE ADDED, WITH SETS LOGGED (his ruling 5 Dec 2026): its sets go first, through Session history's own
      // delete, then the session comes off the day; what was deleted rides on the receipt for Undo.
      const whole = isRemove ? (editPayload as ExerciseRemovePayload).wholeAddedSession : undefined
      let deletedLogs: import('@/lib/session-delete').DeletedSession | null = null
      let logsRefusal: string | null = null
      if (whole && (whole.working ?? 0) > 0 && profile.id) {
        const { findLoggedSessionOn, deleteLoggedSession } = await import('@/lib/session-delete')
        const found = await findLoggedSessionOn(profile.id, whole.date).catch(() => 'unreadable' as const)
        if (found === 'unreadable') logsRefusal = "Couldn't reach the server. Nothing was deleted."
        else if (found) {
          const r = await deleteLoggedSession(profile.id, found.id).catch(() => ({ ok: false as const, reason: "Couldn't reach the server. Nothing was deleted." }))
          if (r.ok) deletedLogs = r.deleted
          else logsRefusal = r.reason
        }
      }
      const result = logsRefusal
        ? { mesocycle, preImage: mesocycle, receipt: { landed: [], failed: [{ op: 'propose_exercise_remove', error: logsRefusal }] } }
        : isRemove
          ? await onLatestPlan(profile.id, mesocycle, plan => executeExerciseRemove(profile, plan, { ...editPayload as ExerciseRemovePayload, exIndex: rowNow(mesocycle, plan, editPayload.weekNumber, editPayload.dayName, (editPayload as ExerciseRemovePayload).exIndex) }))
          : await onLatestPlan(profile.id, mesocycle, mesocycle => executeExerciseReorder(profile, mesocycle, editPayload as ExerciseReorderPayload))
      receipt = { ...sayReceipt(result.receipt, row.payload as unknown as ExerciseRemovePayload), ...(deletedLogs ? { deletedSession: deletedLogs } : {}) }
      if (deletedLogs) onLogsUpdated?.()
      const ok = receipt.failed.length === 0
      title = ok
        ? (isRemove ? RECEIPTS['propose_exercise_remove'].done : RECEIPTS['propose_exercise_reorder'].done)
        : (isRemove ? RECEIPTS['propose_exercise_remove'].failed : RECEIPTS['propose_exercise_reorder'].failed)
      rows = ok ? receipt.landed.map(line => { const [label, ...rest] = line.split(': '); return { label, detail: rest.join(': ') } }) : []
      undoToken = ok ? row.id : undefined
      if (ok) onMesocycleUpdated(result.mesocycle)
    } else if (row.kind === 'propose_session_delete') {
      // SESSION HISTORY'S OWN DELETE (session-delete.ts): one road for the screen and the coach. What it took rides on
      // the receipt, so Undo writes back exactly that, after a reload too.
      const payload = row.payload as unknown as SessionDeletePayload
      const { deleteLoggedSession } = await import('@/lib/session-delete')
      const r = await deleteLoggedSession(profile.id, payload.sessionId).catch(() => ({ ok: false as const, reason: "Couldn't reach the server. Nothing was deleted." }))
      // A DELETE THAT FAILED PART-WAY keeps what it took (Builder A, `partial`), so the card keeps an Undo that finishes
      // putting it back, the screen's own rule.
      const partial = !r.ok && 'partial' in r ? r.partial : undefined
      receipt = r.ok
        ? { landed: [deletedSessionLine(payload.title)], failed: [], deletedSession: r.deleted }
        : { landed: [], failed: [{ op: 'propose_session_delete', error: r.reason }], ...(partial ? { deletedSession: partial } : {}) }
      title = r.ok ? RECEIPTS['propose_session_delete'].done : RECEIPTS['propose_session_delete'].failed
      // The count of what WAS deleted (the lead's review of round 6, MUST 3), never the card's.
      rows = r.ok ? [{ label: `${payload.title}'s session`, detail: `${r.deleted.working} set${r.deleted.working === 1 ? '' : 's'}` }] : []
      undoToken = r.ok || partial ? row.id : undefined
      if (r.ok || partial) onLogsUpdated?.()
    } else if (row.kind === 'propose_log_remove') {
      // THE SCREENS' OWN TAKE-OFFS: the meal row's circle voids its events (voidMealEvents), the water entry's delete
      // removes its row (deleteLog). Both stores notify their screens.
      const { LOG_REMOVE_WORDS } = await import('@/lib/log-remove-chat')
      const p = row.payload as { what: 'meal' | 'water'; line: string; events?: { clientId: string }[]; row?: Record<string, unknown>; rows?: Record<string, unknown>[] }
      let ok = false
      try {
        if (p.what === 'meal') {
          const { voidMealEvents } = await import('@/lib/meal-store')
          ok = await voidMealEvents((p.events ?? []).map(e => e.clientId))
        } else {
          const { deleteLog } = await import('@/lib/water-store')
          // "The last 3 waters" is three entries off, each the one the card named (an older card carries `row` alone).
          for (const r of (p.rows && p.rows.length > 0 ? p.rows : [p.row])) deleteLog(r as unknown as import('@/lib/water-store').WaterLogRow)
          ok = true
        }
      } catch (err) { console.error('chat: the log did not come off', err) }
      if (ok) { bumpOwnWrites(); onLogsUpdated?.() }
      receipt = ok ? { landed: [p.line], failed: [] } : { landed: [], failed: [{ op: 'propose_log_remove', error: LOG_REMOVE_WORDS.failed }] }
      title = ok ? RECEIPTS['propose_log_remove'].done : RECEIPTS['propose_log_remove'].failed
      rows = ok ? [{ label: LOG_REMOVE_WORDS.done(p.line), detail: '' }] : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_set_delete') {
      // THE GRID'S OWN DELETE (SetGrid's handleDeleteSet calls the same deleteSet with the row's own kind), then the same
      // refresh, so every screen reading today's sets follows. Only while the set is still on today's log.
      const { SET_DELETE_WORDS } = await import('@/lib/set-delete-chat')
      const p = row.payload as { date: string; key: { exerciseId: string; setNumber: number; isWarmup: boolean; dropIndex: number }; line: string }
      const still = p.date === activeSession.date && activeSession.logs.some(l => (l.exercise_id ?? '') === p.key.exerciseId && l.set_number === p.key.setNumber && !!l.is_warmup === p.key.isWarmup && (l.drop_index ?? 0) === p.key.dropIndex)
      let ok = false
      if (still && profile.id && p.key.exerciseId) {
        try {
          activeSession.deleteSet({ userId: profile.id, date: p.date, ...p.key })
          if (isOwnNumber(p.key.setNumber)) tickOwnRecord(profile.id, p.date, p.key.exerciseId, p.key.setNumber, false)
          // AS THE GRID'S DELETE DOES (the lead's review, 5 Dec 2026): the rest under that set waited for the next one,
          // and with the set gone there is nothing to wait for.
          const { restBelongsToSet } = await import('@/components/exercise/InlineRest')
          const name = String((row.payload as { row?: { exercise_name?: string } }).row?.exercise_name ?? '')
          if (!p.key.isWarmup && p.key.dropIndex === 0 && restBelongsToSet({ restEndsAt: activeSession.restEndsAt, restLabel: activeSession.restLabel, restTargetSetNumber: activeSession.restTargetSetNumber }, name, p.key.setNumber)) activeSession.dismissRest()
          activeSession.refresh(); ok = true
        } catch (err) { console.error('chat: the set did not delete', err) }
      }
      receipt = ok ? { landed: [p.line], failed: [] } : { landed: [], failed: [{ op: 'propose_set_delete', error: SET_DELETE_WORDS.failed }] }
      title = ok ? RECEIPTS['propose_set_delete'].done : RECEIPTS['propose_set_delete'].failed
      rows = ok ? [{ label: SET_DELETE_WORDS.done(p.line), detail: '' }] : []
      undoToken = ok ? row.id : undefined
    } else if (row.kind === 'propose_cardio_remove') {
      // THE ROW'S OWN REMOVE (CardioSetRow): one road for the screen and the coach.
      const payload = row.payload as unknown as CardioRemovePayload
      const ok = await removeCardioLog(payload.log).catch(() => false)
      receipt = ok ? { landed: [payload.line], failed: [] } : { landed: [], failed: [{ op: 'propose_cardio_remove', error: "it didn't come off" }] }
      title = ok ? RECEIPTS['propose_cardio_remove'].done : RECEIPTS['propose_cardio_remove'].failed
      rows = ok ? [{ label: payload.line, detail: payload.dayWord === 'today' ? 'Today' : payload.dayWord }] : []
      undoToken = ok ? row.id : undefined
      if (ok) onLogsUpdated?.()
    } else if (row.kind === 'propose_missed_session') {
      const payload = row.payload as unknown as MissedSessionPayload
      const result = await executeMissedSession(profile, payload)
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_missed_session'].done : RECEIPTS['propose_missed_session'].failed
      rows = ok ? receipt.landed.map(line => { const [label, detail] = line.split(': '); return { label, detail } }) : []
      undoToken = ok ? row.id : undefined
      // Marks a DAY, touches no plan — same shape as the rest day above, so
      // undo is clearing one flag and nothing needs restoring.
      onLogsUpdated?.()
    } else if (row.kind === 'propose_session_move') {
      const payload = row.payload as unknown as SessionMovePayload
      const result = await executeSessionMove(profile, payload)
      receipt = result.receipt
      const ok = receipt.failed.length === 0
      title = ok ? RECEIPTS['propose_session_move'].done : RECEIPTS['propose_session_move'].failed
      // The first line is the move (labelled by where it went); any further
      // line is the passenger activity, which belongs to the day it LEFT.
      rows = ok ? receipt.landed.map((line, i) => ({ label: i === 0 ? payload.toDayName : payload.fromDayName, detail: line })) : []
      undoToken = ok ? row.id : undefined
      // Same shape as the rest day above: this marks a DAY, it does not touch
      // the plan, so undo is clearing one column and nothing needs restoring.
      onLogsUpdated?.()
    } else if (APPEND_PROPOSAL_KINDS.has(row.kind)) {
      // Structural fix: the confirm side of buildIntentProposal — reuses
      // the SAME resolveAndSaveMemory/Grocery/Water functions the direct
      // (successfully-classified) path already calls, so this is not a
      // second write path, just a deferred call to the existing one.
      const payload = row.payload as unknown as { tool: string; rawArgs: Record<string, unknown> }
      const intent = { tool: payload.tool, rawArgs: payload.rawArgs }
      // EVERY KIND NAMED, NO UNGUARDED DEFAULT. This chain used to end in a
      // bare `: resolveAndSaveWater(...)`, which was fine while water was the
      // only remaining member and a trapdoor the moment it was not: adding
      // log_steps to APPEND_PROPOSAL_KINDS without touching this line would
      // have logged WATER when the user confirmed a steps card. Caught before
      // it shipped; the gate now pins the routing per kind.
      // A SAVE THAT THROWS SAYS SO (7 Nov 2026): a goal the table refused used
      // to escape here unseen, so Apply looked dead and the row sat claimed.
      let saveResult: { text: string; receipt?: ChatReceiptView } | null = null
      try {
      saveResult = row.kind === 'record_fact' || row.kind === 'record_goal'
        ? await resolveAndSaveMemory(intent as Parameters<typeof resolveAndSaveMemory>[0])
        : row.kind === 'add_to_grocery_list' || row.kind === 'check_off_grocery_item' || row.kind === 'add_day_to_grocery_list' || row.kind === 'remove_from_grocery_list'
        ? await resolveAndSaveGrocery(intent as Parameters<typeof resolveAndSaveGrocery>[0])
        : row.kind === 'log_steps'
        ? await resolveAndSaveSteps(intent as Parameters<typeof resolveAndSaveSteps>[0])
        : row.kind === 'log_water'
        ? await resolveAndSaveWater(intent as Parameters<typeof resolveAndSaveWater>[0])
        : (() => { throw new Error(`No resolver wired for append proposal kind: ${row.kind}`) })()
      } catch (err) {
        console.error('append proposal: the save threw', row.kind, err)
      }

      if (!saveResult) {
        receipt = { landed: [], failed: [{ op: row.kind, error: "the save didn't go through, so try again in a moment" }] }
        title = "Couldn't save that"
        rows = []
      } else if (saveResult.receipt) {
        richReceipt = saveResult.receipt
        title = saveResult.receipt.title
        rows = saveResult.receipt.rows.map(r => ({ label: r.label, detail: r.detail }))
        undoToken = saveResult.receipt.undoToken
        receipt = { landed: [saveResult.receipt.title], failed: [] }
      } else {
        // resolveAndSaveMemory/Grocery/Water can still ask a clarifying
        // question (e.g. an unresolved exercise target) instead of writing
        // — the row is already claimed, so it resolves as a soft failure
        // with that question surfaced, rather than silently vanishing.
        // ...and the question is the COACH's next message, said once, never a
        // "Note" row repeated in red beneath it (7 Nov 2026).
        receipt = { landed: [], failed: [{ op: row.kind, error: 'it needs one more answer first' }] }
        title = 'Not saved yet'
        rows = []
        if (saveResult.text) followUp = { text: saveResult.text, chips: [] }
      }
    } else {
      receipt = { landed: [], failed: [{ op: row.kind, error: 'Not available yet' }] }
      title = "Couldn't apply that"
    }

    const status: 'done' | 'partial' | 'failed' = receipt.failed.length === 0 ? 'done' : (receipt.landed.length > 0 ? 'partial' : 'failed')
    // WHAT THE PLAN READ ONCE THIS LANDED, for any card whose Undo restores plan weeks: read back from the store, the
    // same way Undo reads it, so a later change to those weeks can be told from this one (offer-still-holds.ts).
    let planAfter: Record<string, string> | undefined
    if (row.pre_image && status !== 'failed' && profile.id) {
      // Read twice before giving up (the lead's review, (b)): with no record, the Undo is refused rather than written blind.
      const stored = await restoreMesocycle(profile.id).catch(() => null) ?? await restoreMesocycle(profile.id).catch(() => null)
      if (stored) planAfter = fingerprintWeeks(stored.weeks)
    }
    receipt = { ...receipt, ...(appliedScope ? { scope: appliedScope } : {}), ...(planAfter ? { planAfter } : {}) }
    await resolvePendingAction(row.id, status, receipt)

    // A SAVE THAT DID NOT GO THROUGH LEAVES THE OFFER ON THE TABLE (chat walk C4, 19 Nov 2026). The tap was answered
    // with "Nothing was applied" and the offer's buttons were gone, so the only way back was to ask the coach all over
    // again. When nothing landed and every failure is the write itself, nothing has changed and the offer is as good
    // as it was: the same offer is opened again under the same words, with the line that says why the tap did
    // nothing. Anything else (a refusal, a part-saved change) keeps its receipt, because a second tap would not help.
    // ...AND ONLY WHEN THE SAVED PLAN READS AS IT DID BEFORE THE TAP: a rest-of-block change is several writes, and
    // one that half saved is not "nothing changed". Read back from the store, never assumed.
    const planUntouched = async (): Promise<boolean> => {
      if (!Array.isArray(row.pre_image) || !profile.id) return false
      return planReadsAsBefore(row.pre_image as MesocycleWeek[], (await restoreMesocycle(profile.id).catch(() => null))?.weeks ?? null)
    }
    if (offerSurvivesFailedSave(row.kind, receipt) && await planUntouched()) {
      const again = await createPendingAction({
        profileId: profile.id, messageId: row.message_id, actionClass: row.action_class, kind: row.kind, scopeKey: row.scope_key,
        preconditions: row.preconditions, payload: row.payload, preImage: row.pre_image ?? undefined, diff: row.diff,
      }).catch(err => { console.error('re-offer after a failed save: could not open it again', err); return null })
      if (again) {
        setMessages(prev => prev.map((m, i) => i === msgIndex
          ? { ...m, pendingAction: { id: again.id, kind: again.kind, status: again.status, diff: again.diff, expiresAt: again.expires_at, notice: OFFER_UNREACHABLE } }
          : m))
        return
      }
    }

    setMessages(prev => prev.map((m, i) => i === msgIndex
      // THE CARD'S VIEW GOES, SO ITS OUTCOME IS WRITTEN DOWN FIRST. The turn's
      // text is still "Want me to …?"; without this the history sent to the
      // coach showed an applied change as a question nobody had answered
      // (found by verify:moved-edit §10, not by reading).
      // ...AND THE QUESTION STOPS ASKING (6 Dec 2026): an applied card's bubble no longer shows "Want me to...?" above its
      // receipt; any answer written above the offer stays. Only an applied change: a failed one keeps its words.
      ? { ...m, pendingAction: undefined, outcome: outcomeOfCard(status, false), receipt: richReceipt ?? { kind: row.kind as ChatReceiptView['kind'], title, rows, status, result: receipt, undoToken, resolvedAt: new Date().toISOString() },
          ...(status !== 'failed' && m.pendingAction ? { shownContent: withoutOfferWords(m.content, describeProposalClientSide(m.pendingAction)) } : {}) }
      : m
    ))
    if (followUp) {
      // Saved first, as the coach's own nudges are: a question that vanished on the next reload would be one she
      // could never answer.
      const ask = followUp
      const { data, error } = await supabase
        .from('chat_messages')
        .insert({ profile_id: profile.id, role: 'assistant', content: ask.text, status: 'complete' })
        .select('id')
        .maybeSingle()
      if (!error && data?.id) {
        setMessages(prev => [...prev, { id: data.id as string, role: 'assistant', content: ask.text, status: 'complete', quickReplies: ask.chips }])
        setQuickRepliesDismissed(false)
      } else console.error('ease-off question: not saved, so not shown', error)
    }
  }

  const handleRejectProposal = async (msgIndex: number) => {
    const msg = messages[msgIndex]
    if (!msg.pendingAction) return
    // "NOT NOW" ON THE READINESS CARD IS HIS ANSWER FOR TODAY (the lead's review, item 7): kept like the screen's "Train as
    // planned", so a later turn never rebuilds the card from this morning's taps.
    if (msg.pendingAction.kind === 'propose_readiness_lighter') readiness?.decline()
    // "NOT NOW" ON A BLOCK CARD IS "MOVE ON" ON EXERCISE (22 Dec 2026): the one controller remembers it, so the screen
    // does not make the offer he has just turned down. The key is the card's own, off its row.
    if (msg.pendingAction.kind === 'propose_block_decision') {
      const key = await getPendingAction(msg.pendingAction.id).then(r => r?.payload?.key).catch(() => null)
      if (typeof key === 'string') smartBlocks?.decline(key)
    }
    await declinePendingAction(msg.pendingAction.id)
    setMessages(prev => prev.map((m, i) =>
      i === msgIndex && m.pendingAction ? { ...m, pendingAction: { ...m.pendingAction, status: 'declined' } } : m
    ))
  }

  /**
   * VISION-ARCHITECTURE.md §2.5 — three undo shapes behind one handler:
   * NL-logged sets reuse deleteSet directly (undoToken is a JSON-encoded
   * natural-key list, never leaves the browser); the two swap kinds
   * re-fetch the pending_actions row fresh (undoToken is its id — never
   * trusts anything cached on the message) so undo always restores from
   * the DB's own record of what happened. All three are only offered for
   * the 10-minute post-confirm window.
   */
  type UndoOutcome = 'done' | 'handled' | { refused: string; keep: boolean } | { doneNote: string }
  // EVERY WAY OUT SAYS HOW IT ENDED (run 7, 15 Oct 2026, M53): an old card's Undo was tapped, the ten minutes had
  // passed, and the handler returned with nothing on screen, so the card went on reading "Rescheduled". The core
  // now answers 'done', 'handled' (it wrote its own card) or a refusal, and the wrapper below puts it on the card.
  const undoReceiptCore = async (msgIndex: number): Promise<UndoOutcome> => {
    const msg = messages[msgIndex]
    const receipt = msg.receipt
    if (!receipt?.undoToken || !profile.id) return 'handled'

    if (receipt.kind === 'log_workout') {
      if (!isWithinUndoWindow(receipt.resolvedAt ?? null)) return { refused: RECEIPTS_UNDONE.tooLate, keep: false }
      // TWO SHAPES, ON PURPOSE. Receipts written before 5 Sep 2026 carry a
      // bare array of keys; current ones carry { logged, replaced }. Chat
      // history is persisted, so a receipt from the old shape can still be
      // inside its 10-minute window on the deploy that changes it — and an
      // undo that throws leaves the sets in place while the button reports
      // nothing at all. Read both, and treat an unparseable token as "no undo
      // available" rather than as an exception on a tap.
      let keys: { exerciseId: string; setNumber: number; isWarmup?: boolean; dropIndex?: number }[] = []
      let replaced: ReplacedSetPreImage[] = []
      let cardio: string[] = []
      let own: OwnRecordChange[] = []
      // A PAST DAY'S LOG (28 Nov 2026): its own token, taken back on THAT day, never today's.
      try {
        const past = (JSON.parse(receipt.undoToken) as { past?: PastDayLogToken }).past
        if (past) {
          const back = await undoPastDayLog(profile.id, past, { deleteSet: activeSession.deleteSet, deleteCardioLog })
          activeSession.refresh()
          onLogsUpdated?.()
          // PARTIAL IS SAID AS PARTIAL (SHOULD 4): the sets are off; only the day's mark could not be put back.
          if (!back.ok) return { refused: back.partial ? "Those sets are off your log, but that day still shows as done. Mark it missed or a rest day from its menu if it wasn't." : RECEIPTS_UNDONE.failed, keep: !back.partial }
          return 'done'
        }
        const one = (JSON.parse(receipt.undoToken) as { pastSet?: { date: string; exerciseId: string; setNumber: number; reps: number; own?: OwnRecordChange | null } }).pastSet
        if (one) {
          const back = await setPastSet(profile.id, one.date, one.exerciseId, one.setNumber, { reps_completed: one.reps }).catch(() => false)
          if (back && one.own) undoOwnRecord(profile.id, one.own)
          onLogsUpdated?.()
          return back ? 'done' : { refused: RECEIPTS_UNDONE.failed, keep: true }
        }
      } catch { /* not this shape: read below */ }
      try {
        const token = JSON.parse(receipt.undoToken) as
          | { exerciseId: string; setNumber: number }[]
          | { logged?: { exerciseId: string; setNumber: number; isWarmup?: boolean; dropIndex?: number }[]; replaced?: ReplacedSetPreImage[]; cardio?: string[]; own?: OwnRecordChange[] }
        if (Array.isArray(token)) keys = token
        else { keys = token.logged ?? []; replaced = token.replaced ?? []; cardio = token.cardio ?? []; own = token.own ?? [] }
      } catch (err) {
        console.error('Undoing a chat workout log failed to read its own token:', err)
        return { refused: RECEIPTS_UNDONE.cannot, keep: false }
      }
      // DELETE FIRST, THEN RESTORE — never the reverse. A correction usually
      // reuses the same set numbers it freed (that is the whole point of
      // clearing them), so restoring first and deleting second would delete
      // the sets just put back.
      for (const key of keys) {
        // FALSE, AND IT IS A FACT ABOUT THIS PATH RATHER THAN A DEFAULT: an
        // undo token only ever names sets the COACH logged, and the coach's
        // writer hard-codes is_warmup false (chat-gemini/index.ts). If it ever
        // gains a way to log a build-up, the token has to carry the kind and
        // this line has to read it — the type now forces that conversation.
        // A MOVE'S KEYS CARRY THEIR KIND (24 Nov 2026, move-logged-sets.ts): a moved build-up row or drop is deleted as
        // itself. Every other token's keys are working sets and read as before.
        activeSession.deleteSet({ userId: profile.id, date: activeSession.date, exerciseId: key.exerciseId, setNumber: key.setNumber, isWarmup: key.isWarmup ?? false, dropIndex: key.dropIndex ?? 0 })
      }
      for (const pre of replaced) activeSession.logSet(pre)
      for (const c of [...own].reverse()) undoOwnRecord(profile.id, c)
      // The walk goes too. The store's own undo window is the receipt's ten
      // minutes, so inside it the delete can always be honoured; a network
      // error on a synced row is logged and the rest of the undo still runs,
      // the same as the set deletes above.
      for (const clientId of cardio) {
        try { await deleteCardioLog(clientId) } catch (err) { console.error('Undoing a chat-logged cardio entry failed:', err) }
      }
      // deleteSet is the raw store function (unlike logSet, which already
      // calls refresh() after writing) — without this, the Exercise tab's
      // dot ladder, TodayPanel progress, dock chip, and dashboard aggregate
      // (all read from activeSession.logs) keep showing the "undone" sets
      // until an unrelated reload, even though the DB row is really gone.
      activeSession.refresh()
      onLogsUpdated?.()
    } else if (receipt.kind === 'memory_fact_saved' || receipt.kind === 'memory_goal_saved' || receipt.kind === 'memory_context_fact_saved') {
      // Memory rows are never claimed through pending_actions (§1 Part 2's
      // rows are append-only observations, not plan mutations) — undoToken
      // is the row's own id, and undo is a direct retire (soft delete,
      // same append-only-with-a-reverse convention meal_events.voided_at
      // uses), gated by the same 10-minute window every receipt honors.
      if (!isWithinUndoWindow(receipt.resolvedAt ?? null)) return { refused: RECEIPTS_UNDONE.tooLate, keep: false }
      if (receipt.kind === 'memory_fact_saved') await retireFact(receipt.undoToken)
      else if (receipt.kind === 'memory_context_fact_saved') await retireContextFact(receipt.undoToken)
      else await abandonGoal(receipt.undoToken)
      await onMemoryChanged()
    } else if (receipt.kind === 'grocery_day_added') {
      // The strip's own undo: the list recomputed without that day, so an
      // ingredient another day needs keeps that day's amount.
      if (!isWithinUndoWindow(receipt.resolvedAt ?? null)) return { refused: RECEIPTS_UNDONE.tooLate, keep: false }
      if (!receipt.undoToken || !onRemoveMealDayFromGrocery) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
      const removed = await onRemoveMealDayFromGrocery(receipt.undoToken)
      await onGroceryChanged?.()
      if (!removed) return { refused: RECEIPTS_UNDONE.failed, keep: true } // leave the Undo button so the user can retry
    } else if (receipt.kind === 'grocery_item_removed') {
      // Puts back exactly the rows the chat took off (their own ids, amounts and ticks).
      if (!isWithinUndoWindow(receipt.resolvedAt ?? null)) return { refused: RECEIPTS_UNDONE.tooLate, keep: false }
      let rows: GroceryItemRow[]
      try { rows = JSON.parse(receipt.undoToken) } catch { return { refused: RECEIPTS_UNDONE.cannot, keep: false } }
      restoreRowsLocal(rows)
      await onGroceryChanged?.()
    } else if (receipt.kind === 'grocery_item_added') {
      // §5.4/§2.5 — undoToken is a JSON-encoded list of {id, addedQuantity,
      // created} (one per item added this turn), since undoing a merge onto
      // an existing line means subtracting back out, not deleting the row.
      if (!isWithinUndoWindow(receipt.resolvedAt ?? null)) return { refused: RECEIPTS_UNDONE.tooLate, keep: false }
      let entries: { id: string; addedQuantity: number; created: boolean }[]
      try {
        entries = JSON.parse(receipt.undoToken)
      } catch (err) {
        console.error('Undoing a chat grocery add failed to read its own token:', err)
        return { refused: RECEIPTS_UNDONE.cannot, keep: false }
      }
      const current = await getAllGroceryItems(profile.id)
      for (const entry of entries) {
        const row = current.find(i => i.id === entry.id)
        if (row) undoAddLocal(row, entry.addedQuantity, entry.created)
      }
      await onGroceryChanged?.()
    } else if (receipt.kind === 'steps_logged') {
      // RESTORE, NOT DELETE — the opposite of water's undo, and for a reason
      // water's own comment spells out: it has no row to merge onto, this has
      // exactly one per day. Deleting after a 6,240 -> 9,240 correction would
      // throw away the 6,240 the user never touched.
      if (!isWithinUndoWindow(receipt.resolvedAt ?? null)) return { refused: RECEIPTS_UNDONE.tooLate, keep: false }
      if (!receipt.undoToken || !profile.id) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
      try {
        const { date, previous } = JSON.parse(receipt.undoToken) as { date: string; previous: number | null }
        await restoreStepsForDate(profile.id, date, previous)
        await onStepsChanged?.()
        bumpOwnWrites()
      } catch (err) {
        console.error('Undoing a chat steps log failed:', err)
        return { refused: RECEIPTS_UNDONE.failed, keep: true }
      }
    } else if (receipt.kind === 'water_logged') {
      // undoToken is just the row id — a fresh log has nothing to merge
      // onto (unlike grocery's canonical_key coalescing), so undo is
      // always a straight delete. undoLog only reads id/profile_id off
      // its argument, so a minimal object is safe here.
      if (!isWithinUndoWindow(receipt.resolvedAt ?? null)) return { refused: RECEIPTS_UNDONE.tooLate, keep: false }
      undoWaterLog({ id: receipt.undoToken, profile_id: profile.id } as Parameters<typeof undoWaterLog>[0])
      await onWaterChanged?.()
      bumpOwnWrites()
    } else {
      // A read that FAILED keeps the Undo (8 Nov 2026, QA round 3): it was taken for "no such change", so the button
      // went for good on a dead connection. Only a row that is really not there cannot be undone.
      const row = await getPendingAction(receipt.undoToken).catch(() => undefined)
      if (row === undefined) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      if (!row) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
      if (!isWithinUndoWindow(row.resolved_at)) return { refused: RECEIPTS_UNDONE.tooLate, keep: false }
      // PUT BACK ONLY WHAT IS STILL AS THIS CARD LEFT IT (29 Oct 2026). Undo writes whole weeks back, and a later change
      // to them was wiped while its own card still said it had happened. The weeks this undo would write must read
      // as they did when the card landed; a moved or swapped day must still hold this card's move or swap.
      const undoWeeks = Array.isArray(row.pre_image) ? weeksUndoWrites(row.kind, row.payload, row.result?.scope, row.pre_image as MesocycleWeek[]) : null
      if (undoWeeks && profile.id) {
        // NO RECORD OF THE PLAN AFTER APPLY, NO UNCHECKED UNDO (the lead's review, (b)): a whole run of weeks written back
        // blind could wipe a change made since. Said, and the Undo goes.
        if (!row.result?.planAfter) return { refused: UNDO_UNCHECKABLE, keep: false }
        const live = await restoreMesocycle(profile.id).catch(() => null)
        if (!live) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        // A REBUILD'S UNDO THAT STOPPED HALF WAY CAN BE FINISHED (the lead's reviews, (c) then S4): every rebuild card puts
        // its weeks back first and its setting second, so weeks already put back count as fitting, and a retry after the
        // setting failed to save goes through instead of reading as "changed since" (a goal's targets left new, worst).
        const halfDone = REBUILD_UNDO_KINDS.has(row.kind) && Array.isArray(row.pre_image) && weeksAlreadyBack(row.pre_image as MesocycleWeek[], live.weeks, undoWeeks)
        if (!halfDone && !undoStillFits(row.result.planAfter, live.weeks, undoWeeks)) return { refused: RECEIPTS_UNDONE.changedSince, keep: true }
      }
      const dayAsWritten = profile.id ? await dayStillAsWritten(row.kind, row.payload, profile.id) : true
      if (dayAsWritten === null) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      if (dayAsWritten === false) return { refused: RECEIPTS_UNDONE.changedSince, keep: true }
      // CARDIO DAYS: the count too, as the card left it (the re-review, MUST): 3 set on Profile since is left alone.
      const cardioCard = row.kind === 'propose_cardio_days' ? row.payload as unknown as CardioDaysPayload : null
      // The count before is on the card's preconditions; a card without it cannot be put back to a known count.
      const cardioBefore = (row.preconditions as { before?: number } | null)?.before
      if (cardioCard && typeof cardioBefore !== 'number') return { refused: RECEIPTS_UNDONE.cannot, keep: false }
      if (cardioCard && ![cardioCard.cardioDays, cardioBefore].includes(profile.cardio_days_per_week ?? 0)) return { refused: RECEIPTS_UNDONE.changedSince, keep: true }
      // THE TRAINING HE ENJOYS: the picks too, as the card left them (changed on Profile since is left alone).
      const enjoyedCard = row.kind === 'propose_enjoyed_training' ? row.payload as unknown as EnjoyedTrainingPayload : null
      const enjoyedBefore = (row.preconditions as { before?: string[] } | null)?.before
      const pickKey = (xs: readonly string[] | null | undefined) => [...(xs ?? [])].sort().join(',')
      if (enjoyedCard && !Array.isArray(enjoyedBefore)) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
      if (enjoyedCard && ![pickKey(enjoyedCard.picks), pickKey(enjoyedBefore)].includes(pickKey(profile.enjoyed_training))) return { refused: RECEIPTS_UNDONE.changedSince, keep: true }

      if (row.kind === 'propose_exercise_swap') {
        const payload = row.payload as unknown as ExerciseSwapPayload
        const preImage = row.pre_image as MesocycleWeek[] | null
        if (!preImage || !planCreatedAt) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        // THE SCOPE IT WAS APPLIED WITH (the button she tapped), not the one it was offered with: a block-wide swap
        // put back one week.
        await undoExerciseSwap(profile.id, preImage, payload.weekNumber, (row.result?.scope as SwapScope | undefined) ?? payload.scope, planCreatedAt)
        onMesocycleUpdated(preImage)
      } else if (row.kind === 'propose_profile_answer') {
        // PUT BACK ONLY WHILE IT IS STILL WHAT THE CARD SET (changed on Profile since: left alone), through the same save.
        const { PROFILE_ANSWER_WORDS } = await import('@/lib/coach-routes/profile-answer')
        const { updateProfileField } = await import('@/lib/profile-store')
        const p = row.payload as { patch: Partial<UserProfile>; before: Partial<UserProfile>; lead: string; cuisines?: import('@/lib/coach-routes/profile-answer').CuisineChange }
        const col = Object.keys(p.patch)[0] as keyof UserProfile
        let back: Partial<UserProfile> = p.before
        if (p.cuisines) {
          // CUISINES: his change taken back against the list as it is NOW, so one added on Profile since stays.
          const { applyCuisineChange } = await import('@/lib/coach-routes/profile-answer')
          const was = (p.before.favorite_cuisines ?? []) as string[]
          const had = (c: string) => was.some(x => x.toLowerCase() === c.toLowerCase())
          // Take off what the card added that was not there before; put back what it took off that was.
          const reverse = { add: p.cuisines.remove.filter(had), remove: p.cuisines.add.filter(c => !had(c)) }
          back = { favorite_cuisines: applyCuisineChange(profile.favorite_cuisines, reverse) }
        } else if (canonical(profile[col] ?? null) !== canonical(p.patch[col] ?? null)) return { refused: PROFILE_ANSWER_WORDS.undoStale, keep: false }
        try { await updateProfileField(profile.id, back) } catch { return { refused: PROFILE_ANSWER_WORDS.failed, keep: true } }
        const rebuild = onProfileAnswerUndone?.(back, row.id) ?? 'none'
        onProfileChanged(back)
        if (rebuild !== 'none') return { doneNote: PROFILE_ANSWER_WORDS.undone(p.lead, rebuild) }
      } else if (row.kind === 'propose_water_target') {
        // PUT BACK ONLY WHILE IT IS STILL THE ONE THE CARD SET (the meal Undo rule): changed since on Nutrition, left alone.
        const { setWaterTargetMl } = await import('@/lib/water-store')
        const { WATER_TARGET_WORDS } = await import('@/lib/coach-routes/water-target')
        const p = row.payload as Record<string, unknown>
        if ((profile.water_target_ml ?? 2000) !== Number(p.ml)) return { refused: WATER_TARGET_WORDS.undoStale, keep: false }
        try { await setWaterTargetMl(profile.id, Number(p.before)) } catch { return { refused: WATER_TARGET_WORDS.failed, keep: true } }
        onProfileChanged({ water_target_ml: Number(p.before) })
      } else if (row.kind === 'propose_meals_elsewhere' || row.kind === 'propose_freestyle_day' || row.kind === 'propose_macro_split') {
        // ITEM 1's put-backs: each the controller's own, refused when the setting moved since (the controller says so).
        const p = row.payload as Record<string, unknown>
        if (row.kind === 'propose_meals_elsewhere') {
          const shown = p.shown as { slot: MealSlotName; before: unknown; next: unknown }
          const r = mealsElsewhere ? await mealsElsewhere.undo({ slot: shown.slot, before: shown.before as never, after: shown.next as never }) : { ok: false, message: NOT_WIRED }
          // Changed since: the Undo goes. A save that failed keeps it, to try again.
          if (!r.ok) return { refused: r.message, keep: r.message !== MEALS_ELSEWHERE_REFUSALS.undoStale }
        } else if (row.kind === 'propose_freestyle_day') {
          // ONLY WHILE THE DAY IS AS THE CARD LEFT IT (the lead's review MUST 5, the meals-elsewhere controller's rule): a
          // day put back on the plan (or made freestyle) on Nutrition since is left alone and said.
          const { undoFreestyle } = await import('@/lib/coach-routes/freestyle')
          const plan = p.plan as { date: string; want: 'freestyle' | 'plan' }
          const now = await freestyleOnDate(plan.date)
          // A day that can't be read keeps its Undo (the house rule: a failed read is not "changed since").
          if (now === null) return { refused: RECEIPTS_UNDONE.failed, keep: true }
          if (now !== (plan.want === 'freestyle')) return { refused: ROUTE_UNDO_STALE, keep: false }
          const r = freestyle ? await undoFreestyle(freestyle, p.plan as never) : { ok: false, message: NOT_WIRED }
          if (!r.ok) return { refused: r.message, keep: true }
        } else {
          // THE SAME RULE FOR THE SPLIT: only while his split is still the one the card set.
          const set = p.patch as Partial<UserProfile>
          const still = (Object.keys(set) as (keyof UserProfile)[]).every(k => (profile[k] ?? null) === (set[k] ?? null))
          if (!still) return { refused: ROUTE_UNDO_STALE, keep: false }
          if (!onMacroSplitChange || !(await onMacroSplitChange((row.result?.splitBefore ?? p.before) as Partial<UserProfile>))) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        }
      } else if (row.kind === 'propose_exercise_dose') {
        // The weeks it wrote, at the scope he tapped, put back from the plan as it was (the swap's own put-back).
        const payload = row.payload as unknown as ExerciseDosePayload
        const preImage = row.pre_image as MesocycleWeek[] | null
        if (!preImage || !planCreatedAt) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        await undoExerciseSwap(profile.id, preImage, payload.weekNumber, (row.result?.scope as SwapScope | undefined) ?? payload.scope, planCreatedAt)
        onMesocycleUpdated(preImage)
      } else if (row.kind === 'propose_session_kind_today') {
        // THE SAME PUT-BACK THE EXERCISE TAB'S BUTTON USES: the planned day,
        // from the marker the swap stored, and refused once working sets are
        // logged against the new session.
        const payload = row.payload as unknown as SessionKindTodayPayload
        // Today's logged sets hold today's session; a later day's has none logged (fix 8 (5)).
        const working = !payload.date || payload.date === activeSession.date ? activeSession.logs.filter(isPlanSet) : []
        const back = await onLatestPlan(profile.id, mesocycle, plan => undoSessionKindTodayWrite(profile.id!, plan, payload.weekNumber, payload.dayName, working.length, [...new Set(working.map(l => l.exercise_name))], row.pre_image as MesocycleWeek[] | null))
        if (!back.ok) return { refused: back.refusal, keep: false }
        onMesocycleUpdated(back.mesocycle)
      } else if (row.kind === 'propose_block_decision') {
        // THE CONTROLLER'S PUT-BACK, the Exercise card's own (ten minutes, the plan as the change left it, nothing trained
        // on a day it changed); its sentence is the refusal.
        if (!smartBlocks) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        const back = await smartBlocks.undo()
        if (!back.ok) return { refused: back.text, keep: false }
      } else if (row.kind === 'propose_readiness_lighter') {
        // THE CONTROLLER'S PUT-BACK, the Exercise card's own (ten minutes, nothing logged today since).
        if (!readiness) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        const back = await readiness.undo()
        if (!back.ok) return { refused: back.text, keep: false }
      } else if (row.kind === 'propose_plan_update') {
        // THE CONTROLLER'S PUT-BACK, the Exercise line's own: only while the plan is as the update left it and no set
        // has been logged on a day it changed; its sentence is the refusal.
        if (!planUpdate) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        const back = await planUpdate.undo()
        if (!back.ok) return { refused: back.text, keep: false }
      } else if (row.kind === 'propose_session_rebuild') {
        // ONE WEEK, same as shortening: a rebuild is today-only by definition.
        const payload = row.payload as unknown as SessionRebuildPayload
        const preImage = row.pre_image as MesocycleWeek[] | null
        if (!preImage || !planCreatedAt) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        await undoExerciseSwap(profile.id, preImage, payload.weekNumber, 'today', planCreatedAt)
        onMesocycleUpdated(preImage)
      } else if (row.kind === 'propose_session_shorten') {
        // ONE WEEK, not a run. Shortening is today-only by definition, so the
        // undo restores exactly the week it wrote — the same shape a scoped
        // swap's undo takes, not the week-range one below.
        const payload = row.payload as unknown as SessionShortenPayload
        const preImage = row.pre_image as MesocycleWeek[] | null
        if (!preImage || !planCreatedAt) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        await undoExerciseSwap(profile.id, preImage, payload.weekNumber, 'today', planCreatedAt)
        onMesocycleUpdated(preImage)
      } else if (row.kind === 'propose_cardio_session') {
        // Wrote the rest of the block, so the undo restores the same scope it
        // wrote — the payload carries it rather than the live week guessing.
        const payload = row.payload as unknown as CardioSessionPayload
        const preImage = row.pre_image as MesocycleWeek[] | null
        if (!preImage || !planCreatedAt) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        await undoExerciseSwap(profile.id, preImage, payload.weekNumber, payload.scope, planCreatedAt)
        onMesocycleUpdated(preImage)
      } else if (row.kind === 'propose_volume_change' || row.kind === 'propose_schedule_change' || row.kind === 'propose_session_length' || row.kind === 'propose_style_change' || row.kind === 'propose_goal_change' || row.kind === 'propose_concurrent_activity' || row.kind === 'propose_running_goal' || row.kind === 'propose_cardio_days' || row.kind === 'propose_enjoyed_training') {
        // Both wrote a RUN of weeks, so undo restores the same run rather
        // than the swap's single week. The starting week comes off the
        // payload, not off today's live week — undoing tomorrow must put
        // back what was there, not what is there now.
        const preImage = row.pre_image as MesocycleWeek[] | null
        if (!preImage) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        const fromWeek = row.kind === 'propose_volume_change'
          ? Math.min(...(row.payload as unknown as VolumeChangePayload).weekNumbers)
          : row.kind === 'propose_style_change'
            ? (row.payload as unknown as StyleChangePayload).fromWeek
            : row.kind === 'propose_goal_change'
              ? (row.payload as unknown as GoalChangePayload).fromWeek
              : row.kind === 'propose_concurrent_activity'
                ? (row.payload as unknown as ConcurrentActivityPayload).fromWeek
                : row.kind === 'propose_running_goal'
                  ? (row.payload as unknown as RunningGoalPayload).fromWeek
                  : row.kind === 'propose_cardio_days'
                    ? (row.payload as unknown as CardioDaysPayload).fromWeek
                    : row.kind === 'propose_enjoyed_training'
                      ? (row.payload as unknown as EnjoyedTrainingPayload).fromWeek
                      : (row.payload as unknown as ScheduleChangePayload).fromWeek
        await undoWeekRangeChange(profile.id, preImage, fromWeek)
        onMesocycleUpdated(preImage)
        if (row.kind === 'propose_schedule_change') {
          // The schedule change also wrote training_days; leaving that
          // behind would put the plan back while the profile still claimed
          // the new week — the exact divergence §2.4 exists to close.
          const before = (row.preconditions as { before?: string[] } | null)?.before ?? []
          const restored = (profile.training_days ?? []).map(d => ({ ...d, available: before.some(b => b.toLowerCase() === d.day.toLowerCase()) }))
          await updateProfileField(profile.id, { training_days: restored })
          onProfileChanged({ training_days: restored })
        }
        if (row.kind === 'propose_goal_change') {
          // The goal change also wrote fitness_goal, and putting the plan
          // back without it would leave someone on their old programme while
          // the profile still claimed the new goal — and, worse than the
          // schedule case, still EATING for it, because the calorie targets
          // are derived from this field. Restoring it here moves the targets
          // back through the same macro effect that moved them forward.
          // The meals are not regenerated again: they are stale either way,
          // and a second edge call on an undo is a spend nobody asked for.
          const before = (row.preconditions as { before?: FitnessGoal } | null)?.before
          if (before) {
            await updateProfileField(profile.id, { fitness_goal: before })
            onProfileChanged({ fitness_goal: before })
          }
        }
        if (row.kind === 'propose_concurrent_activity') {
          // The plan goes back, so everything the card wrote goes back with
          // it — the activity, and the two passengers if they rode along.
          const pre = row.preconditions as { beforeActivities?: ConcurrentActivity[]; beforeDays?: string[]; wantedDays?: string[]; beforeTime?: UserProfile['preferred_time']; wantedTime?: string } | null
          const patch: Partial<UserProfile> = { concurrent_activities: pre?.beforeActivities ?? [] }
          if (pre?.wantedDays && pre.beforeDays) patch.training_days = (profile.training_days ?? []).map(d => ({ ...d, available: pre.beforeDays!.some(b => b.toLowerCase() === d.day.toLowerCase()) }))
          if (pre?.wantedTime && pre.beforeTime) patch.preferred_time = pre.beforeTime
          await updateProfileField(profile.id, patch)
          onProfileChanged(patch)
          const said = (row.payload as unknown as ConcurrentActivityPayload).statedGymTime
          if (said) await (await import('@/lib/coach-app')).undoGymTime(profile.id, said)
        }
        if (row.kind === 'propose_running_goal') {
          // The plan goes back, so the goal, its race date and his base go back with it.
          const pre = row.preconditions as { before?: string | null; beforeRaceDate?: string | null; beforeBase?: number | null } | null
          const patch: Partial<UserProfile> = { running_goal: pre?.before ?? null, running_race_date: pre?.beforeRaceDate ?? null, running_base_minutes: pre?.beforeBase ?? null }
          await updateProfileField(profile.id, patch)
          onProfileChanged(patch)
        }
        if (row.kind === 'propose_enjoyed_training') {
          // The plan goes back, so the picks it was built from go back with it (checked as left above).
          const before = (row.preconditions as { before?: string[] } | null)?.before ?? []
          await updateProfileField(profile.id, { enjoyed_training: before })
          onProfileChanged({ enjoyed_training: before })
        }
        if (row.kind === 'propose_cardio_days') {
          // The plan goes back, so the count it was built from goes back with it. (The live count was checked before
          // any week was written: see the still-as-left check above.)
          const before = (row.preconditions as { before?: number } | null)?.before ?? 0
          await updateProfileField(profile.id, { cardio_days_per_week: before })
          onProfileChanged({ cardio_days_per_week: before })
        }
        if (row.kind === 'propose_session_length') {
          // A SESSION-LENGTH CHANGE HAD AN UNDO BUTTON AND NO UNDO (a tester, 18 Nov 2026: "Couldn't undo — This one
          // can't be undone from here"). It keeps the plan it replaced and the length it replaced, like its siblings,
          // so it goes back the same way: the weeks, then the setting they were built from.
          const before = (row.preconditions as { before?: UserProfile['session_duration_preference'] } | null)?.before
          if (before) {
            await updateProfileField(profile.id, { session_duration_preference: before })
            onProfileChanged({ session_duration_preference: before })
          }
        }
        if (row.kind === 'propose_style_change') {
          // Same divergence, same fix: the plan goes back, so the style must too.
          const before = (row.preconditions as { before?: string } | null)?.before
          if (before) {
            await updateProfileField(profile.id, { training_style: before as TrainingStyle })
            onProfileChanged({ training_style: before as TrainingStyle })
          }
        }
      } else if (row.kind === 'propose_lift_effort') {
        // The answer before goes back on the same set (none: no answer), only on the day it was given.
        const payload = row.payload as unknown as LiftEffortPayload
        if (payload.past) { if (!(await writePastEffort(payload, payload.oldRpe))) return { refused: RECEIPTS_UNDONE.failed, keep: true } }
        else if (payload.input.date !== activeSession.date || !activeSession.logSet({ ...payload.input, rpe: payload.oldRpe })) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        onLogsUpdated?.()
      } else if (row.kind === 'propose_own_workout') {
        // A started workout goes only while nothing in it is logged; a saved one is removed everywhere.
        const back = undoOwnWorkout(profile.id, row.payload as unknown as OwnWorkoutPayload, getAppNow(profile.id).toISOString())
        if (!back.ok) return back.kept ? { refused: back.kept, keep: false } : { refused: RECEIPTS_UNDONE.failed, keep: true }
        const restedOn = (row.payload as unknown as OwnWorkoutPayload).restOn
        if (restedOn && !(await setDeliberateRest(profile.id, restedOn, false))) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        // ...and the plan's session goes back on its day when it was swapped out for it.
        const insteadOf = (row.result as { insteadOf?: SwapForActivityPayload } | null)?.insteadOf
        if (insteadOf && !(await undoSwapForActivity(profile.id, insteadOf))) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        // ...and every day a repeating one stood in for, STILL AS IT LEFT THEM (the lead's review, M9): a day whose swap
        // still names it is put back; a day taken off already had its session put back; one that will not save is named,
        // never a refusal of the rest.
        const couldNot: string[] = []
        // Its kept marks go only where the day's swap was CLEARED (H6, 3a), and only this workout's (by its id).
        const clearedDates: string[] = insteadOf ? [insteadOf.date] : []
        for (const sw of ((row.result as { insteadOfAll?: SwapForActivityPayload[] } | null)?.insteadOfAll ?? [])) {
          const r = await clearSwapIfNamed(profile.id, sw.date, sw.activityName, (row.payload as unknown as OwnWorkoutPayload).id)
          if (r === 'failed') couldNot.push(sw.dayName)
          if (r === 'cleared') clearedDates.push(sw.date)
        }
        if (clearedDates.length > 0) forgetDesignerSwaps(profile.id, clearedDates, (row.payload as unknown as OwnWorkoutPayload).id)
        onLogsUpdated?.()
        if (couldNot.length > 0) return { doneNote: `Undone, except ${couldNot.join(' and ')}: ${couldNot.length === 1 ? "that day's" : "those days'"} plan session didn't go back, so ${couldNot.length === 1 ? 'it still shows' : 'they still show'} ${(row.payload as unknown as OwnWorkoutPayload).name}.` }
      } else if (row.kind === 'propose_train_today') {
        // Back to a rest day, only while nothing has been logged on the borrowed session: logged sets stay where they are.
        const payload = row.payload as unknown as TrainTodayPayload
        if (payload.date === activeSession.date && activeSession.logs.some(l => !l.own)) return { refused: "You've logged sets on it, so it stays. Your sets are kept.", keep: false }
        writeBorrowedDay(profile.id, payload.date, payload.previous)
        if (readBorrowedDay(profile.id, payload.date) !== payload.previous) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        onLogsUpdated?.()
      } else if (row.kind === 'propose_rest_day') {
        // AN UNDO IS A WRITE (27 Oct 2026): one that did not save says so and keeps its button, never "undone".
        const undone = await undoRestDay(profile.id, row.payload as unknown as RestDayPayload)
        onLogsUpdated?.()
        if (!undone) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_fat_loss_change') {
        // The screen's own Undo: only while the change is still what this card wrote.
        const record = row.result?.fatLossRecord as FatLossUndoRecord | undefined
        const back = record && fatLoss ? await fatLoss.undo(record) : { ok: false as const, reason: RECEIPTS_UNDONE.failed }
        if (!back.ok) return { refused: back.reason, keep: false }
        if (back.note) return { doneNote: back.note }
      } else if (row.kind === 'propose_eating_out') {
        // Puts back the meal it showed before (kept on the receipt), through the function the screen's Undo calls.
        const payload = row.payload as unknown as { date: string; slot: MealSlotName }
        const back = onEatingOut ? await onEatingOut.clear(payload.date, payload.slot, row.result?.previousMeal ?? null) : false
        if (!back) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_cardio_log') {
        // AN UNDO IS A WRITE (27 Oct 2026): one that did not save says so and keeps its button, never "undone".
        const undone = await undoCardioLog(profile.id, row.payload as unknown as CardioLogPayload)
        onLogsUpdated?.()
        if (!undone) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_circuit_score') {
        // AN UNDO IS A WRITE: the score and the workout's cardio row off, or it says so and keeps its button.
        const saved = row.result?.scoreSaved
        const undone = saved ? await undoCircuitScore(profile.id, saved, activeSession.logOwnSet, new Date().toISOString()) : false
        onLogsUpdated?.()
        if (!undone) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_circuit_log') {
        // AN UNDO IS A WRITE (27 Oct 2026): one that did not save says so and keeps its button, never "undone".
        const undone = await undoCircuitLog(profile.id, row.payload as unknown as CircuitLogPayload)
        onLogsUpdated?.()
        if (!undone) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_session_activity_swap') {
        // AN UNDO IS A WRITE (27 Oct 2026): one that did not save says so and keeps its button, never "undone".
        const undone = await undoSwapForActivity(profile.id, row.payload as unknown as SwapForActivityPayload)
        onLogsUpdated?.()
        if (!undone) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_exercise_add' || row.kind === 'propose_exercise_remove' || row.kind === 'propose_exercise_reorder') {
        const payload = row.payload as unknown as { weekNumber: number; scope: SwapScope }
        const preImage = row.pre_image as unknown as MesocycleWeek[] | null
        if (!preImage) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        await undoSessionEdit(profile.id, preImage, payload.weekNumber, (row.result?.scope as SwapScope | undefined) ?? payload.scope, planCreatedAt ?? profile.created_at ?? new Date().toISOString())
        onMesocycleUpdated(preImage)
        // The sets a deleted added session took (5 Dec 2026) come back with it.
        const deletedLogs = (row.result as { deletedSession?: unknown } | null)?.deletedSession
        if (deletedLogs) {
          const { restoreLoggedSession } = await import('@/lib/session-delete')
          const back = await restoreLoggedSession(deletedLogs as import('@/lib/session-delete').DeletedSession).catch(() => ({ ok: false as const, reason: "Couldn't put the sets back. Try again in a moment." }))
          onLogsUpdated?.()
          if (!back.ok) return { refused: back.reason, keep: true }
        }
      } else if (row.kind === 'propose_session_delete') {
        // Session history's own Undo: the session, its exercises and its sets written back exactly. AN UNDO IS A WRITE:
        // one refused (that day has a session again) or not saved says why and keeps its button.
        const deleted = (row.result as { deletedSession?: unknown } | null)?.deletedSession
        if (!deleted) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        const { restoreLoggedSession } = await import('@/lib/session-delete')
        const back = await restoreLoggedSession(deleted as import('@/lib/session-delete').DeletedSession).catch(() => ({ ok: false as const, reason: "Couldn't put it back. Try again in a moment." }))
        onLogsUpdated?.()
        if (!back.ok) return { refused: back.reason, keep: true }
      } else if (row.kind === 'propose_meal_log') {
        // THE CHAT'S MEAL LOG TAKEN BACK (Batch 2 item 1): exactly the event the tap wrote, voided as the meal circle does.
        const id = row.result?.mealEventId
        if (!id) return { refused: "I couldn't find that log to take back.", keep: false }
        const { voidMealEvents, readTodayLedger, isEatenEvent } = await import('@/lib/meal-store')
        // ONLY WHILE IT IS STILL AS THE CARD LEFT IT (the lead's re-review, 5 Dec 2026): that event still live and still
        // counting. Unticked and ticked again on Nutrition, or taken off and put back, it is a different event now, and
        // voiding the old id would say "taken back" over a meal that is still logged.
        // THE DAY IS THE CARD'S (the lead's fourth review): a card with no date is refused, never read against today.
        const mealDate = (row.payload as { date?: string } | null)?.date
        if (!mealDate) return { refused: "I couldn't tell which day that was logged on, so I left it as it is.", keep: false }
        const read = await readTodayLedger(profile.id, mealDate, macros ?? { calories: 0, protein: 0, carbs: 0, fat: 0 }).catch(() => null)
        if (!read?.fromServer) return { refused: "I couldn't read today's log just now, so nothing was changed. Try Undo again in a moment.", keep: true }
        if (!read.ledger.events.some(e => e.clientId === id && isEatenEvent(e))) {
          // Unticked on Nutrition with nothing in its place: already off. Logged again (another event of that meal): changed.
          const again = read.ledger.events.some(e => isEatenEvent(e) && e.slot === (row.payload as { slot?: string }).slot && e.mealName === (row.payload as { mealName?: string }).mealName)
          return { refused: again ? "That meal has changed since, so I left it as it is." : "That meal is already off your log.", keep: false }
        }
        if (!(await voidMealEvents([id]))) return { refused: "That meal is still logged: I couldn't reach the server. Try again in a moment.", keep: true }
        bumpOwnWrites(); onLogsUpdated?.()
      } else if (row.kind === 'propose_log_remove') {
        // PUT BACK WHAT CAME OFF, through the same writers the screens log with (a fresh event or entry, same contents).
        const p = row.payload as { what: 'meal' | 'water'; date: string; events?: Record<string, unknown>[]; row?: Record<string, unknown>; rows?: Record<string, unknown>[]; sameAmount?: number }
        if (p.date !== activeSession.date) return { refused: "That was on another day, so I left it as it is.", keep: false }
        // LOGGED AGAIN SINCE: left as it is, never counted twice (the lead's review, 5 Dec 2026, as the set Undo does).
        const { LOG_REMOVE_WORDS } = await import('@/lib/log-remove-chat')
        if (p.what === 'meal') {
          const ev = ((p.events ?? []) as unknown as import('@/lib/meal-store').MealEventRecord[])[0]
          const { readTodayLedger, isEatenEvent: isEatenEventStrict } = await import('@/lib/meal-store')
          const read = await readTodayLedger(profile.id, p.date, macros ?? { calories: 0, protein: 0, carbs: 0, fat: 0 }).catch(() => null)
          // Offline or a cold cache: refused, never a second copy logged off a read that never happened.
          if (!read?.fromServer) return { refused: LOG_REMOVE_WORDS.undoCantRead, keep: true }
          const ledger = read.ledger
          if (ev && ledger.events.some(e => isEatenEventStrict(e) && e.slot === ev.slot && e.mealName === ev.mealName)) return { refused: LOG_REMOVE_WORDS.undoStale, keep: false }
        } else {
          const { readLogsForDate } = await import('@/lib/water-store')
          const r = p.row as unknown as import('@/lib/water-store').WaterLogRow
          const now = await readLogsForDate(profile.id, p.date).catch(() => ({ rows: [], readFailed: true }))
          if (now.readFailed) return { refused: LOG_REMOVE_WORDS.undoCantRead, keep: true }
          if (p.rows && p.rows.length > 1) {
            // Several entries: any of them back already means it changed since.
            const ids = new Set(now.rows.map(x => x.id))
            if (p.rows.some(x => ids.has(String((x as { id?: unknown }).id)))) return { refused: LOG_REMOVE_WORDS.undoStale, keep: false }
          } else if (now.rows.filter(x => x.amount_ml === r.amount_ml).length >= (p.sameAmount ?? 1)) return { refused: LOG_REMOVE_WORDS.undoStale, keep: false }
        }
        try {
          if (p.what === 'meal') {
            for (const e of (p.events ?? []) as unknown as import('@/lib/meal-store').MealEventRecord[]) recordMealEvent({ profileId: profile.id, date: e.date, slot: e.slot, eventType: e.eventType, mealName: e.mealName, macros: e.macros, source: e.source, createdAt: e.createdAt })
          } else {
            // The same entries back, same ids and times (water-store's restoreLog, the water sheet's own put-back).
            const { restoreLog } = await import('@/lib/water-store')
            for (const r of (p.rows && p.rows.length > 0 ? p.rows : [p.row])) restoreLog(r as unknown as import('@/lib/water-store').WaterLogRow)
          }
        } catch { return { refused: "I couldn't put that back.", keep: true } }
        bumpOwnWrites(); onLogsUpdated?.()
      } else if (row.kind === 'propose_set_delete') {
        // PUT BACK EXACTLY THE ROW THAT WENT, through the grid's own log path; refused when a set with that key is back.
        const { SET_DELETE_WORDS } = await import('@/lib/set-delete-chat')
        const p = row.payload as { date: string; key: { exerciseId: string; setNumber: number; isWarmup: boolean; dropIndex: number }; row: Record<string, unknown>; scoreId?: string | null }
        const r = p.row as unknown as ExerciseSetLog
        if (p.date !== activeSession.date) return { refused: SET_DELETE_WORDS.undoFailed, keep: false }
        if (activeSession.logs.some(l => (l.exercise_id ?? '') === p.key.exerciseId && l.set_number === p.key.setNumber && !!l.is_warmup === p.key.isWarmup && (l.drop_index ?? 0) === p.key.dropIndex)) return { refused: SET_DELETE_WORDS.undoStale, keep: false }
        const as = { userId: profile.id, date: p.date, weekNumber: (r as { week_number?: number | null }).week_number ?? activeSession.liveWeek, day: (r as { day?: string | null }).day ?? activeSession.dayName, exerciseId: p.key.exerciseId, exerciseName: r.exercise_name, setNumber: r.set_number, weightKg: r.weight_kg, repsCompleted: r.reps_completed, rpe: r.rpe ?? null, unit: r.unit, isBodyweight: r.is_bodyweight, isWarmup: !!r.is_warmup, dropIndex: r.drop_index ?? 0, addedLoadKg: (r as { added_load_kg?: number | null }).added_load_kg ?? null }
        // A CIRCUIT'S SET COMES BACK AS ITS CIRCUIT'S (22 Dec 2026): put back as an ordinary set it counted on Exercise and
        // Home, and its light weight could set that lift's next one.
        const back = r.circuit ? putBackSetOfScore(profile.id, p.scoreId ?? null, as) : activeSession.logSet(as)
        if (!back) return { refused: SET_DELETE_WORDS.undoFailed, keep: !r.circuit }
        if (r.circuit) activeSession.refresh()
        if (r.own) tickOwnRecord(profile.id, p.date, p.key.exerciseId, p.key.setNumber, true)
      } else if (row.kind === 'propose_cardio_remove') {
        // Puts the log back as it was. AN UNDO IS A WRITE: one that did not save says so and keeps its button.
        const back = restoreCardioLog((row.payload as unknown as CardioRemovePayload).log)
        onLogsUpdated?.()
        if (!back) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_missed_session') {
        // AN UNDO IS A WRITE (27 Oct 2026): one that did not save says so and keeps its button, never "undone".
        const undone = await undoMissedSession(profile.id, row.payload as unknown as MissedSessionPayload)
        onLogsUpdated?.()
        if (!undone) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_session_move') {
        // AN UNDO IS A WRITE (27 Oct 2026): one that did not save says so and keeps its button, never "undone".
        const undone = await undoSessionMove(profile.id, row.payload as unknown as SessionMovePayload)
        onLogsUpdated?.()
        if (!undone) return { refused: RECEIPTS_UNDONE.failed, keep: true }
      } else if (row.kind === 'propose_meal_day_move') {
        // PUTTING A DAY SWAP BACK. The same function the Move sheet's Undo
        // calls. It leaves both days alone and says why when either has
        // changed since (or a meal of today's was eaten), so a refusal keeps
        // the button and adds its reason to the receipt.
        const payload = row.payload as unknown as MealDayMovePayload
        const today = getSessionDateContext(profile.id).date
        const back = onMealDayMoveUndo
          ? await onMealDayMoveUndo(payload)
          : { landed: [], failed: [{ op: 'propose_meal_day_move', error: DAY_MOVE.undo.saveFailed }] }
        const backOk = back.failed.length === 0
        setMessages(prev => prev.map((m, i) => {
          if (i !== msgIndex || !m.receipt) return m
          return backOk
            ? { ...m, receipt: { ...m.receipt, title: 'Put back', rows: [{ label: 'Swap', detail: DAY_MOVE.undo.asTheyWere(payload.legs[0].slot, dayLabel(payload.legs[0].date, today), payload.legs[1].slot, dayLabel(payload.legs[1].date, today)) }], undoToken: undefined } }
            : { ...m, receipt: { ...m.receipt, rows: [...m.receipt.rows.filter(r => r.label !== RECEIPTS_UNDONE.refusedLabel), { label: RECEIPTS_UNDONE.refusedLabel, detail: back.failed[0].error }] } }
        }))
        return 'handled'
      } else if (row.kind === 'propose_meal_rebalance') {
        // PUTTING BOTH MEALS BACK: the same function the Move sheet's Undo calls. It leaves both alone, and says why,
        // when either has changed since or a meal of today's was eaten, so a refusal keeps the button.
        const payload = row.payload as unknown as MealRebalancePayload
        const today = getSessionDateContext(profile.id).date
        const back = onMealRebalance
          ? await onMealRebalance.undo(payload)
          : { landed: [], failed: [{ op: 'propose_meal_rebalance', error: DAY_MOVE.undo.saveFailed }] }
        const backOk = back.failed.length === 0
        setMessages(prev => prev.map((m, i) => {
          if (i !== msgIndex || !m.receipt) return m
          return backOk
            ? { ...m, receipt: { ...m.receipt, title: 'Put back', rows: [{ label: 'Meals', detail: REBALANCE.asTheyWere(dayLabel(payload.date, today), payload.from, payload.to) }], undoToken: undefined } }
            : { ...m, receipt: { ...m.receipt, rows: [...m.receipt.rows.filter(r => r.label !== RECEIPTS_UNDONE.refusedLabel), { label: RECEIPTS_UNDONE.refusedLabel, detail: back.failed[0].error }] } }
        }))
        return 'handled'
      } else if (row.kind === 'propose_meal_move') {
        // A MOVE BETWEEN TWO MEALS, PUT BACK by the Move sheet's own function. Only while both meals still hold what
        // the move put there: a meal he has swapped again since is left alone, and the receipt says so.
        const payload = row.payload as unknown as MealMovePayload
        const previous = row.result?.previousPicks
        if (!previous) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        let picksNow: Partial<Record<MealSlotName, string>>
        try { picksNow = await getMealPicksForDate(profile.id, payload.date) } catch { return { refused: RECEIPTS_UNDONE.failed, keep: true } }
        if (!mealMoveStillHolds(picksNow, payload)) return { refused: DAY_MOVE.undo.changed, keep: false }
        const isToday = payload.date === getSessionDateContext(profile.id).date
        const back = await undoMealMove(profile.id, payload, previous, async (slot, name) => {
          if (isToday) return await onMealSwapApplied(slot, name)
          // Another day: a named pick goes through the strip's own write; "none" is already cleared by the removal.
          return name ? ((await onUpcomingMealPickApplied?.(payload.date, slot, name)) ?? false) : true
        })
        if (!back) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        // The copies are gone from that day's options: the lists that offer them are re-read (today's by its own pick
        // handler, above).
        if (!isToday) await onMealOptionsChanged?.()
      } else if (row.kind === 'propose_meal_swap') {
        const payload = row.payload as unknown as MealSwapPayload
        if (!payload.currentName) return { refused: RECEIPTS_UNDONE.cannot, keep: false }
        const persisted = payload.date
          ? (await onUpcomingMealPickApplied?.(payload.date, payload.slot, payload.currentName)) ?? false
          : await onMealSwapApplied(payload.slot, payload.currentName)
        if (!persisted) return { refused: RECEIPTS_UNDONE.failed, keep: true } // leave the Undo button in place so the user can retry
      } else if (row.kind === 'propose_meal_addition' || row.kind === 'propose_custom_meal' || row.kind === 'propose_meal_food_add'
                 || row.kind === 'propose_meal_food_remove' || row.kind === 'propose_meal_food_replace' || row.kind === 'propose_meal_food_resize') {
        // Removes the option from the pool AND clears the pick, both — an
        // undo that only dropped the pick would leave the meal sitting in
        // the slot's options forever, which is not what "undo" said.
        const payload = row.payload as unknown as MealAdditionPayload
        // No pool_index here — the pending_actions payload predates it — so
        // undoMealAddition finds the appended row itself. If the delete
        // doesn't land, keep the Undo button so the user can try again,
        // exactly as the meal swap above does.
        // A correction of a meal already eaten puts back what was logged first (eaten-correction.ts).
        if (!(await undoEatenCorrection(profile.id, payload))) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        const removed = await undoMealAddition(profile.id, payload)
        if (!removed) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        // The later days it was put in come off too, where they still hold it.
        for (const d of payload.alsoDates ?? []) {
          const picks = await getMealPicksForDate(profile.id, d)
          if (picks[payload.slot] === payload.option.name && !(await clearMealPick(profile.id, d, payload.slot))) return { refused: RECEIPTS_UNDONE.failed, keep: true }
        }
        // Nothing to restore as the on-screen pick: the slot had whatever
        // assembleDay chose before this, and clearing the pick is what makes
        // the Nutrition tab fall back to it. onMealSwapApplied can't express
        // "no pick", so the reload does it.
        // FOR TODAY'S MEAL ONLY (19 Nov 2026). This ran whatever the day, and for a meal added to ANOTHER day it
        // dropped today's shown pick for that meal while the store still held it. Another day re-reads the options.
        if (payload.date && payload.date !== getSessionDateContext(profile.id).date) await onMealOptionsChanged?.()
        else await onMealSwapApplied(payload.slot, '')
      } else {
        return { refused: RECEIPTS_UNDONE.cannot, keep: false }
      }
    }

    return 'done'
  }

  const handleUndoReceipt = async (msgIndex: number) => {
    let out: UndoOutcome
    try {
      out = await undoReceiptCore(msgIndex)
    } catch (err) {
      console.error('Undoing a coach card failed:', err)
      out = { refused: RECEIPTS_UNDONE.failed, keep: true }
    }
    if (out === 'handled') return
    // TAKEN BACK, WITH WHAT ELSE IT MEANT (a profile answer whose rebuild was already made, or whose offer was withdrawn).
    if (typeof out === 'object' && 'doneNote' in out) {
      const note = out.doneNote
      setMessages(prev => prev.map((m, i) => (i !== msgIndex || !m.receipt) ? m : { ...m, receipt: { ...m.receipt, title: RECEIPTS_UNDONE.title, rows: [{ label: RECEIPTS_UNDONE.label, detail: note }], undoToken: undefined } }))
      return
    }
    // AN UNDONE CARD SAYS SO (run 5, 11 Oct 2026: after Undo the card still read "Rescheduled", with only the button
    // gone, so nothing on screen said the change had been taken back). And a refused one says why (run 7, M53).
    setMessages(prev => prev.map((m, i) => {
      if (i !== msgIndex || !m.receipt) return m
      // ...and the line above a taken-back workout log no longer says it was logged (a tester, 18 Nov 2026).
      if (out === 'done') return { ...m, ...(m.receipt.kind === 'log_workout' ? { content: LOG_WORDS.undone } : {}), receipt: { ...m.receipt, title: RECEIPTS_UNDONE.title, rows: [{ label: RECEIPTS_UNDONE.label, detail: m.receipt.kind === 'log_workout' ? (m.receipt.title.startsWith('Corrected') ? LOG_WORDS.uncorrectedDetail : LOG_WORDS.undoneDetail) : RECEIPTS_UNDONE.detail(m.receipt.title) }], undoToken: undefined } }
      return { ...m, receipt: { ...m.receipt, rows: [...m.receipt.rows.filter(r => r.label !== RECEIPTS_UNDONE.refusedLabel), { label: RECEIPTS_UNDONE.refusedLabel, detail: out.refused }], undoToken: out.keep ? m.receipt.undoToken : undefined } }
    }))
  }

  const isInterrupted = (msg: ChatMessage) =>
    msg.role === 'assistant' && (msg.status === 'pending' || msg.status === 'streaming' || msg.status === 'failed')

  // THE INTERVALS THE COACH SUGGESTED, STARTED IN ONE TAP (his request, 16 Nov 2026): the timer is set to the reply's
  // own numbers, its get-ready countdown is his, and it opens full screen on the Tools tab, the round timer's home. A
  // round already running is never restarted: the button then opens it.
  noteGpHold(profile)
  const timers = useTimers()
  const intervalLeadIn = timers.timerPrefs.countdownSeconds
  // AND ANY TIMER (his request the same day: "a round timer, a normal lap timer, or just a stopwatch"). A stopwatch or
  // lap timer starts at once and its sheet opens on Tools, the way the dock's timer chip opens it. A live round is
  // never wiped for one: the button then says the round is running and opens it.
  const roundLive = timers.mode === 'round' && !!timers.roundConfig && (timers.running || timers.isRoundComplete || timers.isActive)
  // WHATEVER IS RUNNING IS NEVER REPLACED (the lead's second review, 4 Dec 2026: a timer ask wiped a running, tagged jog
  // countdown). A countdown, stopwatch, lap timer or round in progress (paused counts) is opened, never restarted.
  const liveTimer: LiveTimer | null = roundLive ? 'round'
    : timers.mode !== 'round' && (timers.running || (timers.isActive && !timers.isCountdownDone))
      ? (timers.mode === 'countdown' ? 'countdown' : timers.mode === 'lap' ? 'lap timer' : 'stopwatch')
      : null
  const openTimers = () => {
    if (roundLive) timers.setRoundFullScreen(true)
    else timers.requestScreenOpen()
    window.location.hash = tabHash('tools')
  }
  const startSuggestedTimer = (suggestion: TimerSuggestion) => {
    if (liveTimer) { openTimers(); return }
    if (suggestion.kind === 'round') {
      timers.startRound({ ...suggestion.config, leadInSeconds: intervalLeadIn }, 'plan')
      timers.setRoundFullScreen(true)
    } else if (suggestion.kind === 'countdown') {
      timers.startCountdown(suggestion.seconds * 1000)
      timers.requestScreenOpen()
    } else {
      timers.startClock(suggestion.kind)
      timers.requestScreenOpen()
    }
    window.location.hash = tabHash('tools')
  }
  const timerButtonLabel = (suggestion: TimerSuggestion): string => {
    if (liveTimer) return timerRunningLine(liveTimer)
    if (suggestion.kind === 'round') return `${blockShape(suggestion.config)} · ${startLabel(intervalLeadIn)}`
    if (suggestion.kind === 'countdown') return `Start a ${lengthLabel(suggestion.seconds)} countdown`
    return suggestion.kind === 'lap' ? 'Start the lap timer' : 'Start the stopwatch'
  }
  /**
   * "START A 40S TIMER" (his live report, 4 Dec 2026): a bare command is the app's (timer-request.ts). Whatever is
   * already running is left going: the line says so, and its button opens it.
   */
  const startRequestedTimer = (req: TimerRequest): string => {
    if (liveTimer) { openTimers(); return timerRunningLine(liveTimer) }
    if (req.kind === 'open') { openTimers(); return timerStartedLine(req) }
    if (req.kind === 'countdown') timers.startCountdown(req.seconds * 1000)
    else if (req.kind === 'round') timers.startRound({ rounds: req.rounds, workSeconds: req.workSeconds, restSeconds: req.restSeconds, leadInSeconds: intervalLeadIn }, 'his')
    else timers.startClock(req.kind)
    timers.requestScreenOpen()
    window.location.hash = tabHash('tools')
    return timerStartedLine(req)
  }

  /** The video buttons for the coach message at `index`: only under a reply to his how-to or video ask (exercise-video.ts). */
  /** The one lift this answer is about, whose muscles stand beside it (reply-lift.ts). */
  const redFlagNow = readRedFlag(profile.id)
  const replyLift = (index: number) => (redFlagNow && getAppNow(profile.id).getTime() < redFlagNow.until ? null : liftForReply(messages, index))
  const videoForReply = (index: number) => videosForMessage(messages, index, todayPlan ? todayPlan.exercises.map(e => e.name) : [])

  const markdownComponents = {
    p: ({ children }: { children?: React.ReactNode }) => <p className="mb-2 last:mb-0">{children}</p>,
    strong: ({ children }: { children?: React.ReactNode }) => <strong className="font-semibold">{children}</strong>,
    em: ({ children }: { children?: React.ReactNode }) => <em className="italic">{children}</em>,
    ul: ({ children }: { children?: React.ReactNode }) => <ul className="list-disc ml-4 mb-2 space-y-1">{children}</ul>,
    ol: ({ children }: { children?: React.ReactNode }) => <ol className="list-decimal ml-4 mb-2 space-y-1">{children}</ol>,
    li: ({ children }: { children?: React.ReactNode }) => <li>{children}</li>,
    h1: ({ children }: { children?: React.ReactNode }) => <p className="font-semibold mb-1">{children}</p>,
    h2: ({ children }: { children?: React.ReactNode }) => <p className="font-semibold mb-1">{children}</p>,
    h3: ({ children }: { children?: React.ReactNode }) => <p className="font-semibold mb-1">{children}</p>,
    a: ({ href, children }: { href?: string; children?: React.ReactNode }) => {
      // Defect 2 (cleanup round): a malformed or double-protocol href (e.g.
      // the model emitting a URL that already carries a protocol-shaped
      // fragment) must never reach the DOM as an unopenable link — normalize
      // to exactly one https://, or drop the anchor entirely and render the
      // link text plainly if it still doesn't parse as a URL.
      const normalized = normalizeExternalUrl(href)
      if (!normalized) return <>{children}</>
      return (
        <a href={normalized} target="_blank" rel="noopener noreferrer" className="text-primary-text underline hover:opacity-80">{children}</a>
      )
    },
  }

  const { dockHeightPx } = useBottomDockHeight()

  // READING ALOUD STOPS WHEN SHE LEAVES (her 31 Oct 2026 listen button): on
  // another tab, or when the chat goes away, the phone stops talking.
  useEffect(() => { if (!chatVisible) readAloud.stop() }, [chatVisible])
  useEffect(() => () => readAloud.stop(), [])

  const openStripLink = (to: 'exercise' | 'nutrition') => {
    if (to === 'exercise') { if (onOpenExercise) onOpenExercise(); else window.location.hash = tabHash('exercise') }
    else window.location.hash = tabHash('nutrition')
  }

  // FULL-PAGE CHAT (design 2a, 26 Sep 2026). The chat is no longer a card
  // inside the page with a composer floating over it: it IS the page, from
  // the top of the screen down to whatever is below it, and the composer is
  // its last row. So the one thing positioned is the screen's own BOTTOM:
  //   - keyboard shut: on the tab bar;
  //   - keyboard open: on the keyboard (the tab bar hides itself then);
  //   - a rest timer or session dock showing: on top of the dock (its height
  //     includes any gap under it) — so the dock never covers the input, the
  //     defect reported from a real gym session.
  // The old measured "clearance" padding is gone with the overlay it paid
  // for: a composer in the flow cannot sit on the thread.
  // The composer's main button (design 2b): the mic while the field is empty and the phone can listen, else send.
  // ONE ROUND BUTTON, THE WHATSAPP WAY (Ashley, 6 Nov 2026, with screenshots):
  // the mic while the box is empty, send as soon as there is text. It stays the
  // mic while she is dictating (as "stop"), even as her words fill the box.
  const showMic = speech.isSupported && (speech.isListening || (!input.trim() && !photo))
  const dockOffsetPx = dockHeightPx
  const chatScreenBottom = composerKeyboardOpen
    ? `${composerInsetPx + dockOffsetPx}px`
    : `calc(${TAB_BAR_HEIGHT_PX}px + env(safe-area-inset-bottom) + ${dockOffsetPx}px)`

  return (
    <div
      data-testid="chat-screen"
      // z-30: over the page's own content, under the tab bar (z-40) and the
      // dock (z-50). Inside a force-mounted tab whose inactive state is
      // display:none, so it only covers the page while the chat is open.
      // THE BOTTOM EDGE SLIDES, IT DOES NOT SNAP (L22, 9 Oct 2026). When a
      // session ends the dock reports 0 and this edge drops by the pill's
      // height plus its gap — about 40px — in one frame, so the input jumped
      // under a thumb that was on its way to it. Only while the keyboard is
      // shut: with it open this edge follows the keyboard, and easing that
      // would leave the composer trailing behind the keys.
      className={`fixed inset-x-0 top-0 z-30 mx-auto flex max-w-6xl flex-col isolate bg-background ${composerKeyboardOpen ? '' : 'transition-[bottom] duration-200 ease-out motion-reduce:transition-none'}`}
      style={{ bottom: chatScreenBottom, backgroundImage: 'radial-gradient(120% 60% at 20% 0%, var(--body-light) 0%, transparent 78%)' }}
    >
      <header data-testid="chat-header" className="shrink-0" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
        {/* DESIGN 2b (31 Oct 2026), its avatar gone with the body look (2 Jan 2027: the name alone, large). The 26 Sep names kept as
            they were ("Personal TrAIner" kept; the name "Trainer" since 1 Nov 2026, her
            "Both say Trainer", so the header and each message's label name one person), and a live line saying what the coach is sent. True by
            construction: buildContext sends today's session (the exercise
            summary's today), the day's meals and the logs, every turn. */}
        <div className="flex min-h-16 items-center gap-3 py-2.5 pl-4 pr-1.5">
          <div className="min-w-0 flex-1">
            {/* ONE NAME (his request 20 Nov 2026): "instead of trainer personal trainer change it to just Personal TrAIner".
                The line under it ("Sees today's session, meals and logs") went the same day, at his word. */}
            <h2 className="truncate text-[1.375rem] font-bold leading-tight tracking-[-.02em] text-foreground">Personal TrAIner</h2>
            {headerStatus && <div className="mt-1 flex empty:hidden">{headerStatus}</div>}
          </div>
          <Button
            variant={clearArmed ? 'destructive' : 'ghost'}
            size={clearArmed ? 'sm' : 'icon'}
            onClick={handleClearChat}
            aria-label={clearArmed ? 'Tap again to clear this conversation' : 'Clear chat'}
            title={clearArmed ? 'Tap again to clear this conversation' : 'Clear chat'}
            className={cn('hit-slop-44 shrink-0', !clearArmed && 'size-10 text-muted-foreground')}
          >
            {clearArmed ? <span className="text-xs">Tap again to clear</span> : <Trash2 className="size-4" />}
          </Button>
          {headerAction}
        </div>
        {clearedAt != null && (
          <div data-testid="chat-cleared-undo" role="status" className="flex items-center justify-between gap-3 border-t border-[color:var(--hairline)] px-4 py-1 text-[0.8125rem] text-muted-foreground">
            <span>Chat cleared.</span>
            <button type="button" onClick={() => clearUndo.current?.undo()} className="inline-flex min-h-[44px] items-center font-semibold text-primary-text">Undo</button>
          </div>
        )}
        {/* NO CONTEXT STRIP (his request 20 Nov 2026: "The session done and kcal left in the chat is unnecessary"):
            the pills under the header ("Session done · 28 min", "1,971 kcal left", "<focus> · N of M sets") are gone.
            Home, Exercise and Nutrition still say all three. */}
      </header>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div
          // min-h-0: a flex item defaults to min-height:auto and refuses to
          // shrink below its content, so `flex-1 overflow-y-auto` grows the box
          // instead of scrolling inside it. Measured doing exactly that on the
          // onboarding composer (875px of canvas in an 844px viewport,
          // scrollHeight === clientHeight, every scrollTo a no-op). Added here
          // by parity — this screen was NOT measured, because the tour
          // harness's chat tab is a stub rather than the real component.
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pt-4 pb-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          data-testid="chat-scroller"
          ref={scrollRef}
          onScroll={handleScroll}
        >
          {/* GROUPED BUBBLES — Ashley, 26 Sep 2026: messages were blurring
              together. Consecutive messages from one sender within five
              minutes form a group (src/lib/chat-groups.ts holds the rules);
              groups sit 24px apart, bubbles 6px apart inside one. Layout
              only: every message, card and handler below is the one that was
              here before, addressed by the same index. */}
          <div ref={contentRef} className="flex flex-col gap-6" data-testid="chat-thread">
            {hasMoreMessages && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={loadOlderMessages}
                  disabled={isLoadingOlder}
                  className="rounded-full bg-[color:var(--surface-raised)] px-4 py-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors min-h-[44px]"
                >
                  {isLoadingOlder ? 'Loading...' : 'Load Previous Messages'}
                </button>
              </div>
            )}
            {groupMessages(
              messages.map((m, i) => {
                if (m.created_at || m.status === 'pending' || m.status === 'streaming') return m
                const key = m.id || `msg-${i}`
                if (restoredKeysRef.current.has(key)) return m
                let arrived = arrivedAtRef.current.get(key)
                if (!arrived) { arrived = new Date().toISOString(); arrivedAtRef.current.set(key, arrived) }
                return { ...m, created_at: arrived }
              }),
              getAppNow(profile.id),
              (m, i) => m.id || `msg-${i}`,
            ).map(row => {
              if (row.kind === 'day') {
                return (
                  <div key={row.key} className="flex justify-center" data-testid="chat-day">
                    <span className="rounded-full bg-[color:var(--surface-raised)] px-3 py-1 text-[0.6875rem] font-medium text-muted-foreground">
                      {row.label}
                    </span>
                  </div>
                )
              }
              const isUserGroup = row.role === 'user'
              // A COACH TURN WITH NOTHING LEFT TO SHOW (6 Dec 2026): an offer re-sent on a later turn takes its card there,
              // and the earlier turn, only its question, is not drawn at all, never an empty header.
              if (!isUserGroup && row.items.every(({ message: m }) => m.shownContent === '' && !m.pendingAction && !m.receipt && !m.clarification && !m.action)) return null
              // A turn that is only a card (a receipt, a question card) draws
              // no bubble, so it does not count when corners are tucked. An
              // OFFER always does: it is said in the coach's own bubble (her
              // ruling of 20 Oct 2026, "text + small buttons always").
              const offerOf = (m: ChatMessage) => (m.pendingAction && m.status !== 'failed' ? m.pendingAction : null)
              const drawsBubble = (m: ChatMessage) =>
                m.role === 'user' || !!(m.shownContent ?? m.content) || isInterrupted(m) || !!offerOf(m)
              const positions = bubblePositions(row.items.map(({ message }) => drawsBubble(message)))
              const stamp = groupTimestamp(row.items)
              const tail = row.items[row.items.length - 1]
              const tailIsLastAssistant = tail.message.role === 'assistant' && tail.index === messages.length - 1
              // Fix — quick-reply buttons must wait for the typewriter reveal
              // to finish (buttons popping in mid-sentence read as broken).
              // A message is still revealing exactly when its id equals
              // animatingMessageId; restored/cached messages never carry
              // that id in the first place, so they're never held back.
              const tailStillRevealing = tailIsLastAssistant && tail.message.id != null && tail.message.id === animatingMessageId
              const quickReplies = tailIsLastAssistant && !tailStillRevealing ? getQuickRepliesForLastMessage() : []
              return (
                <div
                  key={row.key}
                  role="group"
                  aria-label={isUserGroup ? 'You' : 'Personal TrAIner'}
                  className="flex flex-col"
                  data-testid="chat-group"
                  data-role={row.role}
                >
                  {/* DESIGN 2b (31 Oct 2026): a coach group OPENS with a small
                      header — the 22px avatar, the name and the time — and its
                      bubbles run the full column under it. Once per group, as
                      the 26 Sep grouping has it. The name is "Trainer", the
                      coach line's own label: her 10 Oct ruling keeps the
                      handoff's "COACH" off the screen. */}
                  {!isUserGroup && (
                    <div data-testid="chat-group-head" className="mb-2 flex items-center gap-2">
                      <span
                        aria-hidden
                        data-testid="chat-avatar"
                        className="flex size-[22px] shrink-0 items-center justify-center rounded-full text-primary-foreground"
                        style={{ background: COACH_GRADIENT }}
                      >
                        <MessageCircle className="size-[11px]" strokeWidth={2.4} />
                      </span>
                      <span data-testid="chat-group-name" className="text-[0.8125rem] font-semibold" style={{ color: 'var(--role-ai-label)' }}>Personal TrAIner</span>
                      {stamp && (
                        <time dateTime={stamp} data-testid="chat-group-time" className="text-[0.6875rem] leading-none text-muted-foreground">
                          {timeLabel(stamp)}
                        </time>
                      )}
                    </div>
                  )}
                  <div className="flex">
                    <div className={`flex min-w-0 flex-1 flex-col gap-1.5 ${isUserGroup ? 'items-end' : 'items-start'}`}>
                      {row.items.map(({ message: msg, index: i }, k) => {
                        const bodyContent = msg.role === 'user' ? (
                          // HIS WORDS IN THEIR OWN ELEMENT: the bubble also holds the reply arrow and a quote (22 Nov
                          // 2026), and his message stays one piece of text on its own (verify:parked-question reads it so).
                          <span>{stripStreamingTags(msg.content)}</span>
                        ) : isInterrupted(msg) && !msg.content ? (
                          /* Pending placeholder — show loading dots */
                          <div className="flex items-center gap-2 text-muted-foreground">
                            <div className="flex gap-1">
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce" />
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:150ms]" />
                              <span className="inline-block w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-bounce [animation-delay:300ms]" />
                            </div>
                            {isRecalibrating ? (
                              <span className="text-xs">Recalibrating your schedule...</span>
                            ) : (
                              <span className="text-xs">Thinking...</span>
                            )}
                          </div>
                        ) : isInterrupted(msg) && msg.content ? (
                          /* Interrupted/failed with content — show content + retry */
                          <div>
                            <ReactMarkdown components={markdownComponents}>
                              {linkifyBareUrls(stripStreamingTags(msg.content))}
                            </ReactMarkdown>
                            <button
                              className="hit-slop-44 mt-2 flex items-center gap-1.5 text-xs text-primary-text font-medium hover:underline"
                              onClick={() => retryMessage(i)}
                              disabled={isLoading}
                            >
                              {msg.status === 'failed' ? <AlertCircle className="size-3" /> : <RotateCcw className="size-3" />}
                              {msg.status === 'failed' ? 'Response failed — tap to retry' : 'Response interrupted — tap to retry'}
                            </button>
                          </div>
                        ) : (
                          <>
                            <TypewriterMarkdown
                              text={linkifyBareUrls(stripStreamingTags(msg.role === 'assistant' && videoForReply(i).length > 0 ? withoutCantPlayVideos(msg.shownContent ?? msg.content) : (msg.shownContent ?? msg.content)))}
                              active={msg.id != null && msg.id === animatingMessageId}
                              speed={revealSpeed}
                              components={markdownComponents}
                              onDone={() => setAnimatingMessageId(prev => (prev === msg.id ? null : prev))}
                            />
                            {(() => {
                              // "SHOW ME A VIDEO" (his live test, 14 Nov 2026): the link is the app's, built from the
                              // exercise he named, never a URL the coach typed.
                              const videos = videoForReply(i)
                              // Only in the LAST coach message (the lead's second review): an old reply's numbers are not today's ask.
                              // NEVER ON A WORKOUT THE APP IS OFFERING OR HAS SET UP (22 Dec 2026): "4 rounds for time" is its name, and it
                              // drew "Start the stopwatch" under an offer whose own Start runs the right timer.
                              const designed = msg.pendingAction?.kind === 'propose_own_workout' || msg.receipt?.kind === 'propose_own_workout'
                              const suggestion = msg.role === 'assistant' && i === messages.length - 1 && !designed && !waitsForGp(profile) ? parseTimerSuggestion(msg.content) : null
                              const timerButton = suggestion && (
                                <button
                                  type="button"
                                  data-testid={suggestion.kind === 'round' ? 'start-intervals' : 'start-timer'}
                                  data-timer-kind={suggestion.kind}
                                  onClick={() => startSuggestedTimer(suggestion)}
                                  className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/60 px-3.5 text-[0.8125rem] font-medium text-primary-text"
                                >
                                  <Timer className="size-4" aria-hidden />
                                  {timerButtonLabel(suggestion)}
                                </button>
                              )
                              // "OPEN THE PLATE CALCULATOR" (his request 16 Nov 2026): under the app's own "Opened ..." line, a button
                              // to open it again, read back from that line so it survives a reload.
                              // The app's own "Started a 40s countdown." line: a button to open the timer again (timer-request.ts).
                              if (msg.role === 'assistant' && timerLineInReply(msg.content)) return (
                                <button
                                  type="button"
                                  data-testid="open-timer"
                                  onClick={openTimers}
                                  className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/60 px-3.5 text-[0.8125rem] font-medium text-primary-text"
                                >
                                  <Timer className="size-4" aria-hidden />
                                  Open the timer
                                </button>
                              )
                              // START / FINISH, FROM THE APP'S OWN LINE (tidy-up item 13): the same Start as Home's, and Exercise's own Finish.
                              // TIED TO ITS DAY (the lead's review, 5 Dec 2026): a line from an earlier day carries no button, so
                              // yesterday's "Today's session" can never start today's.
                              const sessionBtn = msg.role === 'assistant' && msg.created_at && getLocalDateString(new Date(msg.created_at)) === activeSession.date
                                ? sessionButtonFor(msg.content) : null
                              // And Start re-reads Home's gate at the tap: a day marked missed, rested, swapped or paused since
                              // the line was said opens Exercise and starts nothing.
                              const canStartNow = sessionBtn === 'start' && activeSession.status === 'idle' && !!todayPlan && !!trainingWeek.readOk
                                && !todayStartBlockedBy(trainingWeek.days.find(d => d.date === activeSession.date))
                              if (sessionBtn) return (
                                <button
                                  type="button"
                                  data-testid="chat-session-button"
                                  data-session-button={sessionBtn}
                                  onClick={() => {
                                    if (canStartNow) activeSession.startSession()
                                    if (sessionBtn === 'finish') requestSessionFinish()
                                    window.location.hash = tabHash('exercise')
                                  }}
                                  className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/60 px-3.5 text-[0.8125rem] font-medium text-primary-text"
                                >
                                  {canStartNow ? <><Play className="size-4" aria-hidden />Start it</>
                                    : sessionBtn === 'finish' ? <><Flag className="size-4" aria-hidden />Finish session</>
                                    : sessionBtn === 'exercise' ? 'Open Exercise' : 'Open it'}
                                </button>
                              )
                              const opened = msg.role === 'assistant' ? openTargetInReply(msg.content) : null
                              if (opened) return (
                                <button
                                  type="button"
                                  data-testid="open-screen"
                                  data-open-target={opened.target}
                                  onClick={() => requestOpen(opened.target, opened.kg)}
                                  className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/60 px-3.5 text-[0.8125rem] font-medium text-primary-text"
                                >
                                  {openButtonLabel(opened.target)}
                                </button>
                              )
                              // A SCREEN THE COACH NAMES IS ONE TAP AWAY (18 Nov 2026, open-request.ts): never on a reminder
                              // (it has its own shortcut), and under the timer or video button when there is one.
                              const named = msg.role === 'assistant' && !msg.reminder ? screenNamedInReply(msg.content) : null
                              const namedButton = named && (
                                <button
                                  type="button"
                                  data-testid="open-named-screen"
                                  data-open-target={named}
                                  onClick={() => requestOpen(named, named === 'plate' ? kgInText(msg.content) : null)}
                                  className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/60 px-3.5 text-[0.8125rem] font-medium text-primary-text"
                                >
                                  {openButtonLabel(named)}
                                </button>
                              )
                              if (videos.length === 0) return namedButton ? <div className="flex flex-col items-start">{timerButton}{namedButton}</div> : timerButton
                              return (
                                <div className="mt-2 flex flex-col items-start gap-1.5">
                                  {videos.map(v => (
                                    <a
                                      key={v.exercise}
                                      data-testid="form-video"
                                      href={v.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/60 px-3.5 text-[0.8125rem] font-medium text-primary-text"
                                    >
                                      <PlayCircle className="size-4" aria-hidden />
                                      Find a video on YouTube: {v.exercise}
                                    </a>
                                  ))}
                                  {timerButton}
                                  {namedButton}
                                </div>
                              )
                            })()}
                          </>
                        )
                        const position = positions[k]
                        // Design 2b: the coach's bubbles get 88% of the chat
                        // column (the avatar sits in the group's header now, so
                        // the column is the full width), yours 82%.
                        const widest = isUserGroup ? '82%' : '88%'
                        const offer = offerOf(msg)
                        // An offer restored without its words still asks its question.
                        const leadContent = offer && !msg.content && !isInterrupted(msg)
                          ? <ReactMarkdown components={markdownComponents}>{describeProposalClientSide(offer)}</ReactMarkdown>
                          : bodyContent
                        // REPLY TO THIS MESSAGE (his ruling 22 Nov 2026, "1, build it"): swipe it right, or hold it for
                        // Reply and Copy. Any message with words in it, once they are all in; never a placeholder.
                        const msgKey = msg.id || `msg-${i}`
                        const repliable = !!msg.content && !isInterrupted(msg) && !(msg.id != null && msg.id === animatingMessageId)
                        const gestures = repliable ? replyGestures(() => startReply(msg), () => setMessageMenu(msgKey)) : null
                        const quoted = msg.replyTo ?? null
                        const quotedAt = quoted ? findReplyTarget(messages, quoted) : -1
                        const drawBubble = (inside?: ReactNode) => position && (
                              <div
                                data-testid="chat-bubble"
                                data-position={position}
                                data-role={msg.role}
                                data-reply-key={msgKey}
                                data-flashed={flashedKey === msgKey ? 'true' : undefined}
                                {...(gestures ?? {})}
                                className={`relative min-w-0 px-3.5 py-2.5 text-[0.9375rem] [overflow-wrap:anywhere] [-webkit-touch-callout:none] [@media(pointer:coarse)]:select-none transition-shadow ${
                                  flashedKey === msgKey ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : ''
                                } ${
                                  msg.role === 'user'
                                    ? 'whitespace-pre-wrap border border-border bg-card leading-[1.45] text-card-foreground'
                                    : 'border border-[color:color-mix(in_oklab,var(--primary)_40%,var(--card))] bg-[color:color-mix(in_oklab,var(--primary)_14%,var(--card))] leading-[1.5] text-card-foreground'
                                }`}
                                // A SOFT TINT, NOT THE BRIGHT MINT (Ashley, 16 Oct 2026, "the chat
                                // bubbles colour is too bright"; from three options, "soft tint" over a
                                // muted mint and over plain like yours): the card colour with a hint of
                                // the main colour, the card's own text, and a mint hairline. It replaces
                                // the 27 Sep flat main colour below; the avatar keeps the fade.
                                // WAS: THE COACH'S BUBBLE IS THE FLAT MAIN COLOUR (Ashley,
                                // 27 Sep 2026). Her brief first gave it the avatar's
                                // fade; measured, the fade's darker bottom and lighter
                                // top left long messages under 4.5:1 in Graphite,
                                // Midnight and Frost. From three options she chose one
                                // solid colour, readable in all nine themes. The
                                // avatar keeps the fade.
                                // YOURS IS PLAIN — Ashley, 28 Sep 2026, from three
                                // options, once both bubbles were the same mint and
                                // who said what was down to the side alone: the app's
                                // panel colour and its own text, with the hairline its
                                // panels use, because in the light themes the panel
                                // and the page are almost the same colour.
                                style={{ maxWidth: offer ? '100%' : widest, borderRadius: bubbleRadius(msg.role, position), touchAction: 'pan-y' }}
                              >
                                {/* The reply arrow, fading in beside the bubble as it is swiped (--swipe-p, 0 to 1). */}
                                {repliable && (
                                  <span aria-hidden data-testid="chat-swipe-arrow" className="pointer-events-none absolute -left-8 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-full bg-[color:var(--surface-raised)] text-primary-text" style={{ opacity: 'var(--swipe-p, 0)' }}>
                                    <Reply className="size-3.5" />
                                  </span>
                                )}
                                {/* THE QUOTE OF THE MESSAGE THIS ONE ANSWERS: a tap goes back to it, while it is loaded. */}
                                {quoted && (
                                  <button
                                    type="button"
                                    data-testid="chat-reply-quote"
                                    data-quote-role={quoted.role}
                                    disabled={quotedAt === -1}
                                    onClick={() => jumpToMessage(quotedAt)}
                                    aria-label={`Replying to ${quoted.role === 'assistant' ? 'Personal TrAIner' : 'your message'}: ${quoted.excerpt}. ${quotedAt === -1 ? '' : 'Show it.'}`}
                                    className="mb-1.5 block w-full min-w-0 whitespace-normal rounded-lg border-l-[3px] border-primary bg-[color:color-mix(in_oklab,var(--foreground)_6%,transparent)] px-2.5 py-1.5 text-left disabled:cursor-default"
                                  >
                                    <span className="block text-[0.6875rem] font-semibold text-primary-text">{quoted.role === 'assistant' ? 'Personal TrAIner' : 'You'}</span>
                                    <span className="line-clamp-2 block text-[0.8125rem] leading-snug text-muted-foreground">{quoted.excerpt}</span>
                                  </button>
                                )}
                                {replyLift(i) && <BodyStage place="reply" sex={bodyFor(profile.gender)} exercises={[{ name: replyLift(i)!, sets: 1 }]} />}
                                {leadContent}
                                {inside}
                                {/* THE HOLD MENU: Reply and Copy, anchored to the bubble. */}
                                {messageMenu === msgKey && (
                                  <DropdownMenu open onOpenChange={open => { if (!open) setMessageMenu(null) }}>
                                    <DropdownMenuTrigger asChild>
                                      <span aria-hidden className="pointer-events-none absolute inset-0" />
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align={msg.role === 'user' ? 'end' : 'start'} data-testid="chat-message-menu">
                                      <DropdownMenuItem data-testid="chat-menu-reply" className="min-h-[44px]" onSelect={() => startReply(msg)}>
                                        <Reply className="size-4" /> Reply
                                      </DropdownMenuItem>
                                      <DropdownMenuItem data-testid="chat-menu-copy" className="min-h-[44px]" onSelect={() => { void navigator.clipboard?.writeText(msg.role === 'assistant' ? stripTags(msg.content) : msg.content).catch(() => {}) }}>
                                        <Copy className="size-4" /> Copy
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                )}
                                {/* LISTEN (her 31 Oct 2026 ruling): one per coach bubble, once its words are all in. */}
                                {msg.role === 'assistant' && !isInterrupted(msg) && !(msg.id != null && msg.id === animatingMessageId) && (
                                  <ListenButton messageKey={msg.id || `msg-${i}`} />
                                )}
                                {/* REPORT (20 Nov 2026, for Google Play's rule on AI replies): every finished coach reply. */}
                                {msg.role === 'assistant' && !isInterrupted(msg) && !(msg.id != null && msg.id === animatingMessageId) && (
                                  <ReportReplyButton profileId={profile.id} messageId={msg.id ?? null} replyText={stripTags(msg.content ?? '')} />
                                )}
                              </div>
                        )
                        return (
                          <Fragment key={msg.id || `msg-${i}`}>
                            {/* AN OFFER IS SAID, NOT CARDED (Ashley, 20 Oct 2026,
                                "text + small buttons always"): the question and
                                its facts are this one bubble, its small buttons
                                beneath it. */}
                            {offer ? (
                              <ProposalCard
                                pendingAction={offer}
                                onConfirm={scope => handleConfirmProposal(i, scope)}
                                onReject={() => handleRejectProposal(i)}
                                onAlternative={handleQuickReply}
                                onOfferAgain={offerAgainFor(i)}
                                bubble={facts => drawBubble(facts)}
                                maxWidth={widest}
                              />
                            ) : drawBubble()}
                            {/* The cards keep their own design; only the top
                                margin each carries is dropped, so a card sits
                                4px under its bubble like everything else in
                                the group. */}
                            <div data-testid="chat-cards" className="w-full empty:hidden [&>*:first-child]:mt-0" style={{ maxWidth: widest }}>
                              {/* A REMINDER'S SHORTCUT (her ruling 6 Nov 2026, "Chat, with a
                                  shortcut"): the one tap to the session or to Nutrition she
                                  liked, as a small outline button under the coach's message. */}
                              {/* THE WATCH'S "Log it" (his "Mention it once"): Home's "From your watch" logs it in one tap. */}
                              {msg.role === 'assistant' && carriesWatchMention(msg.content, watchMentionStore) && (
                                <button
                                  type="button"
                                  data-testid="chat-watch-log"
                                  onClick={() => { window.location.hash = tabHash('dashboard') }}
                                  className="mt-1 mr-2 inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium"
                                  style={{ border: '1px solid var(--primary)', color: 'var(--primary)', background: 'transparent' }}
                                >
                                  Log it
                                </button>
                              )}
                              {/* Not over the four answers while they are on screen: their "Feeling good" IS this button (his ruling 4 Dec 2026).
                                  Once he has answered, the way into the session comes back (the lead's review). */}
                              {msg.reminder?.shortcut && !(i === messages.length - 1 && !quickRepliesDismissed && (msg.quickReplies ?? []).includes(READY_YES)) && (
                                <button
                                  type="button"
                                  data-testid="chat-reminder-shortcut"
                                  onClick={() => { if (profile.id) void markMomentAnswered(profile.id, 'tapped', msg.id ?? null, getAppNow(profile.id).getTime()); openStripLink(msg.reminder!.shortcut!) }}
                                  className="mt-1 inline-flex min-h-11 items-center rounded-full px-4 text-sm font-medium"
                                  style={{ border: '1px solid var(--primary)', color: 'var(--primary)', background: 'transparent' }}
                                >
                                  {coachShortcutLabel(msg.reminder.shortcut)}
                                </button>
                              )}
                              {msg.receipt && msg.status !== 'failed' && (
                                <ReceiptCard
                                  title={msg.receipt.title}
                                  rows={msg.receipt.rows}
                                  summary={msg.receipt.summary}
                                  status={msg.receipt.status}
                                  receipt={msg.receipt.result}
                                  // A BLOCK DECISION'S PUT-BACK IS KEPT IN MEMORY ONLY (smart-blocks-controller.ts): drawn only while the
                                  // controller can still do it (gone after a reload or its ten minutes), never a button that cannot work.
                                  undoAvailable={!!msg.receipt.undoToken && isWithinUndoWindow(msg.receipt.resolvedAt ?? null) && (msg.receipt.kind !== 'propose_block_decision' || !!smartBlocks?.canUndo()) && (msg.receipt.kind !== 'propose_readiness_lighter' || !!readiness?.canUndo())}
                                  undoUntil={undoWindowEndsAt(msg.receipt.resolvedAt)}
                                  onUndo={msg.receipt.undoToken ? () => handleUndoReceipt(i) : undefined}
                                  onViewProfile={
                                    msg.receipt.kind === 'memory_goal_saved' ? () => onOpenProfile?.('goals')
                                    : msg.receipt.kind === 'memory_fact_saved' ? () => onOpenProfile?.('facts')
                                    : msg.receipt.kind === 'memory_context_fact_saved' ? () => onOpenProfile?.('context')
                                    : undefined
                                  }
                                  onViewGrocery={msg.receipt.kind === 'grocery_item_added' || msg.receipt.kind === 'grocery_day_added' || msg.receipt.kind === 'grocery_item_removed' ? onOpenGrocery : undefined}
                                  onViewDashboard={msg.receipt.kind === 'water_logged' ? onOpenDashboard : undefined}
                                  onViewExercise={msg.receipt.kind === 'steps_logged' || msg.receipt.kind === 'propose_train_today' || (msg.receipt.kind === 'propose_own_workout' && msg.receipt.rows.some(r => /^started/.test(r.detail))) ? onOpenExercise : undefined}
                                  tone={msg.receipt.kind === 'water_logged' ? 'water' : undefined}
                                />
                              )}
                              {/* A DESIGNED CIRCUIT RUNS ON THE ROUND TIMER (workout-designer.md item 2): every station is a work and
                                  rest interval, his own get-ready countdown first, and the round is tagged with the workout's name
                                  and day, so its end logs it in one tap under that name (planned-rounds.ts). */}
                              {msg.receipt?.kind === 'propose_own_workout' && msg.status !== 'failed' && msg.receipt.result?.circuit?.date === activeSession.date && msg.receipt.undoToken && !waitsForGp(profile) && (() => {
                                const cc = msg.receipt.result!.circuit!
                                return (
                                  <button
                                    type="button"
                                    data-testid="start-circuit"
                                    onClick={() => {
                                      if (liveTimer) { openTimers(); return }
                                      // EACH FORMAT RUN HONESTLY (circuit scoring): an AMRAP counts down with a tally, an EMOM a minute a
                                      // station, a For Time counts up to its cap (circuitRoundConfig).
                                      timers.startRound(circuitRoundConfig(cc, intervalLeadIn), 'plan')
                                      timers.setRoundFullScreen(true)
                                      window.location.hash = tabHash('tools')
                                    }}
                                    className="mt-2 inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/60 px-3.5 text-[0.8125rem] font-medium text-primary-text"
                                  >
                                    <Timer className="size-4" aria-hidden />
                                    {liveTimer ? timerRunningLine(liveTimer) : `${circuitPillShape(cc)} · ${startLabel(intervalLeadIn)}`}
                                  </button>
                                )
                              })()}
                              {msg.clarification && msg.status !== 'failed' && (
                                <ClarificationCard
                                  // ONE CARD PER QUESTION. An answer can lead to a second
                                  // question on the same message ("3x8" -> "What weight?"),
                                  // and a card reused across them kept its answered state:
                                  // the weight question rendered with no box and no taps,
                                  // the loop again (found driving her "rdl", 20 Oct 2026).
                                  key={msg.clarification.resolverId}
                                  contextLines={msg.clarification.contextLines}
                                  prompt={msg.clarification.prompt}
                                  options={msg.clarification.options}
                                  answerPlaceholder={msg.clarification.answerPlaceholder}
                                  onChoose={async value => {
                                    if (navigator.vibrate) navigator.vibrate(10)
                                    await handleClarificationChoice(i, value)
                                  }}
                                />
                              )}
                              {/* Retry button for interrupted messages without content */}
                              {isInterrupted(msg) && !msg.content && !isLoading && (
                                <button
                                  className="hit-slop-44 mt-2 flex items-center gap-1.5 text-xs text-[color:var(--role-warn)] hover:underline"
                                  onClick={() => retryMessage(i)}
                                >
                                  <RotateCcw className="size-3" />
                                  Response interrupted — tap to retry
                                </button>
                              )}
                            </div>
                          </Fragment>
                        )
                      })}
                    </div>
                  </div>
                  {/* Your group's time stays under its last bubble; the coach's is in its header (2b). */}
                  {isUserGroup && stamp && (
                    <time
                      dateTime={stamp}
                      data-testid="chat-group-time"
                      className="mt-1 self-end text-[0.6875rem] leading-none text-muted-foreground"
                    >
                      {timeLabel(stamp)}
                    </time>
                  )}
                  {quickReplies.length > 0 && (
                    // Design 2b: 40px pills on one line each, a violet hairline, no fill.
                    <div data-testid="chat-quick-replies" className="mt-2 flex flex-wrap gap-2">
                      {quickReplies.map(option => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => handleQuickReply(option)}
                          className="hit-slop-44 min-h-[40px] max-w-full rounded-full border px-[15px] py-1.5 text-left text-[0.8125rem] font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground active:bg-accent/80"
                          style={{ borderColor: 'color-mix(in oklab, var(--role-ai-accent) 45%, transparent)' }}
                        >
                          {option}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
            {/* ONE WAY TO TRY AGAIN (1 Nov 2026, whole-app test #31): a failed reply already carries its own
                "tap to retry" in its bubble, so this one shows only when the last message has none. */}
            {!isLoading && lastFailedInput && !(messages.length > 0 && messages[messages.length - 1].role === 'assistant' && isInterrupted(messages[messages.length - 1])) && (
              <div className="flex justify-start">
                <button
                  type="button"
                  onClick={() => {
                    const retryText = lastFailedInput
                    setLastFailedInput(null)
                    setInput(retryText)
                  }}
                  className="flex items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive hover:bg-destructive/10 transition-colors min-h-[44px] min-w-[44px]"
                >
                  <span>Response failed — tap to retry</span>
                </button>
              </div>
            )}
          </div>
        </div>
        {showScrollPill && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-10">
            <button
              type="button"
              onClick={() => {
                scrollToBottom(true)
                setShowScrollPill(false)
                isNearBottomRef.current = true
              }}
              className="flex items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-2 text-xs shadow-lg hover:opacity-90 transition-opacity min-h-[44px] min-w-[44px]"
            >
              <ArrowDown className="size-3.5" />
              <span>Jump to latest</span>
            </button>
          </div>
        )}
      </div>
      {/* The composer is the screen's last row (design 2a): in the flow, on
          the tab bar, so it can never sit on the thread. The pill inside is
          unchanged — room for two lines, a visible mint send target. */}
      <div
        ref={composerBoxRef}
        data-testid="chat-composer"
        className="shrink-0 px-3 py-2"
      >
      {/* DESIGN 2b (31 Oct 2026): a 52px pill, and since 6 Nov 2026 ONE button in
          it (her WhatsApp ruling): the mic while the box is empty, send once
          there is text. Where the phone cannot listen, it is always send. */}
      {/* REPLYING TO (22 Nov 2026): who said it and its first words, and an X that takes the reply away. */}
      {replyingTo && (
        <div data-testid="chat-reply-strip" data-quote-role={replyingTo.role} className="mb-1.5 flex items-center gap-2 rounded-xl border-l-[3px] border-primary bg-[color:var(--surface-raised)] pl-3">
          <div className="min-w-0 flex-1 py-1.5">
            <div className="text-[0.75rem] font-semibold text-primary-text">
              {replyingTo.role === 'assistant' ? 'Replying to Personal TrAIner' : 'Replying to your message'}
            </div>
            <div className="truncate text-[0.8125rem] text-muted-foreground">{replyingTo.excerpt}</div>
          </div>
          <button
            type="button"
            data-testid="chat-reply-cancel"
            aria-label="Cancel the reply"
            onClick={() => { setReplyingTo(null); composerRef.current?.focus() }}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      {photo && (
        <div data-testid="chat-photo-attached" className="mb-1.5 flex items-center justify-between gap-3 px-2 text-[0.8125rem] text-muted-foreground">
          <span>Photo attached. It is read once and not kept.</span>
          <button type="button" onClick={() => setPhoto(null)} className="inline-flex min-h-[44px] items-center font-semibold text-primary-text">Remove</button>
        </div>
      )}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        data-testid="chat-photo-input"
        onChange={async e => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          const prepared = await preparePhoto(file)
          if (prepared) setPhoto(prepared)
        }}
      />
      <div data-testid="chat-composer-pill" className="flex min-h-[52px] items-end gap-1.5 body-bar rounded-[26px] py-[3px] pl-1 pr-[3px]">
        <button
          type="button"
          data-testid="chat-photo-button"
          aria-label="Add a photo of a meal, menu or label"
          onClick={() => photoInputRef.current?.click()}
          className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground"
        >
          <Camera className="size-5" />
        </button>
        <Textarea
          ref={composerRef}
          data-tester-shot-mask
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={speech.isListening ? 'Listening…' : speech.isSupported ? 'Tap the mic, or type…' : 'Ask about your plan or request changes...'}
          className="min-h-[44px] flex-1 resize-none border-0 bg-transparent px-0 py-2.5 text-[0.875rem] shadow-none focus-visible:ring-0"
          rows={1}
        />
        {/* keepsComposerFocus: tapping send used to leave focus on <body> —
            measured on the onboarding composer, identical shape here — which
            is a phone putting the keyboard away between every message. */}
        {!showMic && (
          <Button
            data-chat-send
            data-composer-lead=""
            {...keepsComposerFocus}
            onClick={() => { sendMessage(); refocusComposer(composerRef.current) }}
            disabled={(!input.trim() && !photo) || isLoading}
            size="icon"
            variant="default"
            className="hit-slop-44 size-11 shrink-0 rounded-full glow-mint-box"
            aria-label="Send message"
          >
            <Send className="size-[17px]" />
          </Button>
        )}
        {showMic && (
          <Button
            type="button"
            variant={speech.isListening ? 'destructive' : 'default'}
            size="icon"
            {...keepsComposerFocus}
            onClick={handleMicClick}
            data-composer-lead=""
            onPointerDown={() => {
              // Long-press (700ms) toggles the on-screen voice-debug trace —
              // see the TEMPORARY diagnostic comment above voiceDebugOn.
              // A press-and-hold that doesn't need devtools is the whole
              // point: this has to be reachable on a phone in the field.
              micLongPressTimerRef.current = window.setTimeout(() => {
                micLongPressFiredRef.current = true
                setVoiceDebugOn(prev => {
                  const next = !prev
                  localStorage.setItem('fitplan_voice_debug', next ? '1' : '0')
                  if (!next) setVoiceDebugLines([])
                  return next
                })
              }, 700)
            }}
            onPointerUp={() => { if (micLongPressTimerRef.current) window.clearTimeout(micLongPressTimerRef.current) }}
            onPointerLeave={() => { if (micLongPressTimerRef.current) window.clearTimeout(micLongPressTimerRef.current) }}
            aria-label={speech.isListening ? 'Stop voice input' : 'Start voice input'}
            title={speech.isListening ? 'Stop voice input' : 'Start voice input (hold to toggle debug trace)'}
            className={cn('hit-slop-44 size-11 shrink-0 rounded-full glow-mint-box', speech.isListening && 'animate-pulse')}
          >
            <Mic className="size-[17px]" />
          </Button>
        )}
      </div>
      {speech.permissionError && (
        <p className="mt-1.5 text-[0.6875rem] text-muted-foreground">{speech.permissionError}</p>
      )}
      {voiceDebugOn && (
        <div className="mt-2 rounded-xl bg-[color:var(--surface-deep)] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[0.8125rem] font-semibold text-muted-foreground">
              Voice debug trace — hold mic to turn off
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                className="text-[0.625rem] text-primary-text glow-mint"
                onClick={async () => {
                  try { await navigator.clipboard.writeText(voiceDebugLines.join('\n')) } catch { /* clipboard unavailable — lines are still on screen to copy manually */ }
                }}
              >
                Copy
              </button>
              <button type="button" className="text-[0.625rem] text-muted-foreground" onClick={() => setVoiceDebugLines([])}>Clear</button>
            </div>
          </div>
          <div className="max-h-40 overflow-y-auto font-mono text-[0.625rem] leading-[1.4] text-muted-foreground">
            {voiceDebugLines.length === 0
              ? <p className="italic">No events yet — tap the mic and speak.</p>
              : voiceDebugLines.map((l, i) => <p key={i} className="break-all">{l}</p>)}
          </div>
        </div>
      )}
      </div>
    </div>
  )
}
