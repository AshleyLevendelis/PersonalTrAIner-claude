import { requestOpen } from '../src/lib/open-request'
// ---------------------------------------------------------------------------
// THE TOUR, AGAINST THE REAL SCREENS.
//
// `verify:tour` (drive.mjs / main.tsx) drives the tour against STUB targets:
// divs carrying the right `data-tour` keys. That proves the tour's behaviour
// — measuring, gating, blocking, persistence, resume — and its own README is
// explicit that it proves nothing about whether those keys are attached to
// the right things, or whether a spotlight sized to the real Dashboard hero
// actually lands on it.
//
// This closes that half. Real Dashboard, real NutritionDisplay, real MealPlan,
// real ExerciseTab, real ToolsTab, real BottomTabBar, a real generated
// mesocycle, and the real AppTour over the top.
//
// WHY NOT MOUNT App.tsx ITSELF, which would be more faithful still: the tour
// only runs when `tourArmed` is true, and that flag is component-local state
// set at exactly one call site — the moment onboarding SUCCEEDS. A restored
// session never arms it (deliberately: a month-old user must not be handed a
// tour of a plan they know). So booting App gives a tour that never starts,
// and the only ways past it are driving the model through onboarding, which
// is unreachable from here, or patching the flag, which is testing a
// different app.
//
// WHAT IS COPIED RATHER THAN REAL, stated so the result is not overread:
// App.tsx's own `<div data-tour="settings">` wrapper around <ProfileMenu>.
// It lives in App.tsx, not a component, so it is reproduced below verbatim
// — the same fixed positioning and the same child. `test:app-tour` is what
// holds the real one; if these two ever disagree, believe that gate.
// ---------------------------------------------------------------------------

import { setPlanPausedSince, setPlanPauseHandler } from '../src/lib/plan-pause'
import { dueDatePauseSince } from '../src/lib/health-conditions'
import { swapOnScreen } from '@/lib/screen-swap'
import { useKeptPlanSender } from '@/hooks/useKeptPlanSender'
import { banOnScreen } from '@/lib/screen-ban'
import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'

import { setSupabaseClient } from '@/lib/supabase'
import { makeFakeSupabase, type Db } from './fake-supabase'
import { fromSource } from '@/lib/plan-source'
import { generateMesocycle, setRandomSource, resetRandomSource } from '@/lib/exercise-plan'
import { seededRngFromKey } from '@/lib/seeded-random'
import { resolveLoadFields } from '@/lib/warmup'
import { computeTargets, retargetAfterWeighIn } from '@/lib/nutrition-targets'
import { targetsMoved } from '@/lib/coach-voice'
import { getPools, setMealPick, clearMealPick } from '@/lib/meal-store'
import { persistResizedPools, verifyProposal, type PoolOption } from '@/lib/meal-generation'
import { fitDishToBudget } from '@/lib/meal-library'
import { checkMealRefit } from '@/lib/meal-refit'
import { useFatLossTrend } from '@/hooks/useFatLossTrend'
import { computeMealMacros } from '@/lib/food-db'
import { useAppRoute, tabHash, type Tab } from '@/lib/app-route'
import { saveActiveSessionRecord } from '@/lib/active-session-store'
import type { UserProfile, MacroTargets } from '@/lib/types'

import { Dashboard } from '@/components/Dashboard'
import { NutritionDisplay } from '@/components/NutritionDisplay'
import { ShowNumbersContext } from '@/lib/show-numbers'
import { ExerciseTab } from '@/components/exercise/ExerciseTab'
import { getActiveAdaptationsChecked, endAdaptationEarly, type PlanAdaptationRow } from '@/lib/plan-adaptations-store'
import { loadPlanEditContext } from '@/lib/plan-edit-context'
import { ToolsTab } from '@/components/ToolsTab'
import { BottomTabBar } from '@/components/BottomTabBar'
import { ProfileMenu } from '@/components/ProfileMenu'
import { OfflineStatusIndicator } from '@/components/OfflineStatusIndicator'
import { AppTour } from '@/components/AppTour'
import { tourStepsFor } from '@/lib/app-tour-steps'
import { isPhoneApp } from '@/lib/steps-store'
// The app's own provider tree. Not decoration: useActiveSession throws
// outside its provider, and the tour's exercise stops render inside
// components that call it. A harness missing a provider is a harness whose
// verdict is about the harness.
import { AppearanceProvider } from '@/hooks/useAppearance'
import { ActiveSessionProvider } from '@/hooks/useActiveSession'
import { TimersProvider } from '@/hooks/useTimers'
import { noteGpHold } from '@/lib/gp-hold-now'
import { noteRunner } from '@/lib/timed-run'
import { BottomDockHeightProvider } from '@/hooks/useBottomDockHeight'
import { BottomDock } from '@/components/BottomDock'
import { setDevClockOverride } from '@/lib/dev-clock'
import { formatRampSets } from '@/lib/session-derive'
import { getActiveMesocycleWeek } from '@/lib/calculations'
import { getExerciseId, getExerciseEntry, EXERCISE_DATABASE, contraindicatedJoints, isIndicatedFor } from '@/lib/exercise-db'
import { isBodyweightRepLift } from '@/lib/todays-card-weights'
import { estimateDaySeconds, optionalFillerSeconds } from '@/lib/session-duration'
import { prescribeLoad, isExternallyLoaded, takesPlateCalculator } from '@/lib/load-prescription'
import { buildRestartedPlan } from '@/lib/plan-restart'
import { ANCHOR_ISO, anchorDate, anchorNowMs, daysAgo, iso as isoOf, nearestAnchorDate } from './anchor.mjs'
import '@/index.css'
import './fake-health'
import './fake-strap'
import { computeMealMacros } from '@/lib/food-db'
import { buildRotation, assembleRotationDay, rotationIndexFor, pinsFromPicks } from '@/lib/meal-rotation'
import { useMealDays } from '@/hooks/useMealDays'
import { dayVerdictLabel as nwDayVerdictLabel } from '@/lib/meal-generation'
import { gradeDay as nwGradeDay, gradeWeek as nwGradeWeek, weekVerdictWords as nwWeekWords } from '@/lib/meal-day-grade'
import { takeRequestedGroceryDays } from '@/lib/app-route'
import { useMealPlanActions } from '@/hooks/useMealPlanActions'
import { SLOT_LABEL as MEAL_SLOT_LABEL } from '@/components/MealPlan'
import { useServablePools } from '@/hooks/useServablePools'
import { markRestrictionBreakers } from '@/lib/meal-restriction-check'
import { compileFoodDislikes, compileKitStatements, kitFactsIn } from '@/lib/fact-compiler'
import { makeKitController } from '@/lib/kit-change'
import { profileWithKit } from '@/lib/kit-list'
import { planDaysInWindow } from '@/lib/plan-guard'
import type { UserFactRow } from '@/lib/memory-store'
import { getAllItems as getAllGroceryItems, refreshGroceryDays, subscribeGroceryStore } from '@/lib/grocery-store'
import { computeSlotBudgets } from '@/lib/meal-generation'
import { topUpPlan, topUpOffer, topUpMealPlan, previewTopUpStart, isTopUpDismissed, dismissTopUp } from '@/lib/meal-top-up'
import { MEAL_LIBRARY } from '@/lib/meal-library-data'
// The app's own root boundary, as main.tsx mounts it (verify:chunk-reload reads what it shows).
import { AppErrorBoundary } from '@/components/AppErrorBoundary'
import { readNextSet, nextSetLabel } from '@/lib/next-set-label'
import { watchNowFrom } from '@/lib/watch-session'
import { constraintProfile, effectiveConstraints } from '@/lib/effective-constraints'
import { getAppNow } from '@/lib/dev-clock'
// THE LOG SET BUTTON AND THE WATCH'S "NOW", as the app works them out (11 Dec 2026, verify:reps-cap): readNextSet over
// one exercise's row (the tab's button reads the same over the tab), nextSetLabel for the button's words, watchNowFrom
// for the watch. Reads the screen; chooses nothing.
const rowOf = (name: string) => [...document.querySelectorAll<HTMLElement>('[data-exercise-name]')].find(r => r.dataset.exerciseName === name) ?? null
;(window as unknown as { __nextSetForTest: unknown }).__nextSetForTest = (name: string) => {
  const row = rowOf(name)
  const next = row ? readNextSet(row) : null
  return next ? { label: nextSetLabel(next), now: watchNowFrom(next, [{ id: name, name }]) } : null
}

const KNEE_EASE = new URLSearchParams(location.search).get('kneeease') === '1'
/** ?adaptread=fail: the running ease-off read fails, as App holds it (the lead's re-review of f88f3f0, item 2): not known. */
const ADAPT_READ_FAILS = new URLSearchParams(location.search).get('adaptread') === 'fail'
const kneeEaseRow = (profileId: string) => {
  const end = anchorDate(); end.setDate(end.getDate() + 2); end.setHours(12, 0, 0, 0)
  const start = anchorDate(); start.setDate(start.getDate() - 12)
  return { id: 'knee-ease', profile_id: profileId, kind: 'injury', status: 'active', injury_code: 'knees', equipment_override: null,
    starts_at: start.toISOString(), expires_at: end.toISOString(), created_at: start.toISOString() }
}
const PROFILE_ID = '00000000-0000-4000-8000-00000000t0ur'.replace('t0ur', '0001')

// PINNED BEFORE ANYTHING RENDERS — 14 Sep 2026. This is what makes a run
// repeatable: every `getAppNow` in the app reads this override, so "today" is
// the anchor rather than the machine's calendar. Proven necessary by running
// one driver under two timezones a day apart and getting 0 failures in one and
// 2 in the other, on identical code. Doing it HERE rather than in each driver
// means all 37 inherit it and none can forget.
//
// ?today=YYYY-MM-DD — THE ONE SANCTIONED WAY A DRIVER MOVES "TODAY", added
// 14 Sep 2026. Some screens only exist on a day that holds a particular kind
// of session: the warm-up ramp renders on TODAY'S card and only a loaded main
// lift has one, so a driver checking the ramp has to stand on such a day. It
// used to do that by writing the dev-clock key itself before navigation — which
// this file then silently overwrote the moment it ran, leaving three drivers
// pinning a day the app never adopted.
//
// The value a driver passes comes from `nearestAnchorDate` off a day this file
// PUBLISHED (see __rampTarget below), so it is still derived from the anchor and
// never from the machine's calendar — test:harness-clock §4 pins that.
//
// NOTE WHAT THIS DOES NOT MOVE: the plan's shape. `todayIdx` below stays on the
// anchor, so which weekdays train and what is on them is identical in every run.
// The parameter changes which of those days you are standing on, nothing else —
// otherwise pinning a day would reshape the week and move the day you were
// aiming at.
const TODAY_ISO = new URLSearchParams(location.search).get('today') ?? ANCHOR_ISO
// ?clock=HH:MM — the time of day on the anchor, for the pace lines ("behind"
// depends on the hour). Noon when absent, as every run before 9 Oct 2026 was.
// Still the app's own seam (the dev clock), never the machine's.
const CLOCK = new URLSearchParams(location.search).get('clock')
const WEIGH_IN_ANCHOR = new URLSearchParams(location.search).get('anchor') === '1'
const WEIGH_IN_HELD = new URLSearchParams(location.search).get('held') === '1'
setDevClockOverride(PROFILE_ID, TODAY_ISO, CLOCK)
// ?joined=today — the account was made today (no pace line is said that day).
// ?firstlifts=1 — THE FIRST-SESSION LIFTS CARD (his "Ask at the first session", 14 Nov 2026): a plan made today and
// nothing ever logged, the only state the card is for. Chosen as INPUT (when the plan began, what the log holds).
const FIRST_LIFTS = new URLSearchParams(location.search).get('firstlifts') === '1'
const JOINED_TODAY = new URLSearchParams(location.search).get('joined') === 'today' || FIRST_LIFTS
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// TODAY MUST BE A TRAINING DAY or the tour legitimately drops its set stop
// (setStepSkipped) and the run proves nothing about the gated step. The four
// available days are relative to the weekday rather than hard-coded Mon-Thu,
// so the gate is still exercised wherever "today" falls. Still a realistic
// 4-day split, not "every day available".
//
// RELATIVE TO THE ANCHOR, NOT THE REAL WEEKDAY (14 Sep 2026). The intent above
// is unchanged and still holds — today is always a training day. What changed
// is that it is always the SAME training day, so the plan every driver reads
// stops being reshaped once a night.
const todayIdx = anchorDate().getDay()
// ?freetoday=1 — YESTERDAY TRAINS AND TODAY DOES NOT, for verify:moved-edit
// (9 Oct 2026). The only way to stand ON a session that was moved: the driver
// moves yesterday's missed session onto today through the app's own "What
// happened?" sheet and then edits it. Nothing about the move is seeded — the
// fixture chooses the week's shape and the app does the rest. Off by default,
// so every existing run of this harness is unchanged.
const FREE_TODAY = new URLSearchParams(location.search).get('freetoday') === '1'
// ?classlift=1 — THE PANEL'S MUAY THAI WEEK (verify:class-day-heavy, his 20 Dec 2026 "Heavy on class days"): lifting on
// Monday, Tuesday, Thursday and Friday, so with ?muay=1 two lifting days carry a class. The fixture chooses the days; the
// app chooses which carries the heavy legs.
const CLASS_LIFT = new URLSearchParams(location.search).get('classlift') === '1'
// The next Monday and Tuesday after the anchor, published so the class-day driver stands on days the page worked out.
;(window as unknown as { __classLiftDays: unknown }).__classLiftDays = (() => {
  const next = (dow: number) => { const d = anchorDate(); d.setDate(d.getDate() + ((dow - d.getDay() + 7) % 7 || 7)); return isoOf(d) }
  return { monday: next(1), tuesday: next(2) }
})()
// ?seven=1: all seven days chosen (25 Dec 2026, restDayForSeven); the generator decides which one rests.
// &sunday=1 with it: a plan built before the rule, whose week still trains the Sunday (his Saturday's own session, on the Sunday too).
const LAST_PULL = new URLSearchParams(location.search).get('lastpull') === '1'
const SEVEN = new URLSearchParams(location.search).get('seven') === '1'
// ?seven=six: the same person having chosen Monday to Saturday, so Sunday rests because they chose it.
const SIX = new URLSearchParams(location.search).get('seven') === 'six'
const SUNDAY_TRAINED = new URLSearchParams(location.search).get('sunday') === '1'
const availableIdx = new Set(LAST_PULL ? [todayIdx, (todayIdx + 2) % 7, (todayIdx + 4) % 7] : SEVEN ? [0, 1, 2, 3, 4, 5, 6] : SIX ? [1, 2, 3, 4, 5, 6] : CLASS_LIFT ? [1, 2, 4, 5] : FREE_TODAY
  ? [(todayIdx + 6) % 7, (todayIdx + 2) % 7, (todayIdx + 4) % 7, (todayIdx + 5) % 7]
  : [todayIdx, (todayIdx + 2) % 7, (todayIdx + 4) % 7, (todayIdx + 5) % 7])

// ?absurd=1 — the weight-plausibility check, on the screen it argues on.
//
// Two things it needs that the default harness does not have: a STATED
// dumbbell ceiling, so the warning takes its "you told me" branch rather
// than quoting the app's own table, and a row whose implement is known and
// small. The row is seeded as Additional Work below, which is the weakest
// link in the wiring (it reaches SetGrid through a different parent from
// the plan rows) and, unlike the plan, is the same exercise on every
// weekday. Off by default, so every existing run of this harness is
// unchanged.
// ?thursday=1 — A PLAN THAT BEGAN ON A THURSDAY EVENING, so a Monday-to-Sunday strip holds two plan weeks.
//
// Written 6 Oct 2026 (docs/plans/week-boundaries.md). The default plan is made at midnight on a MONDAY,
// so every strip sits inside one plan week and the two sampling moments of a date ("now" and "noon") always
// agree: the harness could never show where one training week ends and the next begins. This plan is made
// on the Thursday before the anchor at 18:30, which puts the anchor (a Wednesday) on the LAST day of week 1
// and the strip's Thursday on the first day of week 2.
//
// And week 2 trains on a different weekday: Friday's session sits on Saturday from the second week on (a
// schedule change that took effect after the plan began, which is how a plan comes to hold weeks with
// different weekdays). Without that, week 1's days and week 2's are the same list of weekdays and nothing a
// strip does with the wrong week could be told from the right one. The INPUT is chosen here; what the
// strip makes of it is the app's.
const THURSDAY = new URLSearchParams(location.search).get('thursday') === '1'
// ?effort=easy|kept|deload|ask — HOW A LIFT FELT, AND TODAY'S WEIGHT AGAINST THE PLAN'S WEEK (11 Nov 2026, his ruling
// "One tap per lift"). The INPUT is one earlier session of a loaded lift that is on today's card, seven days ago (so
// it sits in the plan week BEFORE today's), and the plan's age; what the card makes of it is the app's.
//   easy   - that session at the plan's own number for its week, every set at the bottom of the range, "too easy"
//            kept on its last set. Today must start heavier and run the find-your-weight search.
//   kept   - the same session with no answer, in a plan 72 days old: weeks 10 and 11, two loading weeks whose numbers
//            differ on today's lifts (shrugs 22 -> 24 kg; in blocks 1 and 2 this day's dumbbell lifts hold their weight
//            and add reps). Done as written, so today takes the plan's number for THIS week.
//   deload - the plan is 79 days old, so today is week 12, a deload; the session, in week 11, is 5 kg over the plan.
//            (Moved 16 Nov 2026 from 23 days: week 4's lifts are now the same light dumbbell lifts as weeks 1-3, all
//            10 kg or under, below the fixture's floor.)
//            Today must be lighter than that session, and must not ask how it felt.
//   back   - the plan is 30 days old: today is the first week of the next block and the session was in the deload
//            week, at the deload's own number. Today must be this block's weight, not the deload's.
//   ask    - no earlier session: the page for logging a lift's sets and answering the question.
const EFFORT = new URLSearchParams(location.search).get('effort')
//   top    - (11 Dec 2026, verify:load-session) the 'kept' week, every set at the TOP of the range, no answer: today
//            must step up, and the card's line says why (progression-engine.ts stepsEarned).
//   easyask - (19 Dec 2026, verify:easy-ask, his playbook) the 'top' session with its LAST set 3 reps past the top:
//            clearly too easy, so the card asks which step to take today.
const EFFORT_PLAN_AGE = EFFORT === 'deload' ? 79 : EFFORT === 'back' ? 30 : (EFFORT === 'kept' || EFFORT === 'top' || EFFORT === 'easyask') ? 72 : 0
// ?away=N — COMING BACK AFTER N DAYS AWAY (8 Oct 2026, layoff.ts). The last working
// session is N days before today, on a loaded lift of today's own session, logged at the
// plan's weight with EVERY set at the top of the range — so without the break the card
// would add an increment, and the break is what must take it away. The plan is made N+9
// days ago so it is past its first week (progression is off in week 1). The fixture's
// usual squat two days ago is left out, or there would be no break at all. The INPUT is
// chosen here; what the card makes of it is the app's.
const AWAY = Math.max(0, Number(new URLSearchParams(location.search).get('away') ?? '0') || 0)
const ABSURD = new URLSearchParams(location.search).get('absurd') === '1'
// ?away=N&trained=1 — ONE LIFT AWAY WHILE TRAINING WENT ON (18 Nov 2026, liftLayoff): the same old session on the
// target lift, PLUS a working session on another lift two days ago, so there is no break in training at all and only
// the target lift is stale. INPUT only.
const TRAINED = new URLSearchParams(location.search).get('trained') === '1'
// The plan is made N+9 days ago so it is past its first week, and moved a week further back when that would put today in a
// DELOAD week (every 4th): a deload's lighter loads are not "last time's weight", so a break measured on one tests the
// deload, not the break. Found 16 Nov 2026: away=12 lands in week 4, and once exercises stopped changing inside a block
// (his ruling that day) week 4's row was the same light 10kg row, under the fixture's 10kg floor, so no target existed.
function awayPlanAge(away: number): number {
  let age = away + 9
  while ((Math.floor(age / 7) + 1) % 4 === 0) age += 7
  return age
}
const LEG_CURL = new URLSearchParams(location.search).get('legcurl') === '1'
// ?offstyle=1 — A FULL GYM AND A FUNCTIONAL TRAINEE, which is the only pairing
// where the swap shortlist has anything to demote. Ashley, 18 Sep 2026: offered
// two sliders and a band for her leg curl while standing next to the machine,
// because all three machine leg curls are tagged bodybuilding. Off by default
// so every existing run of this harness is unchanged.
//
// FULL GYM IS LOAD-BEARING, not scenery: at home_gym there are no machines to
// demote and the driver would measure an empty group as a pass.
const OFF_STYLE = new URLSearchParams(location.search).get('offstyle') === '1'
// ?finisher=1 — A POST-SESSION FINISHER ON A TRAINING DAY, for verify:finisher.
//
// The default profile's conditioning lands on REST days, where TodayPanel
// shows the recovery card and FinisherRow is never rendered at all — so the
// row Ashley reported truncated (14 Sep 2026) could not appear here. Measured
// across four goal/preference pairs before picking this one: fat_loss with
// conditioning_preference 'enjoy' is where the generator actually puts a
// finisher after a session, rather than hand-seeding a row, which would have
// proved only that a string written here renders. Same reasoning as ?legcurl.
const FINISHER = new URLSearchParams(location.search).get('finisher') === '1'
// ?mobility=1 — A DAY THAT ALREADY HAS ITS CARDIO AND STILL RAN SHORT, for
// verify:mobility-filler (23 Sep 2026). Only a thin pool on a cardio-loving
// profile produces one, so the inputs are one of the grid's own measured
// offenders' shape — full gym, a shoulder injury, 90+ minutes, bodybuilding,
// beginner, fat loss, high recovery, loves cardio — and the plan is generated,
// never hand-built: the driver finds the day by asking the page. Chosen by
// running the harness's own day pattern and seed across 108 variants, not by
// guessing — the first guess (30-45) gave the live week no such day at all.
const MOBILITY = new URLSearchParams(location.search).get('mobility') === '1'
const MOBILITY_SEED = '0'
// ?sam=1 — THE TESTER'S PROFILE (test log H4), for verify:day-length. Minimalist
// kit, bodybuilding, four days, 30-45 minutes, intermediate, fat loss, and a
// shoulder flag. It is the profile where a day's printed length was "9 sets ·
// ~37 min" over seven working sets, a 30-minute walk the engine had made a
// SEPARATE session was drawn as the session's "Finisher", and "Shoulders & Abs"
// carried "not a bug, just a real gap". The plan is generated, never
// hand-built: the driver asks the page which day holds what.
const SAM = new URLSearchParams(location.search).get('sam') === '1'
// ?kit=1 — THE KIT LIST ON THE EXERCISE TAB (runs 7-10, H34). The tab is handed the app's own kit controller
// (kit-change.ts makeKitController) over this page's plan and fake database, and the SAVED profile is derived from
// the remembered facts with the app's own functions — App's two lines, reproduced, nothing else. With ?sam=1 it is
// Sam's own setup: the minimalist guess, nothing said about the kit.
const KIT = new URLSearchParams(location.search).get('kit') === '1'
const EMPTY_MEALS = new URLSearchParams(location.search).get('emptymeals') === '1'
// A PLAN PAUSE (his "Add a pause"): ?paused=YYYY-MM-DD is the INPUT, the date the pause began; the page mirrors it
// into the app's one store exactly as App.tsx does, and nothing else.
const PAUSED_FROM = new URLSearchParams(location.search).get('paused')
const PREGNANT = new URLSearchParams(location.search).get('pregnant') === '1'
const DUE_DATE = new URLSearchParams(location.search).get('due')
// ?weighin=81.7 — THE LATEST WEIGH-IN ISN'T THE WEIGHT THE TARGETS USE (runs 7-10, M58). App works targets out from an
// anchored 7-day weight that moves only when the average does; the raw reading is a display fact. INPUT only: the
// anchor stays the profile's 80 kg, as App's would after one heavier morning.
const WEIGHIN = new URLSearchParams(location.search).get('weighin')
// ?macromode=dynamic — targets that move with the training day (the app's DYNAMIC_CSCS mode). INPUT only.
const DYNAMIC_MACROS = new URLSearchParams(location.search).get('macromode') === 'dynamic'
// ?muay=1: Muay Thai on Tuesday and Thursday evenings, as Ashley said it in
// setup (verify:sport-fuel, 7 Nov 2026). Input only: the plan and the targets
// work out what it means.
const MUAY = new URLSearchParams(location.search).get('muay') === '1'
// ?unsaved=1: setup's save was refused (AI testers, 4 Dec 2026), so the plan is in memory with NO profile id, as App
// passes it (profile.id undefined). The INPUT only; the app decides what the screen shows.
const UNSAVED = new URLSearchParams(location.search).get('unsaved') === '1'
// ?walker=1 — THE BEGINNER'S WALKING PLAN, the only plan the app generates
// whose days hold a prescribed ACTIVITY instead of exercises.
//
// This is the fixture the empty-card defect needed and never had: for weeks
// the generator filled in a walk — twenty minutes, an effort target, a reason
// — and every screen decided "is this a session?" by counting exercises, so
// the card fell through to a blank "log a walk or other activity" form. No
// driver could see it, because no harness profile produced a walking plan.
//
// The six fields below are exactly what isStartingOut reads (starting-out.ts)
// — a real profile the app would route this way, not a hand-seeded day.
const WALKER = new URLSearchParams(location.search).get('walker') === '1'
// Strategy slice 6: ?runner=1 is a 5 km running goal with "I run 30 minutes now" (his Profile row or the coach's card, as
// App provides it); &ranlong=1 adds a 30-minute run logged three days before the run day verify:running-day opens.
const RUNNER = new URLSearchParams(location.search).get('runner') === '1'
// ?cardiodays=2 — TWO CARDIO DAYS A WEEK (his ruling 24 Nov 2026, "A"; verify:cardio-days): the INPUT is the answer; the
// days, their sessions and their rounds are the generator's own.
const CARDIO_DAYS = new URLSearchParams(location.search).get('cardiodays') === '2'
const RAN_LONG = new URLSearchParams(location.search).get('ranlong') === '1'
// ?enjoy=circuits,hiit,classes,jumps — THE TRAINING HE ENJOYS (his ruling 15 Dec 2026; verify:workout-types): the INPUT is
// his picks; the formats, the class day and the jump blocks are the generator's own.
const ENJOY = (new URLSearchParams(location.search).get('enjoy') ?? '').split(',').filter(Boolean)
// Strategy slice 4: ?numbers=off is the starter tier (his Profile switch, as App provides it); ?pastate=1 seeds the week.
const NUMBERS_OFF = new URLSearchParams(location.search).get('numbers') === 'off'
const PAST_ATE = new URLSearchParams(location.search).get('pastate') === '1'
// ?fatloss=small|logging|break|fast (11 Dec 2026, verify:fat-loss-stall): a fat-loss goal with three weeks of weigh-ins,
// two weeks of food and steps written as INPUT; the reading and the offer are the app's own (fat-loss-store.ts).
//   small    flat at 80 kg, the log whole, steps averaging 7,000 against a target of 8,000;
//   logging  flat, with every weekend day and one weekday unlogged;
//   break    flat, a 150 kcal trim made 25 days ago, the plan 14 weeks old;
//   fast     81 kg two weeks ago, 79 kg now (over 1% a week).
const FATLOSS = new URLSearchParams(location.search).get('fatloss')

// ?planDelay=N — App.tsx holds exercisePlan/mesocycle at [] until its read
// resolves (App.tsx:111,138). Every other run of this harness hands them over
// before first paint, so the window in which Home has no plan has never been
// on screen here. 0 (the default) keeps that behaviour exactly.
const PLAN_DELAY_MS = Number(new URLSearchParams(location.search).get('planDelay') ?? '0')
export const STATED_DUMBBELL_KG = 24

const profile: UserProfile = {
  id: PROFILE_ID,
  // WHAT THE DATABASE FILLS (11 Dec 2026): health_conditions is NOT NULL DEFAULT '{}', so a real row always carries a
  // list. Without it the zone basis reads "not known" (the lead's H1: never "none") and draws no zone.
  health_conditions: [],
  // &age=70: an older trainee's card (22 Nov 2026, the "Lift fast, lower slow" cue). The plan is the same seeded plan.
  age: Number(new URLSearchParams(location.search).get('age') ?? 30), gender: 'male', height_cm: 178, weight_kg: 80,
  activity_level: WALKER ? 'sedentary' : 'moderate',
  // A COHERENT MEAL SPLIT, added 17 Sep 2026 because its absence was visible.
  // Both were undefined, so computeSlotBudgets gave the snack slot no share of
  // the day — and the refit card listed three meals while the fourth kept its
  // old size. The app now SAYS so (meal-refit's residue line), and the harness
  // stops describing a profile that eats a snack it does not budget for.
  meals_per_day: 3, include_snacks: true, // set from the starting meals below (a plausible whole)
  fitness_goal: FINISHER || WALKER || MOBILITY || SAM || FATLOSS ? 'fat_loss' : 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  ...(WALKER ? { start_preference: 'move_more' as const } : {}),
  // ?legcurl=1 — THE ONE-DUMBBELL LIFT, ON A REAL GENERATED PLAN.
  //
  // Dumbbell Leg Curl is not reachable at full_gym on an upper/lower split:
  // a machine leg curl wins the slot. A home-gym push/pull/legs profile is
  // where the generator actually chooses it — measured across three tiers,
  // three splits and three seeds before picking this one, rather than
  // hand-seeding a plan row, which would have proved only that a string I
  // wrote myself renders.
  equipment_access: WALKER ? 'bodyweight' : SAM ? 'minimalist' : LEG_CURL ? 'home_gym' : 'full_gym', injuries: MOBILITY || SAM ? ['shoulders'] : [],
  training_style: WALKER || OFF_STYLE ? 'functional' : MOBILITY || SAM ? 'bodybuilding' : 'hybrid',
  // &exp=beginner (3 Dec 2026, B2): the same seeded plan at another level, so a beginner's card can be read on screen.
  training_experience: (new URLSearchParams(location.search).get('exp') as UserProfile['training_experience'] | null) ?? (WALKER || MOBILITY ? 'beginner' : 'intermediate'), session_duration_preference: MOBILITY ? '90+' : SAM ? '30-45' : '45-60',
  workout_split_preference: LEG_CURL ? 'push_pull_legs' : SAM ? 'ai_recommendation' : 'upper_lower',
  training_days: DAYS.map((day, i) => ({ day, available: availableIdx.has(i) })),
  weekly_schedule: {}, dietary_preferences: new URLSearchParams(location.search).get('ate') === '1' || new URLSearchParams(location.search).get('nutfree') === '1' ? ['nut-free'] : [],
  concurrent_activities: MUAY ? [{ name: 'Muay Thai', intensity: 0.8, days: ['Tuesday', 'Thursday'], movement_demands: ['striking', 'knee_dominant', 'hip_hinge', 'conditioning'], timeOfDay: 'evening' }] : [],
  exercise_exclusions: [] as unknown as never, macro_calculation_mode: DYNAMIC_MACROS ? 'DYNAMIC_CSCS' : 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: MOBILITY ? 'high' : 'moderate', conditioning_preference: MOBILITY ? 'love' : FINISHER ? 'enjoy' : 'tolerate',
  // NINE DAYS OLD, not today: a plan created today has no elapsed
  // scheduled days, so the consistency score correctly shows nothing and the
  // harness could never see it render.
  created_at: EFFORT_PLAN_AGE > 0 ? (() => { const d = daysAgo(EFFORT_PLAN_AGE); d.setHours(8, 0, 0, 0); return d.toISOString() })() : AWAY > 0 ? (() => { const d = daysAgo(awayPlanAge(AWAY)); d.setHours(8, 0, 0, 0); return d.toISOString() })() : THURSDAY ? (() => { const d = daysAgo(6); d.setHours(18, 30, 0, 0); return d.toISOString() })() : new Date(anchorNowMs() - (JOINED_TODAY ? 0 : 9) * 86400000).toISOString(),
  ...(ABSURD ? { max_dumbbell_kg: STATED_DUMBBELL_KG } : {}),
  ...(LAST_PULL ? { equipment_access: 'bodyweight' as const, training_experience: 'beginner' as const, weight_kg: 130, height_cm: 180, workout_split_preference: 'ai_recommendation' as const } : {}),
  ...(RUNNER ? { running_goal: '5k', running_base_minutes: 30 } : {}),
  ...(CARDIO_DAYS ? { cardio_days_per_week: 2 } : {}),
  ...(ENJOY.length ? { enjoyed_training: ENJOY, fitness_goal: 'fat_loss' as const } : {}),
  ...(FATLOSS ? { daily_step_target: 8000, created_at: (() => { const d = daysAgo(98); d.setHours(8, 0, 0, 0); return d.toISOString() })() } : {}),
  // ?fatloss=bmr (the review, 11 Dec 2026): a sedentary woman held at her BMR (1,701 > 1,400), losing over 1% a week.
  ...(FATLOSS === 'bmr' ? { gender: 'female' as const, weight_kg: 95, height_cm: 170, age: 30, activity_level: 'sedentary' as const } : {}),
  ...(FATLOSS === 'break' ? { calorie_adjustment: { trimKcal: 150, changes: 1, last: { kind: 'trim' as const, on: isoOf(daysAgo(25)) } } } : {}),
  // ?pregnant=1&due=YYYY-MM-DD (the pregnancy audit, 22 Nov 2026): the Pregnant tick and a due date, as INPUT. The plan is
  // the generator's own for her.
  // &nokit=1 (27 Dec 2026): she trains with no kit, so push-ups are hers; the gym plan need not hold a face-down row.
  ...(new URLSearchParams(location.search).get('nokit') === '1' ? { equipment_access: 'bodyweight' as const } : {}),
  ...(PREGNANT ? { gender: 'female' as const, health_conditions: ['pregnancy'], due_date: DUE_DATE } : {}),
} as UserProfile

// ALWAYS FROM THE MESOCYCLE, never generateExercisePlan directly —
// render-screens.tsx records why: the base week has `tier` undefined, so a
// panel fed one shows a state no user can reach (a squat under an ACCESSORY
// label, no MAIN LIFT anywhere). Seeded so a re-run is comparable.
// ?mobility=1 has its OWN seed (4 Nov 2026): the grown catalogue thickened its thin pool, and the shared seed's live week
// no longer ran a cardio day short. &mseed= lets a search pick one; the default is the one that search found.
const MSEED = new URLSearchParams(location.search).get('mseed') ?? MOBILITY_SEED
setRandomSource(seededRngFromKey(MOBILITY ? `tour-real-screens|mobility|${MSEED}` : 'tour-real-screens'))
// ?seven=1&kept=4: he chose all seven days and said no to the rebuild, so the plan he is on is still his four days'.
// ?lastpull=1 (25 Dec 2026): 130 kg, new to training, no kit, and the table row already banned, so the towel row is the only pull
// left. The generator builds the plan; the ban sheet has to say what a ban on it costs.
const KEPT_FOUR = new URLSearchParams(location.search).get('kept') === '4'
// (Today among them, or the card that carries the line is not on screen at all; Sunday not.)
const KEPT_DAYS = [...new Set([todayIdx, 1, 2, 4, 5])].filter(i => i !== 0).slice(0, 4)
// &sheet=1&fatloss=1 (2 Jan 2027, verify:rest-day-in-plan): the same person's plan made off the session sheets, whose fat-loss week holds its easy cardio as part of the plan.
const onSheet = <T,>(make: () => T): T => (new URLSearchParams(location.search).get('sheet') === '1' ? fromSource('blueprint', make) : make())
const generated0 = onSheet(() => generateMesocycle(KEPT_FOUR ? { ...profile, training_days: DAYS.map((day, i) => ({ day, available: KEPT_DAYS.includes(i) })) } : profile, undefined, LAST_PULL ? ['Table Row'] : undefined))
// Where the generator put them in week 1, as dates the driver can stand on (read off the plan, never typed).
// Where his picks landed in the plan's second week (the testing week holds no jumps), as dates the driver can stand on.
;(window as unknown as { __typeDays: unknown }).__typeDays = ENJOY.length
  ? (generated0[1]?.days ?? []).map(d => ({ day: d.day, date: planWeekOneDate(d.day, 1), format: d.recommendedCardio?.format?.kind ?? d.plannedActivity?.format?.kind ?? null, eased: !!(d.recommendedCardio?.format?.eased ?? d.plannedActivity?.format?.eased), timing: d.recommendedCardio?.timing ?? null, cls: d.plannedActivity?.format?.kind === 'class', jump: d.exercises.find(e => e.jump_block)?.name ?? null, firstLift: d.exercises.find(e => e.tier !== 'tier_0_primer')?.name ?? null, stations: d.recommendedCardio?.format?.stations ?? d.plannedActivity?.format?.stations ?? [] })).filter(x => x.format || x.jump)
  : null
;(window as unknown as { __planWeek: unknown }).__planWeek = (generated0[0]?.days ?? []).filter(d => d.exercises.length > 0 || d.plannedActivity).map(d => d.day)
;(window as unknown as { __cardioDays: unknown }).__cardioDays = CARDIO_DAYS
  ? (generated0[0]?.days ?? []).filter(d => d.plannedActivity && /^(Cardio intervals|Steady cardio)$/.test(d.plannedActivity.activity))
      .map(d => ({ day: d.day, activity: d.plannedActivity!.activity, date: planWeekOneDate(d.day), rounds: d.plannedActivity!.rounds ?? null, duration: d.plannedActivity!.duration }))
  : null
// &cleared=1 (with sam=1) — THE LIVE TEST'S STALE DAY (19 Oct 2026). The plan is made while the shoulder is flagged,
// then the flag is taken off and nothing rebuilds it: the Shoulders day keeps no press while presses now fit the kit.
// The INPUT is chosen (when the flag came off); the plan is the generator's own.
if (SAM && new URLSearchParams(location.search).get('cleared') === '1') profile.injuries = []
// &liveAge=66 (with enjoy=, P3c): the plan is made at the profile's age, then a birthday past 65 arrives and nothing
// rebuilds it: the stored leg day keeps its jump block, and today's card must stand it down. INPUT only (the age).
if (new URLSearchParams(location.search).get('liveAge')) profile.age = Number(new URLSearchParams(location.search).get('liveAge'))
// ?prep=1 — A PREP MOVE THAT NEEDS A BELL, which the generator does not pick.
//
// Ashley, 18 Sep 2026: her Kettlebell Swings sat in the prep slot with no
// weight on the card at all and a box offering 0. Her ruling that day: a prep
// move needing an implement gets a starting weight, kept light.
//
// THE GENERATOR WILL NOT PRODUCE THIS ON ITS OWN — measured: 64 of 64 primer
// slots in a generated mesocycle are wall slides, band work and bodyweight
// marches, none of which take a weight. So the fixture puts the bell in the
// slot the way she did, by NAME, and the driver reads what the card says.
// Off by default so every existing run of this harness is unchanged.
const PREP_BELL = new URLSearchParams(location.search).get('prep') === '1'
const generated = !PREP_BELL ? generated0 : generated0.map(w => ({
  ...w,
  days: w.days.map(d => {
    const i = d.exercises.findIndex(e => (e as unknown as { tier?: string }).tier === 'tier_0_primer')
    if (i < 0) return d
    const bell = getExerciseEntry('Kettlebell Swings')
    if (!bell) return d
    const load = prescribeLoad(bell, profile, { targetRpeLabel: 'Light — movement prep', isFirstBlock: true, sets: d.exercises[i].sets })
    const exercises = [...d.exercises]
    exercises[i] = {
      ...exercises[i],
      id: bell.id,
      name: bell.name,
      prescription_type: bell.prescription_type,
      // THE APP'S OWN DECISION, not a copy of it. This used to hand-write
      // `load.display` / `load.starting_weight_kg` / `load.per_set` straight
      // onto the slot, which meant the driver was measuring THE FIXTURE and
      // not the app: the prep weight never went through the primer branch at
      // all. Found 18 Sep 2026 by mutation — doubling the box's placeholder in
      // SetGrid changed nothing on screen, because the fixture was supplying a
      // per-set ladder the real generator no longer puts on a primer, so the
      // row never reached the suggested-load line being broken.
      // `resolveLoadFields` is the one function generation and the swap path
      // both call, so calling it here is what makes this fixture the app.
      ...resolveLoadFields(bell, true, load),
      ramp_up: undefined,
    } as typeof exercises[number]
    return { ...d, exercises }
  }),
}))
resetRandomSource()

// ?tilt=lopsided — A DELIBERATELY UNBALANCED WEEK, for one driver only.
//
// The sentences an edit shows before the tap ("that leaves your week
// push-heavy", "I'll also add a set of rows on Thursday to keep your week
// balanced") only appear when there is something to say, and a healthy
// generated plan never has anything to say. Without a way to tilt the
// fixture, the only honest browser check would be "the paragraph is absent",
// which is what it would also say if the feature were deleted.
//
// So: triple every set on the days OTHER than the first training day, which
// is what test:edit-keeps-the-bar §5 found actually forces the week-level
// balance pass to change a day the person did not edit. Off by default and
// reachable only from the query string, so no other driver sees it.
const tilt = new URLSearchParams(location.search).get('tilt')
const firstTrainingDay = generated[0].days.find(d => d.exercises.length > 0)?.day
const tilted = tilt !== 'lopsided' ? generated : generated.map(w => ({
  ...w,
  days: w.days.map(d => d.day === firstTrainingDay ? d
    : { ...d, exercises: d.exercises.map(e => ({ ...e, sets: e.sets * 3 })) }),
}))
const withSunday = !SUNDAY_TRAINED ? tilted : tilted.map(w => {
  const sat = w.days.find(d => d.day === 'Saturday')
  return sat ? { ...w, days: [...w.days.filter(d => d.day !== 'Sunday'), { ...sat, day: 'Sunday' }] } : w
})
const thursdayed = !THURSDAY ? withSunday : withSunday.map(w => w.week_number < 2 ? w : ({
  ...w,
  days: w.days.map(d => d.day === 'Friday' ? { ...d, day: 'Saturday' } : d.day === 'Saturday' ? { ...d, day: 'Friday' } : d),
}))
// ?rounds=1 — AN INTERVAL SESSION THE COACH PUT ON A REST DAY (23 Nov 2026, verify:planned-rounds): the INPUT, the plan
// as executeCardioSession leaves it (a plannedActivity with its rounds on a day with no lifting), on the first weekday
// that lifts in no week. What the card draws from it is the app's.
// ?rounds=note — his saved Wednesday (24 Nov 2026): the rounds only in the coach's note, none stored.
// ?rounds=jog — a 30-minute jog the coach added: minutes, no rounds (a countdown, 24 Nov 2026).
const ROUNDS_KIND = new URLSearchParams(location.search).get('rounds')
const ROUNDS = ROUNDS_KIND === '1' || ROUNDS_KIND === 'note' || ROUNDS_KIND === 'jog'
const ROUNDS_IN_REASON = ROUNDS_KIND === 'note' || new URLSearchParams(location.search).get('roundsInReason') === '1'
const ROUNDS_DAY = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
  .find(dn => thursdayed.every(w => !(w.days.find(d => d.day === dn)?.exercises.length)))
const mesocycle = !ROUNDS || !ROUNDS_DAY ? thursdayed : thursdayed.map(w => ({
  ...w,
  days: [...w.days.filter(d => d.day !== ROUNDS_DAY), {
    day: ROUNDS_DAY, focus: ROUNDS_KIND === 'jog' ? 'Easy jog' : 'Assault Bike Rounds', exercises: [], is_scheduled: true,
    plannedActivity: ROUNDS_KIND === 'jog'
      ? { activity: 'Easy jog', duration: 30, targetRpe: 4, reason: 'An easy aerobic base between the hard days.' }
      : ROUNDS_IN_REASON
      ? { activity: 'Assault Bike Rounds', duration: 16, targetRpe: 8, reason: '4 rounds of 3-min hard effort with 60s rest to match Muay Thai rounds without blunting leg recovery.' }
      : { activity: 'Assault Bike Rounds', duration: 16, targetRpe: 8, reason: 'Fight-length rounds build the engine Muay Thai asks for.', rounds: { rounds: 4, workSeconds: 180, restSeconds: 60 } },
  } as typeof w.days[number]],
}))
;(window as unknown as { __roundsTarget: unknown }).__roundsTarget = ROUNDS && ROUNDS_DAY ? { day: ROUNDS_DAY, date: nearestAnchorDate(ROUNDS_DAY) } : null
const exercisePlan = mesocycle[0].days

// The date on which a given weekday falls inside PLAN WEEK 1 — the seven days
// from the plan's creation. getActiveMesocycleWeek floors elapsed days over 7,
// and getAppNow reads noon, so created_at's own date through +6 is week 1.
function planWeekOneDate(dayName: string, weekOffset = 0): string {
  const start = new Date(profile.created_at as string)
  const startMidnight = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  for (let i = 0; i < 7; i++) {
    const d = new Date(startMidnight)
    d.setDate(d.getDate() + i + 7 * weekOffset)
    if (DAYS[d.getDay()] === dayName) return isoOf(d)
  }
  throw new Error(`planWeekOneDate: no ${dayName} in plan week 1`)
}

// THE DAYS A WEEK-BOUNDARY DRIVER STANDS ON, read off the plan's own start rather than typed into the
// driver (test:harness-clock): the last day of plan week 1, the day week 2 starts, and the day after.
// With ?thursday=1 the first of these is the anchor itself.
;(window as unknown as { __weekBoundaryTarget: unknown }).__weekBoundaryTarget = (() => {
  const start = new Date(profile.created_at as string)
  const startMidnight = new Date(start.getFullYear(), start.getMonth(), start.getDate())
  const at = (n: number) => { const d = new Date(startMidnight); d.setDate(d.getDate() + n); return isoOf(d) }
  return { lastDayOfWeekOne: at(6), weekTwoStarts: at(7), dayAfter: at(8) }
})()

// WHICH DAY ACTUALLY HOLDS A RAMPED MAIN LIFT — read off the plan, published
// for the drivers, 14 Sep 2026.
//
// WHY. `ramp-ticks` and `calibration-search` each said, in a comment,
// "PIN TODAY TO A MONDAY … the bench press on Monday does" and then hunted for
// the literal string "Barbell Bench Press". That held only while the drivers'
// Monday and this file's training days were both derived from the same real
// weekday. Fixing the clock moved this file to the anchor and left the drivers
// computing a Monday, so they pinned a day the bench press had left — three
// drivers red for a reason that was never about the app.
//
// `formatRampSets` is the SCREEN'S OWN predicate (session-derive.ts:98) — the
// one ExerciseRow calls to decide whether to render the strip at all. Using it
// here means a driver cannot disagree with the screen about what "has a ramp"
// means; a day published here is a day the strip really renders on, or both
// are wrong together and the check fails honestly.
const rampTarget = (() => {
  const withRamp = exercisePlan
    .map(day => ({
      day: day.day,
      // kind === 'kg', not merely "has a ramp": both drivers read real weights
      // off the strip and the log grid beside it, so a bodyweight ramp would
      // satisfy the predicate and fail the checks. Named rather than assumed —
      // it does mean a bodyweight ramp is not covered by these two drivers.
      exercise: day.exercises.find(e => formatRampSets(e)?.kind === 'kg')?.name,
      // A LOADLESS ROW ON THE SAME DAY. calibration-search §12-14 needs one to
      // prove the search's "type it" default does not leak onto a lift nobody
      // loads; it used to name "Scapular Push-Ups", the same mechanism-pin.
      bodyweight: day.exercises.find(e => e.suggested_load_kg == null)?.name ?? null,
    }))
    .filter((d): d is { day: string; exercise: string; bodyweight: string | null } => !!d.exercise)
    // TWO DATES FOR THE SAME DAY, because two drivers want different weeks of
    // the same session. `date` is the occurrence nearest the anchor — what a
    // driver wants when it only cares that the day trains. `calibrationDate` is
    // the occurrence inside PLAN WEEK 1, which is the calibration week: the
    // probe line, the START HERE label and the next-weight chips exist only
    // there, and the fixture's plan is nine days old, so the anchor sits in
    // week 2 and the nearest occurrence would show none of them.
    //
    // This is the second half of the same bug. verify:calibration-search used
    // to pin "the Monday of the current week", which landed in week 1 or week 2
    // depending on which weekday the machine woke up on — so it too was green
    // or red by calendar rather than by code.
    .map(d => ({ ...d, date: nearestAnchorDate(d.day), calibrationDate: planWeekOneDate(d.day) }))
  if (withRamp.length === 0) return null
  // Nearest the anchor, ties to the earlier day — so the pin stays within a
  // couple of days of the seeded history and does not depend on plan order.
  const anchorMs = anchorDate().getTime()
  return withRamp.reduce((best, d) => {
    const dist = (x: { date: string }) => Math.abs(new Date(`${x.date}T12:00:00`).getTime() - anchorMs)
    if (dist(d) < dist(best)) return d
    if (dist(d) > dist(best)) return best
    return d.date < best.date ? d : best
  })
})()
;(window as unknown as { __rampTarget: unknown }).__rampTarget = rampTarget
// THE TESTING WEEK'S RAMP LIFTS THAT LOAD THE KNEE, by day (B5h, the lead's L3/H2): a driver standing on one of these days
// with ?kneeease=1 (a running knee ease-off laid over the profile) sees the ramp stand down there. Read off the plan with
// the catalogue's own joint tags; nothing named here.
;(window as unknown as { __kneeRampTarget: unknown }).__kneeRampTarget = (() => {
  const d = exercisePlan.find(day => day.exercises.some(e => e.calibration_ramp === 'first' && formatRampSets(e)?.kind === 'kg' && (getExerciseEntry(e.name)?.loads_joints ?? []).some(j => j.startsWith('knee'))))
  if (!d) return null
  const ex = d.exercises.find(e => e.calibration_ramp === 'first' && (getExerciseEntry(e.name)?.loads_joints ?? []).some(j => j.startsWith('knee')))!
  return { day: d.day, calibrationDate: planWeekOneDate(d.day), exercise: ex.name, printedKg: ex.suggested_load_kg }
})()
// A BLOCK-START RAMP LIFT THAT WAS TRAINED IN BLOCK 1 ON THE SAME DAY (B5i, the lead's re-review of f88f3f0, item 1): a
// driver seeds its last session in week 1 (4 weeks away: the card eases it, so the ramp stands down) or in week 3 (2
// weeks away: the hold band, the ramp holds), with another lift trained two days before so the whole training never broke.
// Read off the plan; nothing named here.
;(window as unknown as { __blockRampTarget: unknown }).__blockRampTarget = (() => {
  const start = mesocycle.find(w => (w.block_number ?? 1) === 2 && w.week_in_block === 1)
  if (!start) return null
  const plusDays = (iso: string, n: number) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoOf(d) }
  for (const d of start.days) {
    const ex = d.exercises.find(e => e.calibration_ramp === 'block' && e.suggested_load_kg != null && formatRampSets(e)?.kind === 'kg')
    if (!ex) continue
    const slotIn = (n: number) => mesocycle.find(w => w.week_number === n)?.days.find(x => x.day === d.day)?.exercises.find(e => e.name === ex.name)
    const w1 = slotIn(1), w3 = slotIn(3)
    const other = d.exercises.find(e => e.name !== ex.name && e.suggested_load_kg != null && getExerciseEntry(e.name)?.mechanics_tier !== 'primer')
    if (!w1 || !w3 || !other) continue
    const weekOne = planWeekOneDate(d.day)
    const date = plusDays(weekOne, 7 * (start.week_number - 1))
    const top = (r: string) => Number(String(r ?? '8').match(/(\d+)\s*$/)?.[1] ?? 8)
    return { day: d.day, date, exercise: ex.name, exerciseId: getExerciseId(ex.name),
      week1: { date: weekOne, sets: w1.sets, kg: w1.suggested_load_kg, reps: top(w1.reps) },
      week3: { date: plusDays(weekOne, 14), sets: w3.sets, kg: w3.suggested_load_kg, reps: top(w3.reps) },
      other: { name: other.name, id: getExerciseId(other.name), date: plusDays(date, -2), kg: other.suggested_load_kg, reps: top(other.reps) } }
  }
  return null
})()
// WHICH LIFTS LOAD PLATES, asked of the app's own rule (12 Dec 2026), for a driver that needs a loaded row whose plate
// calculator it can test: "the first row with a weight" became a cable row when the plan changed, and a cable stack
// rightly has no plate calculator.
;(window as unknown as { __platesLoad: string[] }).__platesLoad = EXERCISE_DATABASE.filter(e => takesPlateCalculator(e)).map(e => e.name)

// THE CATALOGUE'S JOINT TAGS, for verify:hurts — so it can ask "does anything
// left in this day still load the sore shoulder?" against the app's own data
// rather than a list written in the driver, which would go stale the first
// time an exercise was retagged. A projection of three fields per entry, not
// five thousand whole objects.
;(window as unknown as { __jointTags: unknown }).__jointTags = EXERCISE_DATABASE.map(e => ({
  name: e.name,
  unsafeFor: contraindicatedJoints(e),
  // isIndicatedFor takes a SET of flagged joints, not one joint — passing a
  // string threw at module scope and took the whole page down silently, which
  // is the mistake __swapTarget's own comment in chat.tsx already records.
  indicatedFor: ['shoulder', 'knee', 'hip', 'lower_back_axial', 'neck', 'wrist', 'elbow', 'ankle']
    .filter(j => isIndicatedFor(e, new Set([j]))),
}))

// ?logged=1 — A REAL PRIOR SESSION ON TODAY'S LIFT, lighter than the plan.
//
// Ashley, 14 Sep 2026, from a gym floor: "the main header prominently displays
// 40kg, but the pre-filled numbers in the set input rows show 35kg." Today's
// card asks the progression engine what the last logged session earned, and
// used that answer for the chip's LABEL and the note underneath while the
// figure between them stayed the one generation printed weeks earlier.
//
// No source check could see it — the line the gate grepped for was present and
// flipping a label — so the proof has to be a real screen with a real log
// behind it. This seeds exactly the shape she hit: a session two days ago,
// BELOW the plan's number, with reps short of the top of the range, so double
// progression HOLDS at what was lifted rather than adding to it.
//
// The lift is read off the live week rather than named, for the same reason
// rampTarget is: naming one pins a weekday and a string, and both have moved
// before. Ramped by preference — the per-set chips are a third view of the
// same number and the place a flattened or unscaled ramp would show up.
// ?bwpr=1 — a bodyweight history and nothing else new. Off by default so
// every existing run of this harness is unchanged. It exists because the
// defect it covers is invisible to a source check AND to the data: the rows
// were always there, and six separate filters meant no pixel ever showed
// them. A person training at home saw an empty graph and no personal best.
const BWPR = new URLSearchParams(location.search).get('bwpr') === '1'
const LOGGED = new URLSearchParams(location.search).get('logged') === '1'
const loggedTarget = (() => {
  if (!LOGGED) return null
  const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const day = mesocycle.find(w => w.week_number === liveWeekNo)?.days.find(d => d.day === DAYS[todayIdx])
  if (!day) return null
  const loaded = day.exercises.filter(e => (e.suggested_load_kg ?? 0) > 10)
  const ex = loaded.find(e => formatRampSets(e)?.kind === 'kg') ?? loaded[0]
  if (!ex) return null
  // Clearly below the plan's figure and clearly loadable: two plate pairs
  // down, which no rounding can land back on the plan's number.
  const liftedKg = Math.max(5, (ex.suggested_load_kg as number) - 5)
  return { name: ex.name, planKg: ex.suggested_load_kg as number, liftedKg, sets: ex.sets, reps: Math.min(...(ex.reps.match(/\d+/g) ?? ['1']).map(Number)) }
})()
;(window as unknown as { __loggedTarget: unknown }).__loggedTarget = loggedTarget
const effortTarget = (() => {
  if (!EFFORT) return null
  const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const nowWeek = mesocycle.find(w => w.week_number === liveWeekNo)
  const thenWeek = mesocycle.find(w => w.week_number === liveWeekNo - 1)
  const day = nowWeek?.days.find(d => d.day === DAYS[todayIdx])
  if (!day || !nowWeek) return null
  const before = (name: string) => thenWeek?.days.flatMap(d => d.exercises).find(e => e.name === name)?.suggested_load_kg ?? null
  // A loaded lift on today's card that the week before also held, and (where there is one) whose number MOVED
  // between the two weeks: without a difference "follows this week's plan" could not be told from "held".
  const loaded = day.exercises.filter(e => (e.suggested_load_kg ?? 0) > 10 && before(e.name) != null)
  // easyask: a lower-body compound where the day holds one (10% a session leaves room for two steps; a light upper-body
  // lift's 5% often holds one, and then there is nothing to ask). INPUT only: the catalogue's own pattern names it.
  const lowerCompound = (n: string) => { const c = getExerciseEntry(n); return !!c && (c.mechanics_tier === 'tier1_compound' || c.mechanics_tier === 'tier2_compound') && ['hip_hinge', 'knee_dominant', 'single_leg'].includes(c.movement_pattern) }
  const ex = (EFFORT === 'easyask' ? loaded.find(e => lowerCompound(e.name)) : undefined) ?? loaded.find(e => before(e.name) !== e.suggested_load_kg) ?? loaded[0]
  // 'back' since 16 Nov 2026: a new block's accessories are new, so on this day no lift ran through the deload. The
  // driver reads the weeks and the card; nothing is seeded.
  if (!ex && EFFORT === 'back') return { kind: EFFORT, name: '', sets: 0, repsLow: 0, liveWeek: liveWeekNo, isDeload: !!nowWeek.is_deload, lastWasDeload: !!thenWeek?.is_deload, printedNowKg: 0, printedThenKg: 0, lastKg: 0, seeded: false, todayLoaded: day.exercises.filter(e => (e.suggested_load_kg ?? 0) > 0).map(e => e.name) }
  if (!ex) return null
  const printedThenKg = before(ex.name) as number
  // The range THAT session was prescribed (last week's slot), the range it is judged against (L5): its bottom for a
  // session done as written, its top for 'top'.
  const thenReps = thenWeek?.days.flatMap(d => d.exercises).find(e => e.name === ex.name)?.reps ?? ex.reps
  const repsLow = Number(/\d+/.exec(thenReps)?.[0] ?? 8)
  const repsHigh = Math.max(...(thenReps.match(/\d+/g) ?? ['8']).map(Number))
  return {
    kind: EFFORT, name: ex.name, sets: ex.sets, loggedSets: thenWeek?.days.flatMap(d => d.exercises).find(e => e.name === ex.name)?.sets ?? ex.sets, repsLow, repsHigh, liveWeek: liveWeekNo, isDeload: !!nowWeek.is_deload, lastWasDeload: !!thenWeek?.is_deload,
    printedNowKg: ex.suggested_load_kg as number, printedThenKg,
    // The plan's own number for each set this week (a lift can step up across its sets), else the one number.
    printedNowPerSetKg: Array.from({ length: ex.sets }, (_, i) => ex.per_set_load?.find(s => s.set_number === i + 1)?.load_kg ?? (ex.suggested_load_kg as number)),
    // 'top' is 5 kg over the plan, so this week's printed number cannot be the higher one and the step is the log's.
    lastKg: EFFORT === 'deload' || EFFORT === 'top' || EFFORT === 'easyask' ? printedThenKg + 5 : printedThenKg,
    seeded: EFFORT !== 'ask',
  }
})()
;(window as unknown as { __effortTarget: unknown }).__effortTarget = effortTarget
// ?bwpr=1's lift, READ OFF TODAY'S CARD (4 Nov 2026): the bodyweight vertical pull the session holds. It was named
// "Pull-Ups", and when the catalogue grew the seeded plan rotated to Chin-Ups, so the history sat on a lift that was
// not on the card and verify:bodyweight-progress found no row. The fixture chooses the input, never a name to hope for.
const bwprLift = (() => {
  if (!BWPR) return 'Pull-Ups'
  const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const day = mesocycle.find(w => w.week_number === liveWeekNo)?.days.find(d => d.day === DAYS[todayIdx])
  const ex = day?.exercises.find(e => getExerciseEntry(e.name)?.movement_pattern === 'vertical_pull' && e.suggested_load_kg == null)
  return ex?.name ?? 'Pull-Ups'
})()
;(window as unknown as { __bwprLift: unknown }).__bwprLift = bwprLift
// ?bwnext=top|two|below — A BODYWEIGHT LIFT MOVES ON WHEN HE DOES (4 Dec 2026, his "week 3 and pull ups haven't gone
// up"). The INPUT is one earlier session, three days ago, of the bodyweight rep lift on today's card (a vertical pull
// where there is one): every set at the top of the range, the top on 2 of 3, or 2 sets under the bottom. What the
// card says of it is the app's (bodyweight-progression.ts).
// ...and &bwstale=1, A PLAN SAVED BEFORE THE BELT RULE (21 Nov 2026, his own plan is older): the live week is a
// muscle-building week whose pull holds 7-9 reps and no printed belt. Chosen as INPUT (what the saved plan holds); what
// the card offers of it is the app's. The earlier session is put on a day of the SAME plan week, so it is comparable
// (a session in the testing week is, rightly, read as no history).
const BWNEXT = new URLSearchParams(location.search).get('bwnext')
const BWSTALE = new URLSearchParams(location.search).get('bwstale') === '1'
let bwDaysAgo = 3
const bwNextTarget = (() => {
  if (!BWNEXT) return null
  const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const liveWk = mesocycle.find(w => w.week_number === liveWeekNo)
  const day = liveWk?.days.find(d => d.day === DAYS[todayIdx])
  const bw = (day?.exercises ?? []).filter(e => isBodyweightRepLift(e))
  const ex = bw.find(e => getExerciseEntry(e.name)?.movement_pattern === 'vertical_pull') ?? bw[0]
  if (!ex) return null
  if (BWSTALE && liveWk) {
    liveWk.phase_label = 'Hypertrophy'
    for (const d of liveWk.days) for (const e of d.exercises) if (e.name === ex.name) { e.reps = '7-9'; delete e.suggested_added_load_kg }
  }
  for (let back = 1; back <= 6; back++) {
    const at = new Date(anchorDate()); at.setDate(at.getDate() - back)
    if (getActiveMesocycleWeek(profile.created_at as string, at, mesocycle.length) === liveWeekNo) { bwDaysAgo = back; break }
  }
  const [lo, hi] = ((ex.reps.match(/\d+/g) ?? ['8', '10']).map(Number) as number[])
  const top = hi ?? lo
  // 'over' (11 Dec 2026, his Chin-Ups report): every set two past the top, as last time's 10 on a 6-8.
  const reps = BWNEXT === 'over' ? Array(ex.sets).fill(top + 2) : BWNEXT === 'top' ? Array(ex.sets).fill(top) : BWNEXT === 'two' ? [top, top, top - 1, ...Array(Math.max(0, ex.sets - 3)).fill(top)].slice(0, ex.sets) : [lo - 2, lo - 1, lo, ...Array(Math.max(0, ex.sets - 3)).fill(lo)].slice(0, ex.sets)
  const wk = mesocycle.find(w => w.week_number === liveWeekNo)
  return { kind: BWNEXT, name: ex.name, sets: ex.sets, reps, lo, hi: top, liveWeek: liveWeekNo, takesAdded: getExerciseEntry(ex.name)?.accepts_added_load === true, phase: wk?.phase_label ?? null, daysAgo: bwDaysAgo }
})()
;(window as unknown as { __bwNextTarget: unknown }).__bwNextTarget = bwNextTarget
const awayTarget = (() => {
  if (AWAY <= 0) return null
  const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const day = mesocycle.find(w => w.week_number === liveWeekNo)?.days.find(d => d.day === DAYS[todayIdx])
  if (!day) return null
  const loaded = day.exercises.filter(e => (e.suggested_load_kg ?? 0) > 10)
  const ex = loaded.find(e => formatRampSets(e)?.kind === 'kg') ?? loaded[0]
  if (!ex) return null
  // THAT DAY'S OWN PRESCRIPTION (11 Dec 2026): a session is judged on the range and sets ITS date prescribed, and one
  // with fewer sets than that holds, so the old session logs what its own week asked for: every set, at its top.
  const thenWeekNo = getActiveMesocycleWeek(profile.created_at as string, daysAgo(AWAY), mesocycle.length)
  const thenEx = mesocycle.find(w => w.week_number === thenWeekNo)?.days.flatMap(d => d.exercises).find(e => e.name === ex.name) ?? ex
  const topReps = Number(String(thenEx.reps).split('-').pop()?.replace(/[^0-9]/g, '')) || 10
  return {
    name: ex.name,
    lastKg: ex.suggested_load_kg as number,
    topReps,
    sets: thenEx.sets,
    days: AWAY,
    // Every OTHER loaded lift on today's card has no history: its number is the plan's
    // printed one, which the break must ease too.
    others: loaded.filter(e => e.name !== ex.name).map(e => ({ name: e.name, planKg: e.suggested_load_kg as number })),
  }
})()
;(window as unknown as { __awayTarget: unknown }).__awayTarget = awayTarget
// ?seenloaded=1 — EVERY LOADED LIFT ON TODAY'S CARD HAS BEEN DONE BEFORE (4 Dec 2026, the simulator's F8): a lift with no
// log at all now opens as a find-your-weight session, where a warm-up may pass Set 1 as in the testing week. A driver
// about an ORDINARY session gives each loaded lift in the plan one earlier working session, 3 sets at its first printed
// weight for the bottom of its range, a week before today inside the plan. INPUT only: what the card makes of it is the app's.
const SEEN_LOADED = new URLSearchParams(location.search).get('seenloaded') === '1'
const seenLoadedSeed = (() => {
  if (!SEEN_LOADED) return []
  // The day before the plan began: before every "today" a driver can pick (?today=), and outside every week's count.
  // A WEEK BEFORE TODAY, INSIDE THE PLAN (the lead's review of e6b989f, S5): the day before the plan began sat 10 days
  // back, inside a break's 'hold' band, which now changes a never-logged lift's card. The same weekday last week (or
  // the plan's first day when the plan is younger), never today: a session done, no break in training.
  const todayMs = Date.parse(`${TODAY_ISO}T12:00:00Z`)
  const startMs = Date.parse(`${(profile.created_at as string).slice(0, 10)}T12:00:00Z`)
  const whenMs = Math.max(todayMs - 7 * 86400000, startMs)
  const when = new Date(whenMs >= todayMs ? todayMs - 86400000 : whenMs)
  const firstLoad = new Map<string, { kg: number; reps: number }>()
  for (const w of mesocycle) for (const d of w.days) for (const e of d.exercises) {
    if ((e.suggested_load_kg ?? 0) > 0 && !firstLoad.has(e.name)) firstLoad.set(e.name, { kg: e.suggested_load_kg as number, reps: Number(String(e.reps).split('-')[0].replace(/[^0-9]/g, '')) || 8 })
  }
  return [...firstLoad].flatMap(([name, v], k) => [1, 2, 3].map(n => ({
    id: `seen${k}-${n}`, user_id: PROFILE_ID, session_id: 'seen-sess', exercise_id: getExerciseId(name), exercise_name: name, set_number: n,
    weight_kg: v.kg, reps_completed: v.reps, is_bodyweight: false, is_warmup: false, completed_at: `${isoOf(when)}T10:0${n}:00.000Z`, date: isoOf(when),
  })))
})()
// The fixture's latest weigh-in date, which verify:home-weight counts its days from.
;(window as unknown as { __weighInTarget: unknown }).__weighInTarget = { date: isoOf(anchorDate()) }

// ?done=1 — TODAY'S SESSION FINISHED, every planned set logged, with one
// personal best beaten on the heaviest lift (design handoff 2a's Done panel,
// 10 Oct 2026). INPUT ONLY: the sets as the database holds them, the session
// row as finishing writes it, and one earlier, lighter set for the record to
// beat. What the panel says — time, count, PR — the app works out.
const DONE_TODAY = new URLSearchParams(location.search).get('done') === '1'
const doneSeed = (() => {
  if (!DONE_TODAY) return null
  const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const day = mesocycle.find(w => w.week_number === liveWeekNo)?.days.find(d => d.day === DAYS[todayIdx])
  if (!day) return null
  const heaviest = [...day.exercises].filter(e => (e.suggested_load_kg ?? 0) > 0)
    .sort((a, b) => (b.suggested_load_kg ?? 0) - (a.suggested_load_kg ?? 0))[0]
  const sets = day.exercises.flatMap(ex => Array.from({ length: ex.sets }, (_, i) => ({
    id: `dn-${ex.id}-${i}`, user_id: PROFILE_ID, session_id: 'sess-done',
    exercise_id: getExerciseId(ex.name) ?? ex.id, exercise_name: ex.name, set_number: i + 1,
    weight_kg: ex.suggested_load_kg ?? 0, reps_completed: 8, is_bodyweight: !(ex.suggested_load_kg ?? 0), is_warmup: false,
    completed_at: anchorDate().toISOString(), date: isoOf(anchorDate()),
  })))
  const before = heaviest ? [{
    id: 'dn-before', user_id: PROFILE_ID, session_id: 'sess-before',
    exercise_id: getExerciseId(heaviest.name) ?? heaviest.id, exercise_name: heaviest.name, set_number: 1,
    weight_kg: Math.max(2.5, (heaviest.suggested_load_kg ?? 0) - 5), reps_completed: 8, is_bodyweight: false, is_warmup: false,
    completed_at: new Date(anchorNowMs() - 6 * 86400000).toISOString(), date: isoOf(new Date(anchorNowMs() - 6 * 86400000)),
  }] : []
  return { sets: [...before, ...sets], prLift: heaviest?.name ?? null, planned: day.exercises.reduce((n, e) => n + e.sets, 0) }
})()
;(window as unknown as { __doneSeed: unknown }).__doneSeed = doneSeed && { prLift: doneSeed.prLift, planned: doneSeed.planned }
// TODAY'S MOVEMENT PREP, as the plan tags it (7 Nov 2026): a driver counting working sets leaves these rows out, the
// way every count on the app does. The plan's own tag, an input fact, never the app's decision read back.
;(window as unknown as { __primerNames: string[] }).__primerNames = (() => {
  const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const day = mesocycle.find(w => w.week_number === liveWeekNo)?.days.find(d => d.day === DAYS[todayIdx])
  return (day?.exercises ?? []).filter(e => e.tier === 'tier_0_primer').map(e => e.name)
})()

// A CARD WITH NO EXTERNAL LOAD ON TODAY'S SESSION — published for
// verify:bodyweight-progress §3, 23 Sep 2026. That section asked "today's first
// card" and its comment named Band Pull-Aparts; when new catalogue entries
// reshuffled the seeded plan, the first card became Medicine Ball Slams — a
// LOADED move — and the section was measuring a row it was never about. It is
// about a movement with no external load, so it is asked for by that: a band
// first where the day has one (the harder word to get right), otherwise any.
// Cardio machines are left out, as unloadedLoadLabel leaves them out.
;(window as unknown as { __unloadedTarget: unknown }).__unloadedTarget = (() => {
  const liveWeek = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const today = mesocycle.find(w => w.week_number === liveWeek)?.days.find(d => d.day === DAYS[todayIdx])
  const CARDIO = ['treadmill', 'stationary bike', 'rowing machine', 'elliptical machine']
  const unloaded = (today?.exercises ?? [])
    .map(e => ({ name: e.name, entry: getExerciseEntry(e.name) }))
    .filter(x => !!x.entry && !isExternallyLoaded(x.entry) && !x.entry.equipment.some(q => CARDIO.includes(q)))
  const pick = unloaded.find(x => x.entry!.equipment.includes('resistance band')) ?? unloaded[0]
  return pick ? { name: pick.name, equipment: pick.entry!.equipment } : null
})()

// WHICH DAY CARRIES A FINISHER, and what the plan says it is — published for
// verify:finisher, 14 Sep 2026. Same rule as rampTarget above: the driver asks
// the page rather than naming a weekday and an activity string, both of which
// have moved before. The longest one on offer, because the defect it guards is
// a row that cut its own text off and the longest string is where that shows.
;(window as unknown as { __finisherTarget: unknown }).__finisherTarget = (() => {
  // TRAINING DAYS ONLY. FinisherRow renders inside TodayPanel's workout branch;
  // a rest day shows the recovery card instead, so publishing one from there
  // sends the driver to a screen that never had the row on it. Found by doing
  // exactly that on the first run.
  //
  // AND FROM THE LIVE WEEK, NOT WEEK 1. The fixture's plan is nine days old, so
  // the screen renders week 2 — where the duration has already progressed
  // (18m in week 1, 20m on screen). Publishing week 1's number made the driver
  // argue with the app about a figure both had right. Same trap
  // calibrationDate above exists for.
  const liveWeekForFinisher = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const liveDays = mesocycle.find(w => w.week_number === liveWeekForFinisher)?.days ?? exercisePlan
  const withFinisher = liveDays
    .filter(d => d.exercises.length > 0 && !!d.recommendedCardio)
    .map(d => ({ day: d.day, date: nearestAnchorDate(d.day), activity: d.recommendedCardio!.activity, duration: d.recommendedCardio!.duration, rpe: d.recommendedCardio!.targetRpe }))
  if (withFinisher.length === 0) return null
  return withFinisher.reduce((best, d) => (d.activity.length > best.activity.length ? d : best))
})()

// A DAY WITH ITS CARDIO AND AN OPTIONAL MOBILITY CLOSE-OUT — published for
// verify:mobility-filler. Same rules as __finisherTarget: training days only,
// from the live week, asked of the plan rather than named.
;(window as unknown as { __mobilityTarget: unknown }).__mobilityTarget = (() => {
  // Each candidate is read in the plan week OF THE DATE the driver opens (nearestAnchorDate can fall in the week
  // before or after the anchor's, where its minutes differ: found 14 Nov 2026 when the day moved to a Sunday).
  const weekOf = (date: string) => mesocycle.find(w => w.week_number === getActiveMesocycleWeek(profile.created_at as string, new Date(`${date}T12:00:00`), mesocycle.length))?.days ?? exercisePlan
  const hit = DAYS.map(name => ({ name, date: nearestAnchorDate(name) }))
    .map(({ name, date }) => ({ date, d: weekOf(date).find(x => x.day === name) }))
    .find(({ d }) => !!d && d.exercises.length > 0 && !!d.recommendedCardio && !!d.mobilityFiller)
    ?.d
  if (!hit) return null
  return {
    day: hit.day, date: nearestAnchorDate(hit.day),
    cardio: hit.recommendedCardio!.activity, cardioMinutes: hit.recommendedCardio!.duration,
    mobility: hit.mobilityFiller!.activity, mobilityMinutes: hit.mobilityFiller!.duration,
  }
})()
// THE WEEK'S DATES FOR THE DOMING LINE — published for verify:pregnancy-audit (22 Nov 2026), only under ?pregnant=1.
// The driver walks these and reads each day's rows off the SCREEN (the screen's day is not always the fixture's: a
// row can be rotated on the way), so no weekday or lift is typed into it.
;(window as unknown as { __domingTarget: unknown }).__domingTarget = PREGNANT ? { candidates: DAYS.map(n => nearestAnchorDate(n)) } : null

// WHAT EACH DAY OF THE LIVE WEEK IS MADE OF — published for verify:day-length.
//
// The INPUTS a length is built from, never the worded length itself: the
// driver reads "~22 min · + 15 optional" off the screen and checks it against
// these seconds, so a helper that worded the wrong number cannot agree with
// itself. From the live week, training days only, like the targets above.
;(window as unknown as { __dayLengthTargets: unknown }).__dayLengthTargets = (() => {
  // THE WEEK OF THE DATE ON SCREEN, not the anchor's. A driver that pins
  // `today=` to a weekday's nearest date can land in the plan week before or
  // after the anchor's, where the same day runs a minute longer or shorter —
  // found on this driver's first run, as a header "arguing" with a programme
  // row about a figure both had right.
  const shown = new Date(`${TODAY_ISO}T12:00:00`)
  const liveWeek = getActiveMesocycleWeek(profile.created_at as string, shown, mesocycle.length)
  const liveDays = mesocycle.find(w => w.week_number === liveWeek)?.days ?? exercisePlan
  return {
    liveWeek,
    today: DAYS[shown.getDay()],
    days: liveDays.filter(d => d.exercises.length > 0).map(d => ({
      day: d.day,
      date: nearestAnchorDate(d.day),
      focus: d.focus,
      totalSeconds: estimateDaySeconds(d),
      optionalSeconds: optionalFillerSeconds(d),
      workingSets: d.exercises.filter(e => (e as unknown as { tier?: string }).tier !== 'tier_0_primer').reduce((n, e) => n + e.sets, 0),
      allSets: d.exercises.reduce((n, e) => n + e.sets, 0),
      cardio: d.recommendedCardio ? { activity: d.recommendedCardio.activity, minutes: d.recommendedCardio.duration, timing: d.recommendedCardio.timing, filler: !!d.recommendedCardio.is_filler } : null,
      mobilityMinutes: d.mobilityFiller?.duration ?? null,
      hasOverheadPress: d.exercises.some(e => getExerciseEntry(e.name)?.movement_pattern === 'vertical_push'),
      warmupMinutes: Math.round((d.warmup?.total_seconds ?? 0) / 60),
    })),
  }
})()

// THE LIVE WEEK'S PRESCRIBED ACTIVITY — published for verify:planned-activity.
//
// Same rule as the two targets above: the driver asks the page what the plan
// says rather than naming a weekday and a number, both of which move. FROM THE
// LIVE WEEK for the reason recorded above — the fixture's plan is nine days old
// so week 2 is on screen, and the walk's minutes step per BLOCK, so a driver
// reading week 1 would argue with the app about a figure both had right.
// Null for every profile but ?walker=1, which is what makes the driver's own
// "the fixture really is a walking plan" check able to fail.
;(window as unknown as { __walkTarget: unknown }).__walkTarget = (() => {
  const liveWeekForWalk = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const liveDays = mesocycle.find(w => w.week_number === liveWeekForWalk)?.days ?? exercisePlan
  const today = liveDays.find(d => d.day === DAYS[anchorDate().getDay()])
  const anyDay = liveDays.find(d => d.plannedActivity)
  const pick = today?.plannedActivity ? today : anyDay
  if (!pick?.plannedActivity) return null
  return {
    day: pick.day,
    date: nearestAnchorDate(pick.day),
    isToday: pick.day === DAYS[anchorDate().getDay()],
    exercises: pick.exercises.length,
    ...pick.plannedActivity,
  }
})()

// A REST DAY IN THE LIVE WEEK — published for verify:cardio-session, 15 Sep
// 2026. The screen control that makes a day a cardio day lives on the rest-day
// card, so the driver needs a day that HAS one. Asked of the page rather than
// named, for the reason the two targets above record: weekday names move.
// A TRUE REST DAY IS A WEEKDAY THE PLAN HAS NO ROW FOR — TodayPanel's
// `isRestDay` is literally `!workout`. __restDayTarget below finds a day with
// an EMPTY row, which is a different card (ActiveRecoveryCard), and driving
// the rest-day rebuild against it measured the wrong component for an hour.
// This names the weekday the plan omits, or null when it omits none.
// THE FIRST EASY RUN OF WEEK 1 (strategy slice 6), for verify:running-day: found by what the plan holds, dated by walking
// the calendar from the plan's own start. Null for every profile but ?runner=1.
const RUN_TARGET = (() => {
  const week1 = mesocycle.find(w => w.week_number === 1)
  const run = week1?.days.find(d => d.plannedActivity?.activity === 'Run' && d.focus === 'Easy run')
  if (!run) return null
  const start = new Date(profile.created_at as string); start.setHours(12, 0, 0, 0)
  for (let i = 0; i < 7; i++) {
    const d = new Date(start); d.setDate(d.getDate() + i)
    if (DAYS[d.getDay()] !== run.day) continue
    const before = new Date(d); before.setDate(before.getDate() - 3)
    return { day: run.day, date: isoOf(d), planned: run.plannedActivity!.duration, focus: run.focus, loggedRunDate: isoOf(before) }
  }
  return null
})()

;(window as unknown as { __runTarget: unknown }).__runTarget = RUN_TARGET

;(window as unknown as { __pathwayTarget: unknown }).__pathwayTarget = (() => {
  // THE PATHWAY'S FIRST HOME STRENGTH DAY (his 13 Nov 2026 strategy, slice 3), for verify:pathway. Week 3 of the
  // walker's plan, found by what the plan holds and dated by walking the calendar from the plan's own start. Null for
  // every profile but ?walker=1.
  const week3 = mesocycle.find(w => w.week_number === 3)
  const strength = week3?.days.find(d => d.exercises.length > 0 && d.recommendedCardio)
  const walkOnly = week3?.days.find(d => d.plannedActivity && d.exercises.length === 0)
  if (!strength || !walkOnly) return null
  const start = new Date(profile.created_at as string); start.setHours(12, 0, 0, 0)
  const dateFor = (dayName: string) => {
    for (let i = 14; i < 21; i++) { const d = new Date(start); d.setDate(d.getDate() + i); if (DAYS[d.getDay()] === dayName) return isoOf(d) }
    return null
  }
  return {
    day: strength.day, date: dateFor(strength.day), names: strength.exercises.map(e => e.name),
    walk: strength.recommendedCardio, walkDay: walkOnly.day, walkDate: dateFor(walkOnly.day),
  }
})()

;(window as unknown as { __noRowDay: unknown }).__noRowDay = (() => {
  const liveWeek = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const liveDays = mesocycle.find(w => w.week_number === liveWeek)?.days ?? exercisePlan
  const named = new Set(liveDays.map(d => d.day))
  const missing = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].find(d => !named.has(d))
  if (!missing) return null
  return { day: missing, date: nearestAnchorDate(missing) }
})()

;(window as unknown as { __restDayTarget: unknown }).__restDayTarget = (() => {
  const liveWeekForRest = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const liveDays = mesocycle.find(w => w.week_number === liveWeekForRest)?.days ?? exercisePlan
  const rest = liveDays.find(d => d.exercises.length === 0 && !d.plannedActivity)
  if (!rest) return null
  return { day: rest.day, date: nearestAnchorDate(rest.day) }
})()

// AN EMPTY ROW THAT CARRIES A SUGGESTION — ActiveRecoveryCard with its
// "Suggested" cardio row, the card in Ashley's 27 Sep screenshot, for
// verify:rest-day §8. Null when this plan has no such day.
;(window as unknown as { __suggestedCardioDay: unknown }).__suggestedCardioDay = (() => {
  const liveWeek = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const liveDays = mesocycle.find(w => w.week_number === liveWeek)?.days ?? exercisePlan
  const day = liveDays.find(d => d.exercises.length === 0 && !d.plannedActivity && !!d.recommendedCardio)
  if (!day) return null
  return { day: day.day, date: nearestAnchorDate(day.day), activity: day.recommendedCardio!.activity }
})()

// TODAY'S FOCUS, from THIS page's plan — for verify:rest-day-race, 14 Sep 2026.
// Its last check compared the coach's first bubble with Home's session name,
// but read the coach off chat.html and Home off real.html: two harness pages,
// two separately generated plans, so the same weekday holds a different
// session and the comparison could only ever pass by coincidence. Each page
// now names its own, and the check asks each surface to agree with the plan it
// is actually rendering.
;(window as unknown as { __todayFocus: unknown }).__todayFocus =
  exercisePlan.find(d => d.day === DAYS[anchorDate().getDay()])?.focus ?? null
const macros: MacroTargets | null = computeTargets(profile)

// ?refit=1&drift=N — A DAY WHOSE TARGET HAS MOVED AWAY FROM ITS MEALS.
//
// ITS OWN MEALS AND ITS OWN TARGET, and both halves of that are measured
// rather than chosen to look right.
//
// The three meals this harness has always carried cannot serve here, and
// finding out why is the useful part: their macros are hand-written
// (480/720/780 kcal) while their INGREDIENT LIST is the same 180g chicken and
// 120g rice, which food-db prices at 442 kcal. checkMealRefit scales the
// ingredients and then recomputes from the food database — deliberately, so a
// card never states a number the food will not deliver — so on that fixture
// the "after" bears no relation to the "before" and the day cannot be made to
// fit at ANY factor. Measured: at drift 1.0, 1.15, 1.35 and 0.8, needed=false
// every time. A driver written against it would have proved nothing and passed
// its no-offer checks vacuously.
//
// So the refit run gets four meals whose stated macros ARE their ingredients'
// macros, and a target derived from the day itself, so drift=1 fits exactly by
// construction. Measured across seven factors before these two were picked:
// 1.0 fits and offers nothing; 1.5 and above no longer fits and the resize
// lands it back inside tolerance. Everything between 1.0 and 1.35 is absorbed
// silently by assembleDay, which is Ashley's anti-nag ruling working and is
// the reason the drifted run uses 1.6.
const REFIT = new URLSearchParams(location.search).get('refit') === '1'
const DRIFT = Number(new URLSearchParams(location.search).get('drift') ?? '1')
const priced = (slot: string, name: string, ingredients: { name: string; quantity: number; unit: string }[]) => {
  const m = computeMealMacros(ingredients)
  return {
    slot, name, ingredients, tags: [] as string[],
    macros: { calories: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) },
  }
}
// WRITTEN AS BOUGHT, RAW OR DRY (20 Oct 2026). Since H36/M64 (18 Oct) every
// stored meal is READ raw or dry: readPools turns "150g chicken breast"
// (cooked) into "205g raw chicken breast", in kitchen steps, and re-costs it.
// Written cooked, this fixture was a meal in a state no stored meal can be
// read in any more: the refit's trial resized the cooked lines, the write went
// through the real store, the re-read converted them, and the card's promise
// (lunch 944 kcal) and the screen (930) were two reads of one meal. App never
// sees that, because its pools come from readPools from the first load. These
// are the weights the read itself gives for the old lines (205g raw breast,
// 55g dry rice, 285g raw potato), so the day keeps its size; INPUT only.
const refitChosen = {
  breakfast: priced('breakfast', 'Porridge with milk', [{ name: 'oats', quantity: 80, unit: 'g' }, { name: 'milk', quantity: 250, unit: 'ml' }]),
  // ?spoon=1 adds a spoon of oil, so a resize has a spoon amount to round
  // (verify:kitchen-amounts). Off by default: every other run of this fixture
  // keeps the meals, and therefore the targets, it always had.
  // ON THE LUNCH, NOT THE DINNER (20 Oct 2026, M59's 10% bands), measured: the
  // refit sizes each meal to its share of the day (27/36/27/10 for three meals
  // and a snack), and with the oil the dinner was 37% of the day against a 27%
  // share. It grew 1.17x while the day grew 1.6x, so the day's fat landed 10.2%
  // under (78 of 88 g): inside the old 25% band, outside the new 10%, so the app
  // honestly offered nothing. No real dish is that far off its share (each is
  // made within 7% of it). On the lunch every meal sits near its share and the
  // resize lands the day on target (2,829 kcal, fat 87 of 88 g).
  lunch: priced('lunch', 'Chicken and rice', [{ name: 'raw chicken breast', quantity: 205, unit: 'g' }, { name: 'dry white rice', quantity: 55, unit: 'g' },
    ...(new URLSearchParams(location.search).get('spoon') === '1' ? [{ name: 'olive oil', quantity: 1, unit: 'tbsp' }] : [])]),
  dinner: priced('dinner', 'Salmon and potatoes', [{ name: 'salmon', quantity: 150, unit: 'g' }, { name: 'raw potato', quantity: 285, unit: 'g' }]),
  snack: priced('snack', 'Yoghurt and banana', [{ name: 'greek yoghurt 0%', quantity: 170, unit: 'g' }, { name: 'banana', quantity: 120, unit: 'g' }]),
}
const refitBase = (['breakfast', 'lunch', 'dinner', 'snack'] as const).reduce(
  (a, sl) => ({
    calories: a.calories + refitChosen[sl].macros.calories, protein: a.protein + refitChosen[sl].macros.protein,
    carbs: a.carbs + refitChosen[sl].macros.carbs, fat: a.fat + refitChosen[sl].macros.fat,
  }),
  { calories: 0, protein: 0, carbs: 0, fat: 0 },
)
const driftedMacros: MacroTargets | null = REFIT
  ? {
    calories: Math.round(refitBase.calories * DRIFT),
    protein: Math.round(refitBase.protein * DRIFT),
    carbs: Math.round(refitBase.carbs * DRIFT),
    fat: Math.round(refitBase.fat * DRIFT),
  }
  : macros

const today = isoOf(anchorDate())
const ATE_OVER = new URLSearchParams(location.search).get('ateover') != null ? Number(new URLSearchParams(location.search).get('ateover')) : null
// ?swappedpast=1 — A DAY EARLIER THIS WEEK, REPLACED BY FOOTBALL. For M14
// (9 Oct 2026): "I did something else instead — football, 60 min, Hard" left a
// ⇄ on the strip and a day card that still showed the planned session.
// ?swapped=1 above swaps TODAY, whose card has always said so; the gap was a
// day you have to tap to look at, which a past day always is.
//
// Two days back is one of this fixture's four training days (availableIdx) and
// sits inside the same Monday-to-Sunday week as the anchor Wednesday, so the
// strip has a cell for it. The two rows are exactly what the What-happened
// sheet writes: the day flag, and the activity's own cardio log.
const SWAPPED_PAST = new URLSearchParams(location.search).get('swappedpast') === '1'
const swappedPastDate = isoOf(new Date(anchorNowMs() - 2 * 86400000))
;(window as unknown as { __swappedPast: unknown }).__swappedPast = SWAPPED_PAST
  ? { date: swappedPastDate, dayName: DAYS[new Date(`${swappedPastDate}T12:00:00`).getDay()] }
  : null
const db: Db = {
  fitness_profiles: [{ ...profile, id: PROFILE_ID }],
  // A weigh-in so the Dashboard's trend has something real to draw rather
  // than rendering its empty state, which is not what the tour spotlights.
  // ?held=1 (verify:weigh-in §5): yesterday's weigh-in was a surprising 62 kg
  // that she confirmed, so it is saved and WAITING, and there is none today. And an ordinary 80 kg the day before (15 Nov
  // 2026, his "Need a week of readings": a target moves only on weigh-ins on 3 days in the last 7, so today's makes three).
  daily_metrics: WEIGH_IN_HELD ? [
    { id: 'm0', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - 2 * 86400000)), weight_kg: 80 },
    { id: 'm1', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - 86400000)), weight_kg: 62 },
    { id: 'm2', profile_id: PROFILE_ID, date: '2026-08-21', weight_kg: 80.6 },
  ] : [
    { id: 'm1', profile_id: PROFILE_ID, date: today, weight_kg: 80 },
    { id: 'm2', profile_id: PROFILE_ID, date: '2026-08-21', weight_kg: 80.6 },
    // ?weighins=1: one more weigh-in INSIDE the plan (which began nine days before the anchor), so
    // "since week 1" has a real in-plan starting point; the 21 Aug one predates the plan and must
    // never be it (verify:home-weight).
    ...(new URLSearchParams(location.search).get('weighins') === '1'
      ? [{ id: 'm3', profile_id: PROFILE_ID, date: isoOf(daysAgo(3)), weight_kg: 80.4 }]
      : []),
  ],
  water_logs: [],
  // Two logged sessions inside the current plan week, so consistency has
  // something real to count.
  // Column names matter: getRecentLogs filters on user_id / is_warmup and
  // orders by completed_at, not the names I reached for first.
  // 2 days back: the plan started 9 days ago so that date is inside the
  // CURRENT plan week, and it falls on one of the four available weekdays.
  // (1 and 3 days back are neither, which is why the first fixture read 0/1.)
  exercise_set_logs: [
    ...seenLoadedSeed,
    ...(AWAY > 0 && TRAINED ? [1, 2, 3].map(n => ({
      id: `tr${n}`, user_id: PROFILE_ID, session_id: 'trained-sess', exercise_id: getExerciseId('Hip Thrust'), exercise_name: 'Hip Thrust', set_number: n,
      weight_kg: 60, reps_completed: 8, is_bodyweight: false, is_warmup: false,
      completed_at: new Date(anchorNowMs() - 2 * 86400000).toISOString(), date: isoOf(new Date(anchorNowMs() - 2 * 86400000)),
    })) : []),
    ...(AWAY > 0 || FIRST_LIFTS ? [] : [1]).map((back, i) => ({
      id: `l${i}`, user_id: PROFILE_ID, exercise_name: 'Barbell Squats', set_number: 1,
      weight_kg: 60, reps_completed: 8, is_bodyweight: false, is_warmup: false,
      completed_at: new Date(anchorNowMs() - (back + 1) * 86400000).toISOString(),
      date: isoOf(new Date(anchorNowMs() - (back + 1) * 86400000)),
    })),
    // ?logged=1 (above). session_id and exercise_id are both required here and
    // are not on the row beside it: getLastSessionSets filters on exercise_id
    // and groups by session_id, while the consistency read that row serves
    // uses neither. A row missing them reads as "nothing logged" — which looks
    // exactly like the fixture working and the feature being absent.
    // PULL-UPS, not some other bodyweight movement, and the choice is the
    // point: this fixture's today session has Pull-Ups as its MAIN LIFT, so
    // the exercise detail — and the graph that was permanently empty — is
    // reachable by tapping a row a person would actually tap. A history
    // seeded against an exercise not in the plan leaves the graph verifiable
    // only in theory.
    // Getting better over three weeks, the newest inside the 7-day window
    // Home's "Recent PRs" filters on. Rising 8 -> 11 -> 14 so the best is
    // unambiguous and the graph has a direction to draw.
    // Plus one belt session on Dips, because "once a belt goes on, added
    // weight is the record" is a separate rendering (+kg, not reps) and a
    // check that only ever sees reps would pass with that branch deleted.
    ...(bwNextTarget
      ? bwNextTarget.reps.map((r, i) => {
          const at = daysAgo(bwDaysAgo); at.setHours(10, i, 0, 0)
          return {
            id: `bwn${i}`, user_id: PROFILE_ID, session_id: 'sess-bwnext',
            exercise_id: getExerciseId(bwNextTarget.name), exercise_name: bwNextTarget.name,
            set_number: i + 1, weight_kg: 0, reps_completed: r,
            is_bodyweight: true, is_warmup: false, drop_index: 0,
            completed_at: at.toISOString(), date: isoOf(at),
          }
        })
      : []),
    ...(BWPR
      ? [
          ...[20, 13, 2].map((back, i) => ({
            id: `bw${i}`, user_id: PROFILE_ID, session_id: `bw-sess-${i}`,
            exercise_id: getExerciseId(bwprLift), exercise_name: bwprLift,
            set_number: 1, weight_kg: 0, reps_completed: [8, 11, 14][i],
            is_bodyweight: true, is_warmup: false,
            completed_at: new Date(anchorNowMs() - back * 86400000).toISOString(),
            date: isoOf(new Date(anchorNowMs() - back * 86400000)),
          })),
          // AN EARLIER, LIGHTER BELT SESSION — added 9 Oct 2026. The +12kg
          // below used to be the only belt set ever logged, and reached Home's
          // "Recent PRs" as a record. A first log is a baseline now (M12): it
          // has to BEAT something to be one, so the fixture gives it something
          // to beat.
          {
            id: 'bwbelt0', user_id: PROFILE_ID, session_id: 'bw-sess-belt0',
            exercise_id: getExerciseId('Dips') ?? 'dips', exercise_name: 'Dips',
            set_number: 1, weight_kg: 0, reps_completed: 5, added_load_kg: 10,
            is_bodyweight: true, is_warmup: false,
            completed_at: new Date(anchorNowMs() - 10 * 86400000).toISOString(),
            date: isoOf(new Date(anchorNowMs() - 10 * 86400000)),
          },
          // A TIMED HOLD (device test, 29 Nov 2026, B10): a plank logs its
          // seconds in the reps box, and Progress read "Side Plank · 40 reps".
          // An earlier, shorter hold so the 40 is a best, older than the pull
          // so Home's latest-PR cell is unchanged.
          ...[[12, 30], [4, 40]].map(([back, secs], i) => ({
            id: `bwhold${i}`, user_id: PROFILE_ID, session_id: `bw-sess-hold${i}`,
            exercise_id: getExerciseId('Side Plank') ?? 'side-plank', exercise_name: 'Side Plank',
            set_number: 1, weight_kg: 0, reps_completed: secs,
            is_bodyweight: true, is_warmup: false,
            completed_at: new Date(anchorNowMs() - back * 86400000).toISOString(),
            date: isoOf(new Date(anchorNowMs() - back * 86400000)),
          })),
          {
            id: 'bwbelt', user_id: PROFILE_ID, session_id: 'bw-sess-belt',
            exercise_id: getExerciseId('Dips') ?? 'dips', exercise_name: 'Dips',
            set_number: 1, weight_kg: 0, reps_completed: 5, added_load_kg: 12,
            is_bodyweight: true, is_warmup: false,
            completed_at: new Date(anchorNowMs() - 3 * 86400000).toISOString(),
            date: isoOf(new Date(anchorNowMs() - 3 * 86400000)),
          },
        ]
      : []),
    ...(awayTarget
      ? Array.from({ length: awayTarget.sets }, (_, i) => {
          const at = daysAgo(awayTarget.days); at.setHours(10, i, 0, 0)
          return {
            id: `away${i}`, user_id: PROFILE_ID, session_id: 'sess-away',
            exercise_id: getExerciseId(awayTarget.name), exercise_name: awayTarget.name,
            set_number: i + 1, weight_kg: awayTarget.lastKg, reps_completed: awayTarget.topReps,
            is_bodyweight: false, is_warmup: false, drop_index: 0,
            completed_at: at.toISOString(), date: isoOf(at),
          }
        })
      : []),
    ...(doneSeed?.sets ?? []),
    ...(effortTarget?.seeded
      ? Array.from({ length: (effortTarget as { loggedSets?: number }).loggedSets ?? effortTarget.sets }, (_, i) => {
          const at = daysAgo(7); at.setHours(10, i, 0, 0)
          return {
            id: `eff${i}`, user_id: PROFILE_ID, session_id: 'sess-effort',
            exercise_id: getExerciseId(effortTarget.name), exercise_name: effortTarget.name,
            set_number: i + 1, weight_kg: effortTarget.lastKg, reps_completed: effortTarget.kind === 'top' ? (effortTarget as { repsHigh: number }).repsHigh
              : effortTarget.kind === 'easyask' ? (effortTarget as { repsHigh: number }).repsHigh + (i === ((effortTarget as { loggedSets?: number }).loggedSets ?? effortTarget.sets) - 1 ? 3 : 0) : effortTarget.repsLow,
            is_bodyweight: false, is_warmup: false, drop_index: 0,
            rpe: effortTarget.kind === 'easy' && i === ((effortTarget as { loggedSets?: number }).loggedSets ?? effortTarget.sets) - 1 ? 5 : null,
            completed_at: at.toISOString(), date: isoOf(at),
          }
        })
      : []),
    ...(loggedTarget
      ? Array.from({ length: Math.min(3, loggedTarget.sets) }, (_, i) => ({
          id: `lg${i}`, user_id: PROFILE_ID, session_id: 'sess-logged',
          exercise_id: getExerciseId(loggedTarget.name), exercise_name: loggedTarget.name,
          set_number: i + 1, weight_kg: loggedTarget.liftedKg,
          // The BOTTOM of the range on every set: a whole session, short of the top, so the hold branch whatever the range is.
          // (It was one rep, which since 22 Dec 2026 is far short of any range and a step down.)
          reps_completed: loggedTarget.reps, is_bodyweight: false, is_warmup: false,
          completed_at: new Date(anchorNowMs() - 2 * 86400000).toISOString(),
          date: isoOf(new Date(anchorNowMs() - 2 * 86400000)),
        }))
      : []),
  ],
  // ?swapped=1 — the day Ashley told the coach she had done Muay Thai instead.
  // Off by default so every existing run of this harness is unchanged. On, it
  // supplies the one row the panel reads through useTrainingWeek, which is the
  // only way to see on screen what a source check cannot show: whether the
  // session card still offers a workout she has already replaced.
  // ?moved=1 — "I'll do it tomorrow". Same shape as ?swapped=1 above and for
  // the same reason: one row is the only way to see on screen what a source
  // check cannot show. Today IS a training day in this fixture and tomorrow
  // is not (availableIdx), so this is the ordinary case — the session moves
  // to the next free day, which is the one she asked for.
  workout_sessions: doneSeed
    ? [{ id: 'sess-done', profile_id: PROFILE_ID, date: today, is_completed: true, duration_minutes: 46,
        started_at: anchorDate().toISOString(), finished_at: anchorDate().toISOString() }]
    : new URLSearchParams(location.search).get('swapped') === '1'
    // With ?oldwalk=1 the swap is the walk logged today (his morning of 27 Nov 2026), so the day's line has minutes.
    ? [{ id: 'ws-swap', profile_id: PROFILE_ID, date: today, is_completed: false, swapped_for_activity: new URLSearchParams(location.search).get('oldwalk') === '1' ? 'Walk' : 'Muay Thai' }]
    : new URLSearchParams(location.search).get('moved') === '1'
    ? [{
        id: 'ws-move', profile_id: PROFILE_ID, date: today, is_completed: false,
        split_type: 'moved', duration_minutes: 0,
        moved_to_date: isoOf(new Date(anchorNowMs() + 86400000)),
      }]
    : SWAPPED_PAST
    ? [{ id: 'ws-swap-past', profile_id: PROFILE_ID, date: swappedPastDate, is_completed: false, split_type: 'swapped', duration_minutes: 0, swapped_for_activity: 'Football' }]
    : [],
  cardio_logs: [
    ...(RAN_LONG && RUN_TARGET
      ? [{ id: 'c-ran', user_id: PROFILE_ID, date: RUN_TARGET.loggedRunDate, activity_name: 'Run', duration_minutes: 30, intensity_rpe: 4, notes: null, completed_at: `${RUN_TARGET.loggedRunDate}T08:00:00.000Z` }]
      : []),
    ...(SWAPPED_PAST
      ? [{
          id: 'c-football', user_id: PROFILE_ID, date: swappedPastDate, activity_name: 'Football',
          duration_minutes: 60, intensity_rpe: 7, notes: 'Swapped in place of the prescribed lifting session',
          completed_at: new Date(anchorNowMs() - 2 * 86400000).toISOString(),
        }]
      : []),
    // ?oldwalk=1: a walk logged earlier today, read back from the server (no Undo can reach it), as INPUT, so
    // verify:cardio-remove can take it off (his report 27 Nov 2026: "I accidentally added a walk today").
    ...(new URLSearchParams(location.search).get('oldwalk') === '1'
      ? [{ id: 'c-oldwalk', user_id: PROFILE_ID, date: today, activity_name: 'Walk', duration_minutes: 5, intensity_rpe: 3, notes: null, completed_at: new Date(anchorNowMs() - 3 * 3600000).toISOString() }]
      : []),
    // ?circuit=1: two timer blocks already logged today, as INPUT (the rows the round timer's sheet
    // writes), so verify:circuit-log can ask what the Today card offers (her circuit ruling A, 8 Oct 2026).
    ...(new URLSearchParams(location.search).get('circuit') === '1'
      ? [
          { id: 'c1', user_id: PROFILE_ID, date: today, activity_name: 'Skipping rope', duration_minutes: 15, intensity_rpe: 7, notes: '5 × 3 min', completed_at: anchorDate().toISOString() },
          { id: 'c2', user_id: PROFILE_ID, date: today, activity_name: 'Assault bike', duration_minutes: 4, intensity_rpe: 8, notes: '5 × 15s, 45s rest', completed_at: anchorDate().toISOString() },
        ]
      : []),
  ],
  // A logged step count so the new ring renders — without one the row is
  // still the input, which is a different state.
  daily_steps: [{ id: 's1', profile_id: PROFILE_ID, date: today, steps: 7400 }],
  // ?ateover=N (with ?refit=1&drift=1, whose day sits exactly on its target):
  // lunch eaten N kcal heavier than its planned dish — verify:day-as-shown,
  // runs 3-4 H24 and Ashley's ruling A (10 Oct 2026).
  meal_events: ATE_OVER != null
    ? [{ id: 'me-over', profile_id: PROFILE_ID, date: today, slot: 'lunch', event_type: 'confirmed',
        meal_name: refitChosen.lunch.name,
        macros: { kcal: refitChosen.lunch.macros.calories + ATE_OVER, protein: refitChosen.lunch.macros.protein, carbs: refitChosen.lunch.macros.carbs + Math.round(ATE_OVER * 0.15), fat: refitChosen.lunch.macros.fat + Math.round(ATE_OVER * 0.045) },
        source: 'manual', client_id: 'seed-over', created_at: anchorDate().toISOString() }]
    : new URLSearchParams(location.search).get('ate') === '1'
    ? [
        // Eaten under the name the slot still shows — the quiet-note case.
        { id: 'me1', profile_id: PROFILE_ID, date: today, slot: 'breakfast', event_type: 'confirmed',
          meal_name: 'Porridge with almond butter', macros: { kcal: 480, protein: 18, carbs: 60, fat: 18 },
          source: 'manual', client_id: 'seed-breakfast', created_at: anchorDate().toISOString() },
        // Eaten under a name the plan has since moved away from — the
        // name-preservation case. 610, deliberately not the pick's 720.
        { id: 'me2', profile_id: PROFILE_ID, date: today, slot: 'lunch', event_type: 'confirmed',
          meal_name: 'Leftover chilli and rice', macros: { kcal: 610, protein: 40, carbs: 70, fat: 15 },
          source: 'manual', client_id: 'seed-lunch', created_at: anchorDate().toISOString() },
      ]
    // ?pastate=1 (strategy slice 4d): two meals logged on MONDAY of the anchor's week (the anchor is a Wednesday) and
    // nothing on Tuesday, so the week's average has one logged day of two finished ones. INPUT only.
    : PAST_ATE
    ? [
        { id: 'me-p1', profile_id: PROFILE_ID, date: '2026-09-14', slot: 'breakfast', event_type: 'confirmed',
          meal_name: 'Porridge', macros: { kcal: 900, protein: 60, carbs: 100, fat: 25 },
          source: 'manual', client_id: 'seed-past-1', created_at: anchorDate().toISOString() },
        { id: 'me-p2', profile_id: PROFILE_ID, date: '2026-09-14', slot: 'dinner', event_type: 'confirmed',
          meal_name: 'Chicken and rice', macros: { kcal: 1500, protein: 110, carbs: 160, fat: 40 },
          source: 'manual', client_id: 'seed-past-2', created_at: anchorDate().toISOString() },
      ]
    : [],
  meal_plan_picks: [], meal_plan_slots: [],
  favorite_meals: [], grocery_items: [], load_suggestions: [], pending_actions: [],
  // ?kneeease=1 — A KNEE EASE-OFF RUNNING (Sam, 20 Oct 2026): the row a "knee's a bit off" answer leaves, ending in
  // two days. INPUT only; whether a run asks about it is the app's answer (cardio-ease-off.ts).
  plan_adaptations: KNEE_EASE ? [kneeEaseRow(PROFILE_ID)] : [], user_facts: [], user_context_facts: [], user_goals: [],
  chat_messages: [], exercise_plans: [], mesocycle_weeks: [],
  // ?anchor=1 / ?held=1: the target row every account has had since 9 Oct 2026
  // — what set the targets at sign-up (anchorTargetsAtSignUp), at the 80 kg
  // the fixture started on. Behind a flag because the drivers written before
  // that date were built on an empty table.
  daily_nutrition_targets: (WEIGH_IN_ANCHOR || WEIGH_IN_HELD) && macros ? [{
    id: 't1', profile_id: PROFILE_ID, date: String(profile.created_at).slice(0, 10), workout_split: 'REST',
    target_calories: macros.calories, target_protein_g: macros.protein, target_carbs_g: macros.carbs, target_fats_g: macros.fat,
    calculated_weight_kg: profile.weight_kg,
  }] : [], workout_exercises: [], weight_basis_offers: [],
}
// A DRIVER'S OWN ROWS. A script the driver registers to run before the page
// (Page.addScriptToEvaluateOnNewDocument) may define window.__seedDb; it is
// handed the tables before the app reads anything. Nothing defines it by
// default. It supplies INPUT only — rows as the database would hold them —
// never anything the app derives.
;(window as unknown as { __seedDb?: (tables: typeof db, ctx: { profileId: string; today: string }) => void }).__seedDb?.(db, { profileId: PROFILE_ID, today })
if (FATLOSS) {
  const kgOn = (k: number) => FATLOSS === 'fast' ? (k <= 6 ? 79 : k >= 14 ? 81 : 80) : FATLOSS === 'bmr' ? (k <= 6 ? 94 : k >= 14 ? 96 : 95) : 80
  db.daily_metrics = Array.from({ length: 21 }, (_, k) => ({ id: `fl-m${k}`, profile_id: PROFILE_ID, date: isoOf(daysAgo(k)), weight_kg: kgOn(k), updated_at: daysAgo(k).toISOString() }))
  const skipped = (d: Date) => FATLOSS === 'logging' && (d.getDay() === 0 || d.getDay() === 6 || isoOf(d) === isoOf(daysAgo(2)))
  db.meal_events = Array.from({ length: 14 }, (_, i) => daysAgo(i + 1)).filter(d => !skipped(d)).flatMap((d, i) => (['breakfast', 'lunch', 'dinner'] as const).map(slot => ({
    id: `fl-e${i}-${slot}`, profile_id: PROFILE_ID, date: isoOf(d), slot, event_type: 'confirmed', meal_name: `Plan ${slot}`,
    macros: { kcal: 800, protein: 55, carbs: 85, fat: 25 }, source: 'manual', client_id: `fl-${i}-${slot}`, created_at: d.toISOString(), voided_at: null,
  })))
  db.daily_steps = Array.from({ length: 14 }, (_, i) => ({ id: `fl-s${i}`, profile_id: PROFILE_ID, date: isoOf(daysAgo(i + 1)), steps: 7000 }))
}
// &slow-meals=MS: every meal_events read and write waits MS (verify:meal-tick §5, his device check of 29 Nov 2026).
{ const ms = Number(new URLSearchParams(location.search).get('slow-meals') ?? 0); if (ms > 0) (window as unknown as Record<string, unknown>).__slowTables = { meal_events: ms } }
setSupabaseClient(makeFakeSupabase(db) as never)
// The stored rows, for a driver that must read the FIGURE the app wrote rather
// than the words it drew — the cardio drivers check the RPE a tap stored, the
// same exposure chat.tsx already makes for the coach drivers.
;(window as unknown as Record<string, unknown>).__fakeDb = db
// The session delete's planner, for a driver to ask what no screen offers (a day note is never listed in history).
;(window as unknown as Record<string, unknown>).__sessionDelete = () => import('@/lib/session-delete')

// The Additional Work row for ?absurd=1. Declared through the same record
// the app itself writes, so the section renders exactly as it does for a
// trainee who typed "I also did..." — and picked as the first dumbbell
// movement NOT already in today's session, because a declared exercise that
// IS in the plan is correctly filtered out of Additional Work and the row
// would silently never appear.
if (ABSURD) {
  const planned = new Set((exercisePlan.find(d => d.day === DAYS[todayIdx])?.exercises ?? []).map(e => e.name))
  const name = ['Lateral Raises', 'Hammer Curls', 'Dumbbell Curls', 'Dumbbell Flyes'].find(n => !planned.has(n))!
  ;(window as unknown as { __absurdExercise: string }).__absurdExercise = name
  saveActiveSessionRecord({
    profileId: PROFILE_ID, date: today, dayName: DAYS[todayIdx], liveWeek: 1,
    status: 'running', startedAtIso: anchorDate().toISOString(), lastActivityIso: anchorDate().toISOString(),
    declaredOffPlan: [name],
  })
}

// Real meals, shaped like generate-meals' output, so the `meals` stop has
// something with real height under it rather than an empty-state card.
const meal = (slot: string, name: string, kcal: number, prep = '') => ({
  slot, name,
  ingredients: [{ name: 'chicken breast', quantity: 180, unit: 'g' }, { name: 'basmati rice', quantity: 120, unit: 'g' }],
  macros: { calories: kcal, protein: 45, carbs: 60, fat: 12 },
  tags: [],
  prep,
})

// THE METHOD, AS THREE INPUTS AND NOTHING ELSE.
//
// The fixture chooses what is STORED against each meal and stops there: a
// clean method, a method that names an amount, and no method at all. Whether
// each one reaches the screen, and where, is the app's decision and the thing
// verify:meal-method is measuring. Assembling the rendered output here — for
// instance by pre-stripping the middle one — would be the harness testing
// itself, which is how verify:prep-weight spent weeks proving nothing.
const CLEAN_METHOD = 'Season the chicken and sear it skin-side down until golden, then finish it in the oven while the rice steams. Rest it before slicing.'
const METHOD_WITH_AN_AMOUNT = 'Fry the 180g chicken breast until golden, then stir through the rice.'
// ?ate=1 — ROADMAP ITEM 9. Two things a preference change must not do to a
// meal already eaten. Breakfast contains almond butter and the profile below
// turns on nut-free, so the re-check trips on a meal that is ALREADY LOGGED
// under the same name: it must get the quiet note, not the red "swap it"
// warning. Lunch is logged under a DIFFERENT name from today's pick, which is
// what happens after a swap or an added food: the heading must stay the name
// that was eaten, over the calories that were eaten.
const ATE = new URLSearchParams(location.search).get('ate') === '1'
const nuttyBreakfast = {
  slot: 'breakfast', name: 'Porridge with almond butter',
  ingredients: [{ name: 'rolled oats', quantity: 60, unit: 'g' }, { name: 'almond butter', quantity: 20, unit: 'g' }],
  macros: { calories: 480, protein: 18, carbs: 60, fat: 18 },
  tags: [],
}
// ?leftovers=1 — COOK ONCE, EAT TWICE, THROUGH THE APP'S OWN ROTATION.
//
// The fixture chooses the INPUT — a pool with a dinner big enough to re-portion
// into lunch, and batch cooking on — and then hands the whole decision to
// buildRotation / assembleRotationDay, the same pair App.tsx uses. It does NOT
// hand-write `leftoverFrom` or `reusedTomorrow` onto a slot: those are the
// OUTPUT, and a fixture that assembles the output is testing itself. That is
// the mistake verify:prep-weight spent weeks making, and the rule it left
// behind — put the food in the pool, let the app decide what the slot carries.
const LEFTOVERS = new URLSearchParams(location.search).get('leftovers') === '1'
// ?week=1 — THE STRIP'S UPCOMING DAYS (27 Sep 2026). The same three-options-
// a-slot pool the leftovers run uses, with batch cooking OFF, so each day of
// the week is whatever the app's own rotation makes of it. Every option is a
// row in the fake pool table too, because a swap reads the pool from there.
const WEEK = new URLSearchParams(location.search).get('week') === '1'
// ?kept=1 — A KEPT DINNER WITH MUSHROOMS IN IT (27 Sep 2026): a fourth dinner,
// tagged as hearted, the way a heart survives a regenerate. ?avoid=<food> — a
// food she avoids, added since. Ashley's ruling: a kept meal that breaks a
// restriction added since is not served. The pools go through the app's OWN
// useServablePools, so the marking under test is the app's, not a copy.
const KEPT = new URLSearchParams(location.search).get('kept') === '1'
const AVOID = new URLSearchParams(location.search).get('avoid')
const AVOID_FACTS = (AVOID ? [{
  id: 'avoid-1', profile_id: PROFILE_ID, kind: 'food_preference', status: 'active', source: 'manual',
  raw_phrase: AVOID, display_text: `won't eat/do ${AVOID}`, polarity: 'dislike', hardness: 'hard',
  resolved_refs: [AVOID], retired_at: null, created_at: '2026-09-01T00:00:00.000Z',
}] : []) as never as UserFactRow[]

// ?topup=1 — MORE MEAL OPTIONS (28 Sep 2026, Ashley: "Button, keep today").
// A plan made at five options a meal, batch cooking on so leftovers are in
// play, TODAY TAKEN FROM THE APP'S OWN HOOK rather than from a hand-held
// state, and the button running the app's own topUpMealPlan against the fake
// database. The meal generator is the one thing faked: ?topupfail=1 makes it
// answer 502, the way a cut-off reply does.
const TOPUP = new URLSearchParams(location.search).get('topup') === '1'
const TOPUP_FAIL = new URLSearchParams(location.search).get('topupfail') === '1'
// ?library=off — the meal library (30 Sep 2026) is used first by any "more options" ask, so
// a scenario about the MEAL WRITER (a cut-off reply, what it was asked for) switches it off
// and keeps testing exactly what it tested before. Without it the library answers.
const LIBRARY_OFF = new URLSearchParams(location.search).get('library') === 'off'
;(window as unknown as { __generatorCalls: number }).__generatorCalls = 0
// ?topfit=1 (with topup=1) — SEVEN DISHES A MEAL, ONE OF THEM A DINNER THAT FITS
// (30 Sep 2026, Ashley on "all the days' meals look very similar"). The plan
// is the FULL size, so the old count-based offer has nothing to say; six of
// the seven dinners are far too big for any day, so only one can be served on
// target. Nothing here says which offer shows: the app's own topUpPlan
// counts, on the app's own targets.
const TOPFIT = new URLSearchParams(location.search).get('topfit') === '1'
// ?daymove=1 — SWAPPING A MEAL WITH ANOTHER DAY'S (29 Sep 2026, Ashley: they
// swap places). Five options a meal (the top-up run's pools, so the week has
// real variety to swap between), batch cooking ON so a lunch can be last
// night's dinner and the swap's knock-on shows, and TODAY'S picks held the way
// App.tsx holds them: a map of saved picks, pinned into the hook's own week.
// The hook, the builder, the sheet and the executor are the app's own; only
// the database underneath is fake, and a driver can make a write fail
// (window.__failWrite) to prove a half-saved swap is put back.
const DAYMOVE = new URLSearchParams(location.search).get('daymove') === '1'
// ?regen=1 (with daymove=1) — "REGENERATE ALL", PRESSED FOR REAL (9 Oct 2026,
// test log M22). The app's own hook (useMealPlanActions) is handed to the
// Nutrition tab instead of `noop`, and the model call behind the meal writer
// answers after ?regenwait=<ms> so the working state can be seen. Everything
// between the tap and the screen — the generator's verification, what storage
// keeps, the read back, the picks — is the app's own.
const REGEN = new URLSearchParams(location.search).get('regen') === '1'
const AT_WORK = new URLSearchParams(location.search).get('atwork') === '1'
// ?nolibrary=1: INPUT only. The app's own dishes are not used, so every new dish must come from the meal writer
// (which ?topupfail=1 makes fail): the one way a driver can reach "no new dish could be made".
const NO_LIBRARY = new URLSearchParams(location.search).get('nolibrary') === '1'
const REGEN_WAIT_MS = Number(new URLSearchParams(location.search).get('regenwait') ?? '0')
const NO_PINS = {}
if (TOPUP || REGEN) {
  const realFetch = window.fetch.bind(window)
  let made = 0
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input)
    if (!url.includes('/functions/v1/generate-meals')) return realFetch(input as RequestInfo, init)
    ;(window as unknown as { __generatorCalls: number }).__generatorCalls++
    if (REGEN_WAIT_MS > 0) await new Promise(resolve => setTimeout(resolve, REGEN_WAIT_MS))
    if (TOPUP_FAIL) return new Response(JSON.stringify({ error: 'simulated cut-off reply' }), { status: 502 })
    const body = JSON.parse(String(init?.body ?? '{}')) as { slots: { slot: string; count: number }[] }
    // Shaped like generate-meals' output; the app verifies and sizes them.
    // THE SAME MIX AS THE PLAN'S OWN DISHES (chicken, rice and oil in the
    // proportions leftoverPools uses), so a day holding one can land on
    // target. A first version used a different mix, no day with it fitted,
    // one new meal was served all week, and the edge of the held days was
    // never exercised: two mutations came back MISSED on a fixture, not a
    // check.
    const meals = body.slots.flatMap(({ slot, count }) => Array.from({ length: count }, () => {
      made++
      return {
        slot, name: `Fresh ${slot} plate ${made}`, cuisine: 'British / Classic', prep: 'Grill the chicken, warm the rice, serve.',
        // The rice at the pools' RICE_SCALE (10 Nov 2026, cooked basmati denser): 440 x 0.89 = 392 g. A writer still
        // on 440 g wrote dishes a day could no longer hold, and a top-up kept 2 of 6.
        ingredients: ['120g chicken breast', '392g cooked basmati rice', '20g olive oil'],
      }
    }))
    return new Response(JSON.stringify({ meals }), { status: 200, headers: { 'Content-Type': 'application/json' } })
  }) as typeof fetch
}

// ?stale=1 — H32 (run 7, 14 Oct 2026): A DINNER STORED BEFORE THE FOOD TABLE
// READ "RAW" AND "DRY". The fixture chooses only what is STORED: the dish's
// lines as the meal writer wrote them, and the numbers the pre-11-Oct table
// (git 45264e98) made of those lines, measured on 14 Oct by running that code:
// the raw breast costed as cooked breast, the dry couscous as cooked couscous.
// What the card shows is the app's, through the real read (readPools), below.
const STALE = new URLSearchParams(location.search).get('stale') === '1'
const staleDinner = {
  slot: 'dinner', name: 'Greek Chicken Souvlaki with Herbed Couscous',
  ingredients: [
    { name: 'raw chicken breast', quantity: 177, unit: 'g' }, { name: 'dry couscous', quantity: 53, unit: 'g' },
    { name: 'tzatziki', quantity: 60, unit: 'g' }, { name: 'cucumber', quantity: 80, unit: 'g' },
    { name: 'cherry tomatoes', quantity: 80, unit: 'g' }, { name: 'olive oil', quantity: 1, unit: 'tsp' },
    { name: 'red onion', quantity: 30, unit: 'g' },
  ],
  macros: { calories: 482, protein: 60.8, carbs: 23.1, fat: 15.3 },
  tags: [], prep: '',
}

// ?tiny=1 — A BREAKFAST TOO SMALL TO BECOME A DINNER (QA round 3, 9 Nov 2026): moving it to dinner needs it several
// times bigger than a resize may take it, so the move is refused with "Swap it for something else instead?". Input
// only: the dish is small, and the refusal is the app's.
const TINY = new URLSearchParams(location.search).get('tiny') === '1'
const chosen = (REFIT ? refitChosen : {
  breakfast: ATE ? nuttyBreakfast : TINY ? meal('breakfast', 'Apple and a few almonds', 150) : meal('breakfast', 'Greek yoghurt, berries and honey', 480, CLEAN_METHOD),
  lunch: meal('lunch', 'Chicken, rice and roasted peppers', 720, METHOD_WITH_AN_AMOUNT),
  dinner: STALE ? staleDinner : meal('dinner', 'Salmon, new potatoes and green beans', 780),
}) as never
const pools = (REFIT
  ? { breakfast: [refitChosen.breakfast], lunch: [refitChosen.lunch], dinner: [refitChosen.dinner], snack: [refitChosen.snack] }
  : { breakfast: [(chosen as never as Record<string, unknown>).breakfast, ...(TINY ? [meal('breakfast', 'Greek yoghurt, berries and honey', 480, CLEAN_METHOD)] : [])], lunch: [(chosen as never as Record<string, unknown>).lunch], dinner: [(chosen as never as Record<string, unknown>).dinner] }) as never

// The leftovers run needs a pool it can actually re-portion, so the dinner is
// sized for a dinner and the lunch slot is left to the rotation. Quantities
// only — every macro below is computed by the app from food-db.
// ?deep=1 (with week=1) — A DEEP POOL (9 Nov 2026, his "much deeper pool"): every library dish this profile's checks
// accept, up to forty a meal. INPUT ONLY: the dishes are the library's own, and each goes through the app's own fit and
// verifier at this profile's targets, the path a seed takes; what the meal carries is the app's answer.
const DEEP_POOL = new URLSearchParams(location.search).get('deep') === '1' && macros ? (() => {
  const budgets = computeSlotBudgets(macros, 3, true)
  const out: Record<string, PoolOption[]> = {}
  for (const slot of ['breakfast', 'lunch', 'dinner', 'snack'] as const) {
    out[slot] = []
    for (const d of MEAL_LIBRARY) {
      if (d.slot !== slot || out[slot].length >= 40) continue
      const o = verifyProposal(fitDishToBudget(d, budgets[slot]!).dish, slot, budgets[slot]!, [], [])
      if (o) out[slot].push(o)
    }
  }
  return out
})() : null
// COOKED BASMATI GOT DENSER ON 10 NOV 2026 (132 kcal and 28.9 g carbs per 100 g, from the dry figures at a home yield,
// was USDA's 121 and 25), so these days were no longer the plausible whole they were sized to be: the knock-on driver
// found no food that moved another dish. The rice is scaled by 0.89, which holds the days' energy and carbs within 3%
// of what they were. Input only: the app still costs every line itself.
const RICE_SCALE = 0.89
const leftoverPools = DEEP_POOL ?? (() => {
  const dish = (slot: string, name: string, chicken: number, rice: number, oil: number) => {
    const ingredients = [
      { name: 'chicken breast', quantity: chicken, unit: 'g' },
      { name: 'cooked basmati rice', quantity: Math.round(rice * RICE_SCALE), unit: 'g' },
      { name: 'olive oil', quantity: oil, unit: 'g' },
    ]
    const m = computeMealMacros(ingredients)
    return {
      slot, name, ingredients,
      macros: { calories: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) },
      tags: [], prep: '',
    }
  }
  return {
      // SIZED TO THIS PROFILE'S ACTUAL TARGETS — 3040 kcal, 160g protein, 411g
    // carbs, 84g fat. A first version was all chicken and rice and delivered
    // 339g of protein against that 160g target, so NO combination was ever
    // inside tolerance; with every day out of band the variety sort never
    // applied, the same dinner won every day, and the leftover yielded every
    // time. The screen showed nothing and the feature looked broken. A fixture
    // has to be a plausible DAY, not just plausible food.
    //
    // THREE OPTIONS EACH, not two: a day whose dinner would repeat its lunch
    // gives the leftover back rather than serve one dish twice, so a thin pool
    // starves the very feature this run exists to show.
    breakfast: [dish('breakfast', 'Oats and yoghurt', 118, 440, 20), dish('breakfast', 'Eggs on toast', 124, 430, 21), dish('breakfast', 'Rice pudding bowl', 112, 450, 19)],
    lunch: [dish('lunch', 'Chicken salad bowl', 158, 587, 26), dish('lunch', 'Rice and greens', 165, 575, 27), dish('lunch', 'Warm grain salad', 152, 600, 25),
      // ?bigswap=1: ONE lunch about a quarter bigger than the rest, so a swap
      // to it needs the day's other meals re-sized (verify:swap-knock-on, M34).
      // Every other option here is within a few kcal of its neighbours, and on
      // those no swap ever moves the day: measured, 18 of 18 held "nothing to
      // say". The input is chosen here; what the app serves is the app's.
      // RE-SIZED 11 Dec 2026 (the rulebook's Decision 4): a day within 10% of its calories is green and held as planned,
      // so the big lunch is about 410 kcal over the others (13% of the day), inside the 25% the other meals may move.
      ...(new URLSearchParams(location.search).get('bigswap') === '1' ? [dish('lunch', 'Big rice bowl', 205, 810, 34)] : [])],
    dinner: [dish('dinner', 'Roast chicken tray bake', 118, 440, 20), dish('dinner', 'Chicken and rice pot', 124, 430, 21), dish('dinner', 'Baked chicken and rice', 112, 450, 19),
      ...(KEPT ? [(() => {
        const ingredients = [
          { name: 'chicken breast', quantity: 115, unit: 'g' }, { name: 'cooked basmati rice', quantity: Math.round(420 * RICE_SCALE), unit: 'g' },
          { name: 'olive oil', quantity: 19, unit: 'g' }, { name: 'mushrooms', quantity: 100, unit: 'g' },
        ]
        const m = computeMealMacros(ingredients)
        return { slot: 'dinner', name: 'Chicken and mushroom risotto', ingredients, macros: { calories: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) }, tags: ['favourite'], prep: '' }
      })()] : []),
      // &unknownfood=1 — A KEPT DINNER WITH A LINE THE FOOD LIST CANNOT IDENTIFY (live test, 19 Oct 2026: "Contains low
      // fat greek yoghurt, which doesn't fit nut-free"). With &nutfree=1 the app must block it and say it can't confirm.
      ...(new URLSearchParams(location.search).get('unknownfood') === '1' ? [(() => {
        const ingredients = [
          { name: 'chicken breast', quantity: 120, unit: 'g' }, { name: 'cooked basmati rice', quantity: Math.round(400 * RICE_SCALE), unit: 'g' },
          { name: 'vanilla greek yoghurt', quantity: 100, unit: 'g' },
        ]
        const m = computeMealMacros(ingredients)
        return { slot: 'dinner', name: 'Chicken rice and yoghurt bowl', ingredients, macros: { calories: Math.round(m.kcal) + 90, protein: Math.round(m.protein) + 9, carbs: Math.round(m.carbs) + 5, fat: Math.round(m.fat) + 2 }, tags: ['favourite'], prep: '' }
      })()] : [])],
  }
})()
// Five a meal for ?topup=1: the three above and two more of each at other
// portions, their macros computed from the food, as every real option is.
const topUpPools = (() => {
  const variant = (o: { slot: string; name: string; ingredients: { name: string; quantity: number; unit: string }[] }, name: string, k: number) => {
    const ingredients = o.ingredients.map(i => ({ ...i, quantity: Math.round(i.quantity * k) }))
    const m = computeMealMacros(ingredients)
    return { slot: o.slot, name, ingredients, macros: { calories: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) }, tags: [], prep: '' }
  }
  const out: Record<string, unknown[]> = {}
  for (const [slot, options] of Object.entries(leftoverPools)) {
    if (TOPFIT) {
      // Seven a meal. Breakfast, lunch: the three plus four close variants,
      // all servable. Dinner: the first one, and six at 2.3x (a feast that
      // no other meal of the day can make room for). ONE that fits, not two:
      // with one the plan asks for four and the room in a pool of seven is
      // three, so the cap is what the receipt shows.
      out[slot] = slot === 'dinner'
        ? [options[0], ...[1, 2, 3, 4, 5, 6].map(n => variant(options[n % 3], `${options[n % 3].name}, feast ${n}`, 2.3))]
        : [...options, ...[0.9, 0.95, 1.05, 1.1].map((k, n) => variant(options[n % 3], `${options[n % 3].name}, x${k}`, k))]
    } else {
      out[slot] = [...options, variant(options[0], `${options[0].name}, lighter`, 0.95), variant(options[1], `${options[1].name}, larger`, 1.05)]
    }
  }
  // ?deep=1 with daymove=1&regen=1: the deep pool, where a swap is saved for real (week=1 swaps nothing).
  return DEEP_POOL ?? out
})()
// A PLAUSIBLE WHOLE (15 Nov 2026): the profile says snacks exactly when the meals this page starts from have one, so
// Nutrition's "a meal he chose has no dishes" row is never a fixture's contradiction (the resize mode has a snack; the
// plain page does not).
profile.include_snacks = (((EMPTY_MEALS ? pools : TOPUP || DAYMOVE ? topUpPools : LEFTOVERS || WEEK ? leftoverPools : pools) as Record<string, unknown[] | undefined>).snack?.length ?? 0) > 0
if (TOPUP || DAYMOVE) {
  for (const [slot, options] of Object.entries(topUpPools)) {
    (options as { name: string; ingredients: unknown; macros: { calories: number; protein: number; carbs: number; fat: number } }[]).forEach((o, i) => db.meal_plan_slots.push({
      profile_id: PROFILE_ID, slot, pool_index: i, name: o.name, ingredients: o.ingredients,
      macros: { kcal: o.macros.calories, protein: o.macros.protein, carbs: o.macros.carbs, fat: o.macros.fat },
      tags: [], prep: '',
    }))
  }
}
// ?estimate=1: A WORK LUNCH HE TOLD THE COACH ABOUT, as the coach's card stores it (custom-meal.ts with
// cooked_for_me): one lunch row carrying the two marks, and the pick that makes it Thursday's lunch. INPUT only.
// What Thursday then shows, what the rest of that day does and what the list buys are the app's.
if (DAYMOVE && new URLSearchParams(location.search).get('estimate') === '1') {
  db.meal_plan_slots.push({
    profile_id: PROFILE_ID, slot: 'lunch', pool_index: 90, name: 'Canteen chicken curry',
    ingredients: [{ name: 'chicken breast raw', quantity: 150, unit: 'g' }, { name: 'white rice dry', quantity: 70, unit: 'g' }, { name: 'broccoli', quantity: 100, unit: 'g' }, { name: 'olive oil', quantity: 10, unit: 'g' }],
    macros: { kcal: 610, protein: 45, carbs: 62, fat: 17 },
    tags: ['own recipe', 'cooked-elsewhere', 'pin-only', 'user-requested'], prep: '',
  })
  db.meal_plan_picks.push({ profile_id: PROFILE_ID, date: '2026-09-17', slot: 'lunch', meal_name: 'Canteen chicken curry' })
}
// What the app's hook would make of these pools for today, for the day's
// first render. The hook itself runs in the page below.
const servableAtStart = markRestrictionBreakers(leftoverPools as never, [], compileFoodDislikes(AVOID_FACTS))

const leftoverRotation = LEFTOVERS && macros
  ? buildRotation(leftoverPools as never, macros, [], { mealsPerDay: 3, includeSnacks: false, batchCooking: true })
  : null
// The FIRST date in the rotation whose lunch the app decided is a leftover —
// found by asking the rotation, not by picking a day and hoping.
const leftoverDate = leftoverRotation
  ? (Array.from({ length: 14 }, (_, k) => `2026-09-${String(k + 1).padStart(2, '0')}`)
      .find(d => leftoverRotation.leftoverFor(rotationIndexFor(d)).lunch !== undefined) ?? today)
  : today
const weekRotation = WEEK && macros
  ? buildRotation(servableAtStart, macros, [], { mealsPerDay: 3, includeSnacks: false, batchCooking: false })
  : null
const weekToday = weekRotation && macros
  ? assembleRotationDay(weekRotation, today, servableAtStart, macros, [], {})
  : null
// ?poolrows=1 with ?leftovers=1 — the leftovers pool as ROWS too, so a swap on that page goes through meal-store against
// this database and lands (9 Nov 2026, verify:swap-knock-on 3: without rows every swap there failed, and that is how a
// note naming changes for a swap that never saved was found). Input only, the same rows ?week=1 writes.
const POOL_ROWS = LEFTOVERS && new URLSearchParams(location.search).get('poolrows') === '1'
if (WEEK || POOL_ROWS) {
  for (const [slot, options] of Object.entries(leftoverPools)) {
    options.forEach((o, i) => db.meal_plan_slots.push({
      profile_id: PROFILE_ID, slot, pool_index: i, name: o.name, ingredients: o.ingredients,
      macros: { kcal: o.macros.calories, protein: o.macros.protein, carbs: o.macros.carbs, fat: o.macros.fat },
      tags: [], prep: '',
    }))
  }
}
const leftoverDay = leftoverRotation && macros
  ? assembleRotationDay(leftoverRotation, leftoverDate, leftoverPools as never, macros, [], {})
  : null

/**
 * SEED THE FAKE POOL TABLE TOO, not just the props.
 *
 * The three meals above were passed straight into NutritionDisplay and never
 * existed as rows, which was fine while the screen only ever READ them. It
 * stopped being fine when an ingredient became editable: the edit inserts a
 * new option beside the ones already in the slot and then picks it, and both
 * halves go through meal-store against this database. A screen whose meals
 * live only in a prop cannot be edited by the code that ships.
 */
if (!WEEK && !POOL_ROWS && !TOPUP && !DAYMOVE) for (const [slot, option] of Object.entries(chosen as Record<string, { name: string; ingredients: { name: string; quantity: number; unit: string }[]; macros: { calories: number; protein: number; carbs: number; fat: number }; prep?: string }>)) {
  db.meal_plan_slots.push({
    profile_id: PROFILE_ID, slot, pool_index: 0, name: option.name,
    ingredients: option.ingredients,
    macros: { kcal: option.macros.calories, protein: option.macros.protein, carbs: option.macros.carbs, fat: option.macros.fat },
    tags: [],
    prep: option.prep ?? '',
  })
}

function Harness() {
  const { route } = useAppRoute()
  // ?fatloss=: the profile as App holds it (a fat-loss change patches it), the app's own reading of the trend, and the
  // app's own controller (fat-loss-store.ts), exactly as App builds them. Nothing here works out an offer.
  const [fatProfile, setFatProfile] = useState<UserProfile>(profile)
  const fat = useFatLossTrend({
    profile: FATLOSS ? fatProfile : null, weightKg: fatProfile.weight_kg, ready: !!FATLOSS, logsVersion: 0,
    patch: patch => setFatProfile(p => ({ ...p, ...patch })), now: anchorNowMs,
  })
  useEffect(() => { (window as unknown as { __fatLossRead?: number }).__fatLossRead = ((window as unknown as { __fatLossRead?: number }).__fatLossRead ?? 0) + 1 }, [fat.trend])
  // The coach's card holds an option read earlier and taps the same controller: a driver can play that tap.
  ;(window as unknown as Record<string, unknown>).__fatLoss = { controller: fat.controller, trend: () => fat.trend, profile: () => fatProfile }
  // The two quiets, raised through the app's own writers (red-flag.ts, fat-loss-quiet.ts), as the chat raises them.
  ;(window as unknown as Record<string, unknown>).__quiets = { redFlag: () => import('@/lib/red-flag'), fatLoss: () => import('@/lib/fat-loss-quiet'), now: anchorNowMs }
  // Each date's own target, as App hands it to Nutrition (nutrition-targets.ts targetsByDate).
  const fatMacros = FATLOSS ? computeTargets(fatProfile, { latestWeightKg: fatProfile.weight_kg, today: fat.targetDay ?? undefined }) : null
  // WHAT THE SCREEN IS SHOWING RIGHT NOW, so an edit can move it. App.tsx
  // holds the same two pieces of state and updates them in the same order:
  // persist the pick, re-read the pool, then move what is on screen.
  const [liveChosen, setLiveChosen] = useState((weekToday ? weekToday.chosen : leftoverDay ? leftoverDay.chosen : chosen) as Record<string, PoolOption>)
  // ?emptymeals=1 (15 Nov 2026, the coeliac nurse): three meals chosen, lunch and dinner never saved a dish.
  const [livePools, setLivePools] = useState((EMPTY_MEALS ? Object.fromEntries(Object.entries(pools).filter(([s]) => s !== 'lunch' && s !== 'dinner')) : TOPUP || DAYMOVE ? topUpPools : LEFTOVERS || WEEK ? leftoverPools : pools) as never as Record<string, PoolOption[]>)
  // ?daymove=1: today's saved picks, as App holds them (manualMealPicks).
  const [dayMovePicks, setDayMovePicks] = useState<Record<string, string>>({})
  // ?stale=1: the pools as App restores them on load, through readPools, and
  // the same dishes on screen read back from that read. Flagged when done so a
  // driver reads the settled screen, never the moment before the read.
  // ?daymove=1: the pools as App holds them from its first load, through the same
  // read every later reload uses (readPools re-costs each stored meal from its
  // lines). Starting from the in-memory dishes instead made the week before a swap
  // and the week after it two different reads of the same meals, and under the 10%
  // bands (runs 7-10, M59) that alone moved days nobody named. Input, not output.
  // ?topup=1 too (20 Oct 2026): the same two-reads defect, one page over. "Today and the shopping-list days stay
  // exactly as they are" was compared between the in-memory dishes (cooked lines, rounded macros) before the tap
  // and the store's read (raw or dry lines, re-costed) after it, so today's breakfast moved 956 -> 927 kcal and the
  // day search re-picked dishes nobody touched. App holds readPools' pools from its first load, so it has one read.
  useEffect(() => {
    if (!DAYMOVE && !TOPUP) return
    void getPools(PROFILE_ID).then(fresh => {
      setLivePools(fresh as never)
      ;(window as unknown as { __poolsRead: boolean }).__poolsRead = true
    })
  }, [])
  useEffect(() => {
    if (!STALE) return
    void getPools(PROFILE_ID).then(fresh => {
      setLivePools(prev => ({ ...prev, ...(fresh as Record<string, PoolOption[]>) }))
      setLiveChosen(prev => {
        const next = { ...prev }
        for (const [slot, options] of Object.entries(fresh as Record<string, PoolOption[]>)) {
          const same = options.find(o => o.name === prev[slot]?.name)
          if (same) next[slot] = same
        }
        return next
      })
      ;(window as unknown as { __poolsRead: boolean }).__poolsRead = true
    })
  }, [])
  // THE APP'S OWN HOOK for the strip, not a copy of its wiring: the rotation
  // the app would build from these pools, and the fake database underneath.
  // ?atwork=1: breakfast and lunch are cooked for him, Monday to Friday (meals-elsewhere.ts). INPUT only: the answer
  // rides on the shape, as App puts it there, and the app's own week builder decides what each day then holds.
  const mealShape = useMemo(() => ({
    mealsPerDay: 3, includeSnacks: false, batchCooking: LEFTOVERS || TOPUP || DAYMOVE,
    ...(AT_WORK ? { elsewhere: { breakfast: [1, 2, 3, 4, 5], lunch: [1, 2, 3, 4, 5] } as never } : {}),
  }), [])
  const servablePools = useServablePools(livePools as never, profile.dietary_preferences, AVOID_FACTS)
  const stripRotation = useMemo(
    () => (driftedMacros ? buildRotation(servablePools, driftedMacros, [], mealShape) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [servablePools],
  )
  const mealDays = useMealDays({
    profileId: PROFILE_ID, today, rotation: stripRotation, pools: servablePools,
    targets: driftedMacros, softLikedFoods: [],
    todaysPins: (DAYMOVE ? pinsFromPicks(dayMovePicks as never, servablePools as never) : TOPUP ? NO_PINS : liveChosen) as never, mealShape,
    // What App.tsx gives the hook so a meal swapped with another day's can land on today's row.
    showTodaysPick: DAYMOVE ? (slot, name) => setDayMovePicks(prev => { const next = { ...prev }; if (name) next[slot] = name; else delete next[slot]; return next }) : undefined,
    // What App.tsx gives the hook for a swap of two DIFFERENT meals: re-read the options after a resized copy is added or taken away.
    reloadPools: DAYMOVE ? async () => { setLivePools(await getPools(PROFILE_ID) as never) } : undefined,
    dietaryPreferences: profile.dietary_preferences,
    dislikedFoods: () => [],
  })
  // NUTRITION WEEK (11 Nov 2026): what the week view and the planned card are read against — the week the strip
  // serves, the targets, the engine's own verdict, and the shopping list's day request. Observations, not output.
  ;(window as unknown as { __nw: unknown }).__nw = { week: mealDays.week, targets: driftedMacros, verdict: nwDayVerdictLabel, band: (t: MacroTargets, g: MacroTargets) => nwGradeDay(t, g).band, weekLine: (days: MacroTargets[], g: MacroTargets) => { const w = nwGradeWeek(days, g); return w ? { kcal: w.kcal, words: nwWeekWords(w) } : null }, takeGroceryDays: takeRequestedGroceryDays }
  // SWAP, REGENERATE ONE, REGENERATE ALL — THE APP'S OWN HOOK, handed what
  // this page's screen holds, exactly as App.tsx hands it what App's holds.
  const [regenBusy, setRegenBusy] = useState(false)
  const [regenError, setRegenError] = useState<string | null>(null)
  const mealActions = useMealPlanActions({
    profileId: PROFILE_ID,
    today: () => today,
    pools: livePools as never,
    picks: dayMovePicks as never,
    showingName: slot => (mealDays.today?.day.chosen as Record<string, PoolOption> | undefined)?.[slot]?.name,
    generation: driftedMacros ? { profileId: PROFILE_ID, targets: driftedMacros, dietaryPreferences: profile.dietary_preferences, mealsPerDay: mealShape.mealsPerDay, includeSnacks: mealShape.includeSnacks, ...(NO_LIBRARY ? { library: false as const } : {}) } : null,
    slotLabel: MEAL_SLOT_LABEL,
    setPools: setLivePools as never,
    setPicks: setDayMovePicks as never,
    setGenerating: setRegenBusy,
    setError: setRegenError,
    setUnrecognised: () => {},
  })
  // ?topup=1: the button, through the app's own function. What App.tsx adds
  // around it (the first-build gate) is held by test:meal-top-up.
  const topUpSlots = driftedMacros ? Object.keys(computeSlotBudgets(driftedMacros, mealShape.mealsPerDay, mealShape.includeSnacks)) as never[] : []
  const topUpPlanNow = TOPUP && driftedMacros ? topUpPlan(servablePools as never, topUpSlots, driftedMacros) : null
  const topUpNeedsNow = topUpPlanNow?.needs ?? {}
  const [topUpBusy, setTopUpBusy] = useState(false)
  const [topUpNote, setTopUpNote] = useState<{ text: string; failed: boolean } | null>(null)
  const [, setTopUpDismissTick] = useState(0)
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__topUpPlan = () => JSON.parse(JSON.stringify(topUpPlanNow))
  }, [topUpPlanNow])
  const topUpOfferNow = TOPUP && topUpPlanNow
    ? topUpOffer(topUpPlanNow, { count: isTopUpDismissed(PROFILE_ID, 'count'), fit: isTopUpDismissed(PROFILE_ID, 'fit', driftedMacros ?? undefined) })
    : null
  const topUpShown = topUpOfferNow?.text ?? null
  // M62, as App.tsx does it: while the offer shows, the start day is read the strict way the run reads it.
  const [topUpStart, setTopUpStart] = useState<{ label: string; beyondStrip: boolean } | null>(null)
  const topUpOfferShown = !!topUpShown && !topUpNote
  useEffect(() => {
    if (!topUpOfferShown) { setTopUpStart(null); return }
    let cancelled = false
    const read = () => {
      void previewTopUpStart({ profileId: PROFILE_ID, today })
        .then(p => { if (!cancelled) setTopUpStart(p ? { label: p.label, beyondStrip: p.beyondStrip } : null) })
    }
    read()
    const unsubscribe = subscribeGroceryStore(read)
    return () => { cancelled = true; unsubscribe() }
  }, [topUpOfferShown])
  const handleTopUp = async (startTomorrow = false) => {
    if (!driftedMacros || topUpBusy) return
    setTopUpBusy(true)
    setTopUpNote(null)
    const targets = driftedMacros
    const r = await topUpMealPlan({
      profileId: PROFILE_ID, today, needs: topUpNeedsNow,
      startTomorrow,
      refreshList: async () => refreshGroceryDays({
        profileId: PROFILE_ID, mealPools: await getPools(PROFILE_ID), targets, softLikedFoods: [],
        todaysPicks: mealDays.today?.day.chosen ?? {}, pinsByDate: mealDays.pinsByDate, mealShape, today,
      }),
      generation: { targets: driftedMacros, dietaryPreferences: profile.dietary_preferences, mealsPerDay: mealShape.mealsPerDay, includeSnacks: mealShape.includeSnacks, ...(LIBRARY_OFF ? { library: false as const } : {}) },
    })
    if (r.added > 0) setLivePools(await getPools(PROFILE_ID) as never)
    setTopUpNote(r.note)
    setTopUpBusy(false)
  }
  // What the shopping list holds, for verify:meal-days to read back after
  // "Add Monday" — the store's own read, not the fake table's rows.
  ;(window as unknown as { __groceryRows: unknown }).__groceryRows = () => getAllGroceryItems(PROFILE_ID)
  // The saved picks, straight from the table a swap writes to — so the driver
  // can tell "saved" from "shown", which a screen alone cannot.
  ;(window as unknown as { __mealPicks: unknown }).__mealPicks = () => db.meal_plan_picks
  ;(window as unknown as { __groceryTable: unknown }).__groceryTable = () => db.grocery_items
  // The options each slot holds, by name, so a driver can see a resized copy added and taken away again.
  ;(window as unknown as { __libraryNames: string[] }).__libraryNames = MEAL_LIBRARY.map(d => d.name)
  ;(window as unknown as { __mealOptions: unknown }).__mealOptions = () => db.meal_plan_slots.map(r => ({ slot: r.slot, name: r.name }))
  // The week as the app's hook serves it, by date and meal — for
  // verify:meal-knock-on to compare with what a card SAID would change.
  ;(window as unknown as { __weekMeals: unknown }).__weekMeals = () => {
    const out: Record<string, Record<string, string>> = {}
    const t = mealDays.today
    if (t) out[t.date] = Object.fromEntries(Object.entries(t.day.chosen).map(([sl, o]) => [sl, (o as PoolOption).name]))
    for (const d of mealDays.upcoming) out[d.date] = d.meals as Record<string, string>
    return out
  }
  // The meals the page opened on: what a slot shows again once its pick is cleared.
  const [openingChosen] = useState(liveChosen)
  const handleMealPickApplied = async (slot: string, chosenName: string) => {
    // AN EMPTY NAME MEANS "NO PICK", as App's own handler reads it (undoing an addition or an edit puts the slot back
    // to the plan's choice). INPUT parity with App, so a driver can reach an Undo: the page shows the meal it opened on.
    if (!chosenName) {
      try { await clearMealPick(PROFILE_ID, today, slot as never) } catch { return false }
      if (DAYMOVE) setDayMovePicks(prev => { const next = { ...prev }; delete next[slot]; return next })
      const fresh = await getPools(PROFILE_ID)
      setLivePools(prev => ({ ...prev, [slot]: (fresh[slot as never] as PoolOption[] | undefined) ?? prev[slot] }))
      setLiveChosen(prev => ({ ...prev, [slot]: openingChosen[slot] }))
      return true
    }
    try { await setMealPick(PROFILE_ID, today, slot as never, chosenName) } catch { return false }
    if (DAYMOVE) setDayMovePicks(prev => ({ ...prev, [slot]: chosenName }))
    const fresh = await getPools(PROFILE_ID)
    const option = (fresh[slot as never] as PoolOption[] | undefined)?.find(o => o.name === chosenName)
    if (!option) return false
    setLivePools(prev => ({ ...prev, [slot]: (fresh[slot as never] as PoolOption[] | undefined) ?? prev[slot] }))
    setLiveChosen(prev => ({ ...prev, [slot]: option }))
    return true
  }
  // THE DRIFT OFFER, computed by the APP'S OWN ENGINE and not by this file.
  // The harness supplies the inputs App supplies (pools, targets, pins) and
  // renders the real NutritionDisplay with the real verdict; the confirm runs
  // the real persistResizedPools against the fake database and re-reads, in
  // App's own order. WHAT THIS CANNOT PROVE, written next to it so no reader
  // mistakes it: whether App.tsx's own gating decides to show the offer. No
  // harness page boots App.tsx. test:meal-refit §9 holds that half.
  const refit = driftedMacros
    ? checkMealRefit(livePools as never, driftedMacros, {
      mealsPerDay: profile.meals_per_day, includeSnacks: profile.include_snacks,
    })
    : null
  const [refitError, setRefitError] = useState<string | null>(null)
  const [refitDeclined, setRefitDeclined] = useState(false)
  const handleRefitConfirm = async () => {
    if (!refit) return null
    const result = await persistResizedPools(PROFILE_ID, refit.pools as never)
    const fresh = await getPools(PROFILE_ID)
    setLivePools(prev => ({ ...prev, ...(fresh as Record<string, PoolOption[]>) }))
    setLiveChosen(prev => {
      const next = { ...prev }
      for (const [slot, options] of Object.entries(fresh as Record<string, PoolOption[]>)) {
        const same = options.find(o => o.name === prev[slot]?.name)
        if (same) next[slot] = same
      }
      return next
    })
    if (result.updated === 0) setRefitError("I couldn't resize your meals. They're exactly as they were — try again in a moment.")
    return result
  }

  const liveTotals = (['breakfast', 'lunch', 'dinner', 'snack'] as const).reduce(
    (acc, sl) => {
      const m = (TOPUP || DAYMOVE ? (mealDays.today?.day.chosen ?? {}) as Record<string, PoolOption> : liveChosen)[sl]?.macros
      return m ? { calories: acc.calories + m.calories, protein: acc.protein + m.protein, carbs: acc.carbs + m.carbs, fat: acc.fat + m.fat } : acc
    },
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  )
  // VERBATIM FROM App.tsx:103-104, minus the branches this harness has no
  // screens for. The program route is not a tab of its own — it renders
  // INSIDE the exercise tab — and mapping it to the dashboard here sent
  // "See the whole program" to Home, which is a fact about this harness and
  // not about the app.
  const activeTab: Tab =
    route.kind === 'tab' ? route.tab : route.kind === 'program' || route.kind === 'train' ? 'exercise' : 'dashboard'
  const [ready, setReady] = useState(false)
  useEffect(() => { setReady(true) }, [])
  const [planArrived, setPlanArrived] = useState(PLAN_DELAY_MS <= 0)
  useEffect(() => {
    // The driver reads this rather than trusting a wall-clock sample: whether
    // the plan had arrived when a sentence rendered is the actual question,
    // and bundle parse time moves first paint around by hundreds of ms.
    ;(window as unknown as Record<string, unknown>).__planArrived = planArrived
    if (planArrived) return
    const t = setTimeout(() => setPlanArrived(true), PLAN_DELAY_MS)
    return () => clearTimeout(t)
  }, [planArrived])
  // THE PLAN IS STATE HERE, AS IT IS IN App.tsx. It used to be the module
  // const, passed straight into ExerciseTab with no onMesocycleUpdated — so
  // every screen that EDITS the plan (take an exercise out, move one) wrote
  // to the database, called back, and had nowhere for the callback to land.
  // The app was wired correctly and the harness could not show it. App.tsx
  // owns this state and hands setMesocycle down (App.tsx:2547); so does this.
  const [editedMeso, setEditedMeso] = useState(mesocycle)
  // THE APP'S OWN SENDER for plan changes kept with no signal (App mounts the same hook), so verify:gym-offline
  // watches the app send a swap, not a harness doing it for it.
  useKeptPlanSender(profile.id)
  const readKitFacts = () => ((db.user_facts ?? []) as unknown as UserFactRow[]).filter(f => f.status === 'active')
  const [kitFacts, setKitFacts] = useState<UserFactRow[]>(readKitFacts)
  const kitProfile = KIT ? profileWithKit(profile, compileKitStatements(kitFacts)) : profile
  const kitController = KIT ? makeKitController({
    profile: kitProfile, mesocycle: editedMeso, planCreatedAt: profile.created_at as string, exclusions: [],
    onFile: kitFactsIn(kitFacts).map(k => ({ id: k.fact.id, statement: k.statement })),
    onSaved: result => { setEditedMeso(result.mesocycle); setKitFacts(readKitFacts()) },
  }) : null
  useEffect(() => {
    if (!KIT) return
    const w = window as unknown as Record<string, unknown>
    // What the save WROTE, and which exercises from today on need kit he said he lacks: read off the app's
    // catalogue and calendar.
    w.__kitRows = () => ((db.user_facts ?? []) as Record<string, unknown>[]).filter(f => f.kind === 'hard_constraint' && f.constraint_kind === 'equipment').map(f => ({ status: f.status, polarity: f.polarity, refs: f.resolved_refs, source: f.source }))
    const ahead = new Set(planDaysInWindow(editedMeso, { planCreatedAt: profile.created_at as string, today: isoOf(anchorDate()), moves: [] }).map(r => `${r.weekNumber}|${r.dayName}`))
    w.__needsFromToday = (eqs: string[]) => [...new Set(editedMeso.flatMap(wk => wk.days.filter(d => ahead.has(`${wk.week_number}|${d.day}`)).flatMap(d => d.exercises
      .filter(e => { const x = EXERCISE_DATABASE.find(c => c.name === e.name); return !!x && (x.equipment_alternatives ? x.equipment.every(q => eqs.includes(q)) : x.equipment.some(q => eqs.includes(q))) })
      .map(e => e.name))))]
  })
  // When the plan is started again (the restart offer), the plan's birth moves to today, as
  // App's handler moves it. The plan itself comes from buildRestartedPlan, the function App
  // calls; only the saving is App's own (this page has no plan table to write to).
  const [planBornAt, setPlanBornAt] = useState(profile.created_at as string)
  const [pausedSince, setPausedSince] = useState<string | null>(PAUSED_FROM)
  // HER DUE DATE PAUSES THE PLAN, mirrored as App.tsx mirrors it (the same function, read off the profile).
  const dueDatePause = dueDatePauseSince(profile, TODAY_ISO)
  setPlanPausedSince(PROFILE_ID, pausedSince ?? dueDatePause, !!dueDatePause && !pausedSince)
  const planPause = async (pause: boolean): Promise<string | null> => { setPausedSince(pause ? TODAY_ISO : null); ;(window as unknown as { __planPaused: boolean }).__planPaused = pause; return null }
  // App registers its one pause function for every screen (plan-pause.ts); this page registers the same stand-in.
  setPlanPauseHandler(PROFILE_ID, planPause)
  const restartPlan = async (): Promise<string | null> => {
    const weeks = buildRestartedPlan(profile, [])
    if (weeks.length === 0) return "I couldn't start your plan again."
    setEditedMeso(weeks)
    setPlanBornAt(new Date(`${TODAY_ISO}T12:00:00`).toISOString())
    return null
  }

  // TEMPORARY CHANGES TO THE PLAN, HELD AS App.tsx HOLDS THEM (9 Oct 2026, for
  // verify:adaptation-line). The store, the edit context and the ending are
  // the app's own; this is only App's few lines of state around them, because
  // the harness mounts the tab without App.
  const [activeAdaptations, setActiveAdaptations] = useState<PlanAdaptationRow[]>([])
  const [endingAdaptationId, setEndingAdaptationId] = useState<string | null>(null)
  // AND WHETHER THAT READ LANDED, as App holds it (item 2): only the calibration ramp asks.
  const [adaptationsKnown, setAdaptationsKnown] = useState(false)
  const refreshAdaptations = () => {
    if (ADAPT_READ_FAILS) return
    void getActiveAdaptationsChecked(PROFILE_ID).then(r => { if (r.failed) { setAdaptationsKnown(false); return } setActiveAdaptations(r.rows); setAdaptationsKnown(true) })
  }
  // READ ON MOUNT, as App.tsx:838 does (B5h): until now the harness only read them after an edit, so a running ease-off
  // (?kneeease=1) never reached the profile the tab is given.
  useEffect(() => { refreshAdaptations() }, [])
  const handleEndAdaptation = async (adaptationId: string): Promise<string | null> => {
    setEndingAdaptationId(adaptationId)
    try {
      const context = await loadPlanEditContext(profile, editedMeso, profile.created_at)
      const result = await endAdaptationEarly(PROFILE_ID, adaptationId, { mesocycle: editedMeso, isProtected: context.isProtected, profile, exclusions: [] })
      if (!result.mesocycle) return "That didn't end just now — try again in a moment."
      setEditedMeso(result.mesocycle)
      setActiveAdaptations(prev => prev.filter(a => a.id !== adaptationId))
      return null
    } finally { setEndingAdaptationId(null) }
  }

  // THE LIVE SESSION'S TIERS, published for verify:exercise-add, 14 Sep 2026.
  //
  // WHY. Its check 4c said "it was not simply appended to the end", which is a
  // proxy: the real rule, named in that driver's own header, is that the add
  // lands IN TIER ORDER. An exercise whose tier genuinely belongs last — a core
  // or isolation lift — lands last correctly, and the proxy called that a
  // defect. Tier is not on the screen at the rank level (the row says
  // "Accessory", not tier_3_isolation), and the added lift is not in this
  // file's module-scope plan, so it has to come off the LIVE mesocycle.
  useEffect(() => {
    // THE WEEK THE SCREEN IS SHOWING, not week 1. The fixture's plan is nine
    // days old, so the live week is 2 — publishing week 1 gave a list the added
    // exercise was correctly absent from.
    const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, new Date(TODAY_ISO + 'T12:00:00'), editedMeso.length)
    const day = editedMeso.find(w => w.week_number === liveWeekNo)?.days.find(d => d.day === DAYS[new Date(TODAY_ISO + 'T12:00:00').getDay()])
    ;(window as unknown as { __liveToday: unknown }).__liveToday =
      (day?.exercises ?? []).map(e => ({ name: e.name, tier: e.tier ?? null, superset: e.superset_label ?? null }))
  }, [editedMeso])
  const livePlan = planArrived ? exercisePlan : []
  const liveMeso = planArrived ? editedMeso : []

  // A SAVED WEIGH-IN, AS App.tsx HANDLES IT (handleWeightLogged): the app's
  // one retarget function, its targets onto the screen, its notice when the
  // target really moved. App shows the notice in its banner; here it lands on
  // the window for verify:weigh-in to read.
  const [homeMacros, setHomeMacros] = useState(macros)
  const handleWeightLogged = async () => {
    const retarget = await retargetAfterWeighIn(PROFILE_ID, profile, exercisePlan)
    setHomeMacros(retarget.targets)
    const result = await retarget.recorded
    const moved = result.previous && retarget.targets ? targetsMoved(result.previous, retarget.targets, 'weigh_in') : null
    ;(window as unknown as { __weighInRetarget: unknown }).__weighInRetarget = {
      calories: retarget.targets?.calories ?? null, anchorKg: retarget.anchorKg,
      notice: result.changedFromPrior && moved ? moved : null,
    }
  }

  const noop = () => {}
  noteRunner(profile) // as App does
  noteGpHold(profile) // as App does as it draws: nothing noted is not known, and not known is held
  return (
    <AppearanceProvider>
    <ActiveSessionProvider
      profileId={UNSAVED ? undefined : PROFILE_ID}
      planCreatedAt={planBornAt}
      totalWeeks={mesocycle.length}
      refreshToken={0}
    >
    <TimersProvider profileId={PROFILE_ID}>
    <BottomDockHeightProvider>
    <div className="min-h-[100dvh] bg-background text-foreground">
      {/* App.tsx's own settings wrapper, reproduced — see the header note. */}
      <div data-tour="settings" className="absolute right-3 z-40" style={{ top: 'calc(0.625rem + env(safe-area-inset-top))' }}>
        <ProfileMenu onOpenProfile={noop} onNewPlan={noop} />
      </div>

      {/* App.tsx's own wrapper for the sync badge, reproduced (App.tsx:3063).
          Mounted 9 Oct 2026: it draws nothing unless something is waiting,
          sending or has failed, and until it was here no driver could see the
          "didn't save" card at all. */}
      <div className="fixed left-3 right-14 z-40 flex justify-start" style={{ top: 'calc(0.625rem + env(safe-area-inset-top))' }}>
        <OfflineStatusIndicator />
      </div>

      <main className="mx-auto max-w-md px-4 pb-40 pt-14">
        {activeTab === 'dashboard' && (
          <ShowNumbersContext.Provider value={!NUMBERS_OFF}>
          <Dashboard profile={profile} macros={REFIT ? driftedMacros : homeMacros} exercisePlan={livePlan}
            mesocycle={liveMeso} planCreatedAt={profile.created_at}
            onWeightLogged={handleWeightLogged}
            // As App passes them: today's chosen meals and their pools, so the Next meal row is the app's.
            todaysMeals={(TOPUP || DAYMOVE ? mealDays.today?.day.chosen ?? {} : liveChosen) as never}
            mealPools={servablePools as never}
/>
          </ShowNumbersContext.Provider>
        )}
        {activeTab === 'nutrition' && (
          <ShowNumbersContext.Provider value={!NUMBERS_OFF}>
          <NutritionDisplay profile={FATLOSS ? fatProfile : profile} macros={FATLOSS && fatMacros ? fatMacros : driftedMacros} exercisePlan={exercisePlan}
            latestWeightKg={WEIGHIN != null ? Number(WEIGHIN) : 80} targetWeightKg={profile.weight_kg} profileId={PROFILE_ID} date={today} planCreatedAt={profile.created_at}
            pools={servablePools as never} chosen={(TOPUP || DAYMOVE ? mealDays.today?.day.chosen ?? {} : liveChosen) as never} mealTotals={liveTotals}
            avoidFoods={compileFoodDislikes(AVOID_FACTS)}
            isGeneratingMeals={regenBusy} mealRegenerateError={regenError} mealsRegeneratingAll={mealActions.regeneratingAll}
            onDismissRegenerateError={() => setRegenError(null)}
            onMealPickApplied={handleMealPickApplied as never}
            fatLossTrend={fat.offer} fatLoss={fat.controller}
            onFatLossDecline={fat.decline}
            mealRefit={refit?.needed && !refitDeclined ? refit : null}
            mealRefitError={refitError}
            onMealRefitConfirm={() => { void handleRefitConfirm() }}
            onMealRefitDecline={() => setRefitDeclined(true)}
            // The app's own handlers in the one mode that holds picks the way App
            // does (?daymove=1&regen=1); `noop` elsewhere, as every driver written
            // before 9 Oct 2026 was built on.
            onSwapMealSlot={REGEN ? mealActions.swap : noop} onUndoMealSwap={REGEN ? mealActions.undoSwap : undefined}
            // ?ate=1: a "More options" route, so every meal's sheet CAN offer a swap and the eaten one's having none is
            // the app's rule, not a pool with nothing else in it (whole-app QA walk, 7 Nov 2026). Finds nothing.
            onFindMoreOptions={ATE ? async () => ({ added: [] }) : undefined} onRegenerateMealSlot={REGEN ? mealActions.regenerateSlot : noop} onMakeOneNewMeal={REGEN ? mealActions.makeOneNew : undefined} onRegenerateAllMeals={REGEN ? mealActions.regenerateAll : noop}
            mealTopUp={topUpShown} mealTopUpBusy={topUpBusy} mealTopUpNote={topUpNote}
            onMealTopUp={(startTomorrow?: boolean) => { void handleTopUp(startTomorrow) }}
            mealTopUpStart={topUpStart}
            onMealTopUpDecline={() => { if (topUpOfferNow) dismissTopUp(PROFILE_ID, topUpOfferNow.kind, driftedMacros ?? undefined); setTopUpDismissTick(t => t + 1) }}
            onDismissMealTopUpNote={() => setTopUpNote(null)}
            // What App passes: it opens Profile at "My meals". Here it only says it was asked to.
            onOpenMyMeals={() => { const w = window as unknown as { __openedMyMeals?: number }; w.__openedMyMeals = (w.__openedMyMeals ?? 0) + 1 }}
            mealStrip={mealDays.strip} mealWeek={mealDays.week} upcomingDay={mealDays.openDay} dayMove={mealDays.dayMove} eatingOut={mealDays.eatingOut}
            // The app's own held state and its Undo (runs 3-4, M34), as App passes them.
            heldAround={TOPUP || DAYMOVE ? mealDays.today?.day.heldAround : undefined} onKeepHeldSizes={mealDays.keepHeldSizes}
            freestyle={mealDays.freestyle} />
          </ShowNumbersContext.Provider>
        )}
        {activeTab === 'exercise' && (
          <ExerciseTab plan={planBornAt === profile.created_at ? exercisePlan : editedMeso[0]?.days ?? exercisePlan} mesocycle={editedMeso} exclusions={LAST_PULL ? ['Table Row'] : []}
            // WHAT App.tsx PASSES (its poolProfile, App.tsx:847): the profile with any running ease-off laid over it, so a
            // driver standing on a day with ?kneeease=1 sees what the app's card sees (B5h, 12 Dec 2026).
            profile={constraintProfile(kitProfile, effectiveConstraints(kitProfile, activeAdaptations, getAppNow(PROFILE_ID)))} profileId={UNSAVED ? undefined as unknown as string : PROFILE_ID} planCreatedAt={planBornAt}
            storedProfile={KIT ? kitProfile : undefined} kitController={kitController}
            onRestartPlan={restartPlan} onPlanPause={planPause}
            // What App passes saves the numbers and rebuilds the plan (test:first-session-lifts holds that half). Here
            // it records what the card asked to save, so the driver reads the patch the app would write.
            onFirstSessionLifts={async patch => { (window as unknown as { __firstLifts?: unknown[] }).__firstLifts = [...((window as unknown as { __firstLifts?: unknown[] }).__firstLifts ?? []), patch]; return null }}
            activeAdaptations={activeAdaptations}
            adaptationsKnown={adaptationsKnown}
            endingAdaptationId={endingAdaptationId}
            onAdaptationsChanged={refreshAdaptations}
            onEndAdaptation={handleEndAdaptation}
            onMesocycleUpdated={setEditedMeso}
            // THE APP'S OWN SWAP (screen-swap.ts), not a copy of it: App.tsx
            // calls this same function, so a driver that taps a swap here is
            // tapping the code that ships. Its sentence lands in the window
            // for a driver to read, as App's lands in its banner.
            onSwapExercise={async (weekNumber, dayName, exIndex, newExercise, scope) => {
              const said = await swapOnScreen({ profile, mesocycle: editedMeso, weekNumber, dayName, exIndex, newExercise, scope, planCreatedAt: profile.created_at, show: setEditedMeso })
              ;(window as unknown as { __swapSaid: string | null }).__swapSaid = said
            }}
            // THE APP'S OWN BAN (screen-ban.ts), reached through the Exercise
            // tab's own confirm sheet — App.tsx calls this same function.
            onBanExercise={name => banOnScreen({
              profile, mesocycle: editedMeso, exerciseName: name, exclusions: [],
              planCreatedAt: planBornAt, show: setEditedMeso, reloadMemory: async () => {},
            })}
            onDevOverrideWeekChange={noop} onDevOverrideDayChange={noop}
            onDevBypassLocksChange={noop} onLogsSeeded={noop} />
        )}
        {activeTab === 'tools' && (
          <ToolsTab profileId={PROFILE_ID} exercisePlan={livePlan} mesocycle={liveMeso}
            liveWeek={getActiveMesocycleWeek(planBornAt, new Date(TODAY_ISO + 'T12:00:00'), liveMeso.length || 4)}
            planCreatedAt={planBornAt} />
        )}
        {activeTab === 'chat' && (
          <div className="pt-10 text-center text-sm text-muted-foreground">
            Chat — the tour's last stop points at the tab, not at content inside it.
          </div>
        )}
      </main>

      {/* ?dock=1 — the app's own dock (rest timer, "Session running"), mounted
          where App.tsx mounts it. Off by default so every existing run of this
          harness is unchanged: it is a fixed bar above the tab bar, and a
          driver written before it existed never expected one there. */}
      {new URLSearchParams(location.search).get('dock') === '1' && <BottomDock />}
      {/* As App.tsx does (the grocery screen is not mounted on this page). */}
      <BottomTabBar activeTab={activeTab} onTabChange={t => { window.location.hash = tabHash(t as Tab) }} flatChatDisc={activeTab === 'chat'} />
      {/* ?tour=off walks the screens on their own — the scrim covers most of
          the page, so a layout pass has to be able to take it away. */}
      {ready && new URLSearchParams(location.search).get('tour') !== 'off' && (
        <AppTour profileId={PROFILE_ID} armed />
      )}
    </div>
    </BottomDockHeightProvider>
    </TimersProvider>
    </ActiveSessionProvider>
    </AppearanceProvider>
  )
}

// THE DRIVER READS THE TOUR'S OWN STEP LIST FROM HERE rather than carrying a
// copy. Its first copy had the chat tab's nav key as 'navChat'; the real one
// is 'chatfab', and the driver reported a missing target that was never
// missing. A harness that restates what it is testing will eventually
// disagree with it, and the disagreement looks like a bug in the app.
;(window as unknown as { __TOUR_STEPS__: unknown }).__TOUR_STEPS__ = tourStepsFor(isPhoneApp())
// A REST DAY FOR THE TOUR'S PRACTICE DAY (22 Nov 2026, verify:tour-real): the nearest date whose weekday holds no session
// in the plan week of that date. The driver opens it with ?today=, the input; the app decides what Exercise shows.
;(window as unknown as { __tourRestDay: unknown }).__tourRestDay = (() => {
  const weekOf = (date: string) => mesocycle.find(w => w.week_number === getActiveMesocycleWeek(profile.created_at as string, new Date(`${date}T12:00:00`), mesocycle.length))?.days ?? exercisePlan
  return DAYS.map(name => ({ name, date: nearestAnchorDate(name) }))
    .find(({ name, date }) => !(weekOf(date).find(x => x.day === name)?.exercises.length))?.date ?? null
})()

if (!window.location.hash) window.location.hash = tabHash('dashboard')
// ?open=plate|history (16 Nov 2026, "open the plate calculator" from the chat): the chat's own request, made before the
// app draws, the way the chat makes it when it moves him to Tools. Input only: the screen decides what it opens.
{
  const OPEN = new URLSearchParams(location.search).get('open')
  if (OPEN === 'plate' || OPEN === 'history') requestOpen(OPEN, OPEN === 'plate' ? 100 : null)
}
createRoot(document.getElementById('root')!).render(<StrictMode><AppErrorBoundary><Harness /></AppErrorBoundary></StrictMode>)
