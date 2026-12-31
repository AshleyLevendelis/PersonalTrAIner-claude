// ---------------------------------------------------------------------------
// THE REAL ChatAssistant, IN THE REAL CONTAINER App.tsx PUTS IT IN.
//
// WHY THIS EXISTS. The onboarding composer was measured dropping the phone
// keyboard on every send and scrolling an element that could not scroll. The
// same two defects were fixed in ChatAssistant BY PARITY — identical
// constructs, read directly — and could not be measured, because real.tsx's
// chat tab is a stub div reading "Chat — the tour's last stop points at the
// tab, not at content inside it." A fix nobody drove is a fix nobody has seen.
//
// THE WRAPPER IS COPIED VERBATIM AND THAT IS THE POINT. ChatAssistant's Card
// is `h-[600px] max-h-[80dvh]` while its composer is `position: fixed` to the
// VIEWPORT. Whether those two collide depends entirely on where the Card sits
// on screen, which is decided by App.tsx's `<main>` padding — so measuring
// this inside real.tsx's `max-w-md px-4 pb-40 pt-14` main (which differs from
// App.tsx's `max-w-6xl px-4 pt-12 pb-28`) would answer a question about the
// harness. That is the mistake this repo has already made twice today: a
// harness with no viewport meta reporting a composer at top: 2029px, and
// real.tsx measuring a goals panel it never passed a handler to.
//
// If App.tsx's wrapper changes, this diverges silently. `test:chat-shell`
// is what holds the two together.
// ---------------------------------------------------------------------------
import { makeMealsElsewhereController } from '@/lib/coach-routes/meals-elsewhere'
import { saveMealsElsewhere } from '@/lib/profile-store'
import { isMovementPrepRow } from '../src/lib/session-duration'
import { StrictMode, useEffect, useMemo, useState, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'

import { setSupabaseClient } from '@/lib/supabase'
import { makeFakeSupabase, type Db } from './fake-supabase'
import { generateMesocycle, setRandomSource, resetRandomSource } from '@/lib/exercise-plan'
import { EXERCISE_DATABASE, getExerciseId } from '@/lib/exercise-db'
import { seededRngFromKey } from '@/lib/seeded-random'
import { computeTargets } from '@/lib/nutrition-targets'
import { removeExerciseFromSession } from '@/lib/session-edit'
import { assessEdit } from '@/lib/edit-tradeoff'
import { getPools } from '@/lib/meal-store'
import { refreshGroceryDays } from '@/lib/grocery-store'
import { computeMealMacros } from '@/lib/food-db'
import { computeSlotBudgets, type PoolOption } from '@/lib/meal-generation'
import { topUpPlan, topUpMealPlan, previewTopUpStart } from '@/lib/meal-top-up'
import { MEAL_LIBRARY } from '@/lib/meal-library-data'
import { buildRotation, pinsFromPicks } from '@/lib/meal-rotation'
import { useMealDays } from '@/hooks/useMealDays'
import type { MacroTargets, Meal, MealPlanDay, UserProfile } from '@/lib/types'

import { BottomTabBar } from '@/components/BottomTabBar'
import { ProfileMenu } from '@/components/ProfileMenu'
import { BottomDock } from '@/components/BottomDock'
import { useTimers } from '@/hooks/useTimers'
import { AppearanceProvider } from '@/hooks/useAppearance'
import { ActiveSessionProvider } from '@/hooks/useActiveSession'
import { TimersProvider } from '@/hooks/useTimers'
import { BottomDockHeightProvider } from '@/hooks/useBottomDockHeight'
import { setDevClockOverride } from '@/lib/dev-clock'
import { ANCHOR_ISO, anchorDate, anchorNowMs, iso as isoOf } from './anchor.mjs'
import { makeKitController } from '@/lib/kit-change'
import { planDaysInWindow } from '@/lib/plan-guard'
import { profileWithKit } from '@/lib/kit-list'
import { compileKitStatements, kitFactsIn } from '@/lib/fact-compiler'
import type { UserFactRow } from '@/lib/memory-store'
import { planSessionKindToday, type SessionKind } from '@/lib/session-kind'
import { getActiveMesocycleWeek } from '@/lib/calculations'
import '@/index.css'
import * as pendingStore from '@/lib/pending-actions-store'
import { setPlanPausedSince } from '@/lib/plan-pause'
// THE APP'S OWN OFFER STORE, for a driver to ask directly (chat-offer-replace.mjs §4): the fake database behind it
// holds the one-open-offer index the real one has.
;(window as unknown as { __pendingStore: typeof pendingStore }).__pendingStore = pendingStore

window.addEventListener('error', e => { (window as never as Record<string, unknown>).__err = String(e.message) })

// LAZY, EXACTLY AS App.tsx LOADS IT — 14 Sep 2026. This file's whole premise
// is "the real ChatAssistant, in the real container App.tsx puts it in", and
// App.tsx now loads the coach as a separate chunk behind a Suspense boundary so
// it is off the first-paint path (Ashley's ruling; the first download was at
// its ceiling and the coach was the largest separable piece).
//
// Mirroring it here is not decoration: no harness page mounts App.tsx, so
// without this the lazy boundary would ship with NO browser coverage at all.
// With it, every chat driver — the opener, the shell, the swap, the race —
// exercises the coach arriving late, which is the only thing that could break.
const ChatAssistant = lazy(() =>
  import('@/components/ChatAssistant').then(m => ({ default: m.ChatAssistant })))

// ?kneeease=1 — a knee ease-off running, ending in two days (see real.tsx): in the table and as App's prop.
const KNEE_EASE = new URLSearchParams(location.search).get('kneeease') === '1'
const kneeEaseRow = (profileId: string) => {
  const end = anchorDate(); end.setDate(end.getDate() + 2); end.setHours(12, 0, 0, 0)
  const start = anchorDate(); start.setDate(start.getDate() - 12)
  return { id: 'knee-ease', profile_id: profileId, kind: 'injury', status: 'active', injury_code: 'knees', equipment_override: null,
    starts_at: start.toISOString(), expires_at: end.toISOString(), created_at: start.toISOString() }
}
const PROFILE_ID = '00000000-0000-4000-8000-000000000001'

// PINNED BEFORE FIRST RENDER — see .tour-harness/anchor.mjs. One fixed
// "today" for every run, so a driver's day-name assertions stop depending on
// what day it is where the machine is.
// ?clock=HH:MM pins the time of day as well (the evening moments, 7 Nov 2026); noon otherwise, as before.
const PLAN_OVER = Number(new URLSearchParams(location.search).get('started') ?? 0) > 112
const CLOCK_TIME = new URLSearchParams(location.search).get('clock')
setDevClockOverride(PROFILE_ID, ANCHOR_ISO, CLOCK_TIME)
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const todayIdx = anchorDate().getDay()

// ?movedin=1 — HER SITUATION, 9 Sep 2026: yesterday's session was moved onto
// today, and today is not a training day of its own. That second half is why
// the existing ?moved=1 fixture in real.tsx never caught this — it puts the
// move's ORIGIN on today, which is the case that always worked. So the
// training days shift by one: the day it came FROM trains, the day it landed
// on does not.
const MOVED_IN = new URLSearchParams(location.search).get('movedin') === '1'
// ?movedaway=1 — THE OTHER END, and Ashley's 12 Sep case: TODAY is a training
// day and its session has been moved to tomorrow. The point of the fixture is
// what the coach is TOLD, not what is drawn: the payload used to carry a
// (TODAY) row with the full session on it while the header said the session
// had left.
const MOVED_AWAY = new URLSearchParams(location.search).get('movedaway') === '1'
// ?day=mid|done|rest — THE CONTEXT STRIP'S THREE STATES (design 2b, 31 Oct 2026). INPUT only: some of today's sets
// logged, every set logged and the session closed (52 minutes; 45 is the column's placeholder, which Home ignores), or today not a training day. What the strip says is
// the app's own reading of it. ?ate=1 adds one eaten breakfast, so the calories left are not just the target.
// ?paused=1 — THE PLAN IS PAUSED (since three days ago), for verify:train-today (28 Nov 2026). INPUT only: App mirrors the
// profile's pause into plan-pause the same way.
if (new URLSearchParams(location.search).get('paused') === '1') setPlanPausedSince(PROFILE_ID, (() => { const d = anchorDate(); d.setDate(d.getDate() - 3); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` })())
const DAY_STATE = new URLSearchParams(location.search).get('day')
const ATE = new URLSearchParams(location.search).get('ate') === '1'
// ?freedom=1: HIS WEEK OF 31 DEC 2026 (verify:chat-freedom). Monday's Push & Press missed, today's session
// Squat & Carry, Thursday and Friday train, the weekend rests. INPUT only: the training days, the goal and the style.
const FREEDOM = new URLSearchParams(location.search).get('freedom') === '1'
const availableIdx = new Set(FREEDOM ? [1, 3, 4, 5] : MOVED_IN
  ? [(todayIdx + 6) % 7, (todayIdx + 2) % 7, (todayIdx + 4) % 7, (todayIdx + 5) % 7]
  : DAY_STATE === 'rest'
  ? [(todayIdx + 1) % 7, (todayIdx + 2) % 7, (todayIdx + 4) % 7, (todayIdx + 5) % 7]
  : [todayIdx, (todayIdx + 2) % 7, (todayIdx + 4) % 7, (todayIdx + 5) % 7])
const iso = (offsetDays: number) => {
  const d = anchorDate(); d.setDate(d.getDate() + offsetDays)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ?diet=nut-free (comma-separated): the person's dietary restrictions, for verify:named-food-clash (runs 7-10, H41).
// INPUT only: what the profile says she cannot eat; what the app does with it is the app's.
const SPORT_DAYS = (new URLSearchParams(location.search).get('sport') ?? '').split(',').map(s => s.trim()).filter(Boolean)
const DIET = (new URLSearchParams(location.search).get('diet') ?? '').split(',').map(s => s.trim()).filter(Boolean)
// THE ALLERGY CARD (18 Nov 2026): ?allergies=tree nuts:pen:avoid,gluten:coeliac — INPUT only, the app reads it.
const ALLERGIES = (new URLSearchParams(location.search).get('allergies') ?? '').split(',').map(s => s.trim()).filter(Boolean).map(s => {
  const [allergen, ...flags] = s.split(':')
  return { allergen, pen: flags.includes('pen') ? true : null, traces: flags.includes('avoid') ? 'avoid' : null, coeliac: flags.includes('coeliac') ? true : null, oats: null }
})

const profile: UserProfile = {
  id: PROFILE_ID,
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  fitness_goal: 'hypertrophy', preferred_time: 'morning', bmr: 1800, tdee: 2500,
  equipment_access: 'full_gym', injuries: [], training_style: 'hybrid',
  training_experience: 'intermediate', session_duration_preference: '45-60',
  workout_split_preference: 'upper_lower',
  training_days: DAYS.map((day, i) => ({ day, available: availableIdx.has(i) })),
  weekly_schedule: {}, dietary_preferences: DIET,
  // ?sport=Tuesday,Thursday: Muay Thai on those days (the conditioning week, 5 Dec 2026).
  concurrent_activities: SPORT_DAYS.length > 0 ? [{ name: 'Muay Thai', intensity: 0.85, days: SPORT_DAYS, movement_demands: ['striking'] }] : [],
  allergies: ALLERGIES as never,
  exercise_exclusions: [] as unknown as never, macro_calculation_mode: 'STANDARD_STATIC',
  coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
  // ?started=N: how many days ago the plan began (INPUT; default 9), so a driver can sit in a later week's phase.
  created_at: new Date(anchorNowMs() - Number(new URLSearchParams(location.search).get('started') ?? 9) * 86400000).toISOString(),
  // ?pregnant=1 (28 Nov 2026, the swap card's hard stop): INPUT only; what it rules out is the app's to decide.
  ...(new URLSearchParams(location.search).get('pregnant') === '1' ? { gender: 'female' as const, health_conditions: ['pregnancy'] } : {}),
  ...(FREEDOM ? { fitness_goal: 'functional' as const, training_style: 'functional' as const } : {}),
} as UserProfile
// ?bday=today / ?bday=tomorrow (9 Nov 2026, the birthday wish): a date of birth 30 years before the harness's today, or
// the day after it. INPUT only: whether today is the birthday is the app's to decide.
{
  const which = new URLSearchParams(location.search).get('bday')
  if (which === 'today' || which === 'tomorrow') {
    const d = anchorDate(); d.setFullYear(d.getFullYear() - 30); if (which === 'tomorrow') d.setDate(d.getDate() + 1)
    profile.date_of_birth = isoOf(d)
  }
}

setRandomSource(seededRngFromKey('chat-shell'))
const mesocycle = generateMesocycle(profile)
// ?calib=1 — WEEK 1 WAS THE TESTING WEEK (29 Nov 2026, verify:chat-session-delete E). INPUT only: which week tested;
// what the delete card then says is the app's.
if (new URLSearchParams(location.search).get('calib') === '1') mesocycle[0].isCalibrationWeek = true
// ?trained=1 — A CHAT CLEARED AFTER TRAINING (QA round 3, 8 Nov 2026): with ?seed=opener&rows=0 the chat has no rows,
// as after Clear chat, and this adds the one thing a cleared chat still has: a session trained last week.
const TRAINED_BEFORE = new URLSearchParams(location.search).get('trained') === '1'
// ?swapLive=1 — A SWAP MADE FOR THE BLOCK: from the live week on, each day's first exercise is replaced, the way a
// whole-block swap writes the live weeks. Week 1 (what `exercisePlan` holds) keeps its own. Input only: the app
// decides what the welcome names.
const SWAP_LIVE = new URLSearchParams(location.search).get('swapLive') === '1'
if (SWAP_LIVE) {
  const live = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  for (const w of mesocycle) if (w.week_number >= live) for (const d of w.days) {
    const i = d.exercises.findIndex(e => !isMovementPrepRow(e))
    if (i >= 0) d.exercises[i] = { ...d.exercises[i], name: 'Seated Leg Curl' }
  }
  ;(window as unknown as Record<string, unknown>).__week1First = mesocycle[0].days.map(d => d.exercises.find(e => !isMovementPrepRow(e))?.name ?? null)
}
// ?cardioOn=Saturday — A CARDIO SESSION ALREADY ON A DAY (6 Dec 2026, his live chat: Wednesday held assault bike rounds
// and the coach carded the same again). INPUT only: the session on the day; what the chat does with a card for it is the app's.
const CARDIO_ON = new URLSearchParams(location.search).get('cardioOn')
if (CARDIO_ON) {
  for (const w of mesocycle) {
    const row = w.days.find(d => d.day === CARDIO_ON)
    const planned = { activity: 'Assault Bike Rounds', duration: 16, targetRpe: 8 }
    if (row) { row.exercises = []; row.focus = 'Assault Bike Rounds'; row.plannedActivity = planned }
    else w.days.push({ day: CARDIO_ON, focus: 'Assault Bike Rounds', exercises: [], plannedActivity: planned } as never)
  }
}
resetRandomSource()
const macros: MacroTargets | null = computeTargets(profile)

// A REAL DAY OF MEALS, for verify:meal-tradeoff (14 Sep 2026).
//
// The chat harness passed `mealPlan={[]}` since it was written, because no
// driver had ever needed one. With meals joining the trade-off step that stops
// being harmless: an empty day has zero protein, so EVERY meal change would
// look like it left somebody on nothing. The app guards that case (no day, no
// judgement) — which is exactly why the driver needs a real day to see
// anything at all.
//
// Built to land ON the profile's own targets, so a change AWAY from it is the
// only thing that moves the verdict, and the numbers are the app's own rather
// than three figures chosen to make a threshold fire.
const mealPlan: MealPlanDay[] = (() => {
  if (!macros) return []
  const share = [0.25, 0.35, 0.4]
  const names = ['Greek yoghurt and oats', 'Chicken and rice bowl', 'Salmon, potatoes and greens']
  // REAL INGREDIENT LINES, in the app's own stored shape: the amount FIRST, "250g potato boiled" (what generation and
  // formatIngredient write). They were written amount-last ("potato boiled 250g") until 1 Oct 2026, a shape no stored meal
  // has, which the old reader costed at 1 g per line and the driver never noticed. The food-edit
  // builders match a named food against these and then re-verify the whole
  // meal, so a meal with no ingredients can only ever produce "I can't find
  // that in your dinner" — a refusal, which is not the path under test.
  const lines = [
    ['250g greek yoghurt 0%', '60g oats', '80g blueberries'],
    ['180g chicken breast', '220g white rice cooked', '100g broccoli'],
    ['200g salmon', '250g potato boiled', '120g broccoli'],
  ]
  return ['breakfast', 'lunch', 'dinner'].map((meal, i) => ({
    meal,
    items: [{
      name: names[i],
      calories: Math.round(macros.calories * share[i]),
      protein: Math.round(macros.protein * share[i]),
      carbs: Math.round(macros.carbs * share[i]),
      fat: Math.round(macros.fat * share[i]),
      ingredients: lines[i],
    } as unknown as Meal],
  }))
})()
;(window as unknown as { __mealDay: unknown }).__mealDay = { targets: macros, plan: mealPlan }

// WHICH LIFT A LOOSE REQUEST SHOULD RESOLVE TO — read off today's session,
// published for verify:swap-request, 14 Sep 2026.
//
// WHY. That driver stubbed the model saying `old_item: 'squats'` and then
// asserted the card named Squats. Its own comment claimed the plan was "read
// from the page so the assertions are about THIS run's plan" — via
// `window.__todayExercises`, which no page has ever published, so the read
// always came back null and the hard-coded name was the only thing in play.
// Once "today" stopped moving with the calendar, today's session was Upper
// Pull & Core and there were no squats on it, so the resolver correctly failed
// and the check called that a defect.
//
// THE PROPERTY IS FUZZY MATCHING, NOT SQUATS: a lift named the way a person
// says it, with no day given, resolves to the catalogue entry on today's plan.
// So pick a lift that IS on today, and degrade its name the way a person would
// — last word, lowercased — choosing one whose last word belongs to only one
// exercise in the day, so the resolver has a single right answer and the check
// is not really testing tie-breaking.
const swapTarget = (() => {
  const todayName = DAYS[todayIdx]
  const names = (mesocycle[0].days.find(d => d.day === todayName)?.exercises ?? []).map(e => e.name)
  // Whitespace only, never hyphens: "Chin-Ups" is how a person says it, and
  // splitting it further gives "ups", which nobody types.
  const loosely = (n: string) => n.trim().split(/\s+/).pop()!.toLowerCase()
  const unique = names.filter(n => loosely(n) !== n.toLowerCase()
    && names.filter(m => loosely(m) === loosely(n)).length === 1)
  const full = unique[0] ?? null
  return full ? { full, loose: loosely(full) } : null
})()
;(window as unknown as { __swapTarget: unknown }).__swapTarget = swapTarget
// The names on today's session, as the plan holds them, for verify:live-test-nov14's "videos of today's exercises".
// THE COMING MONDAY'S SESSION (device test B1, 29 Nov 2026), for verify:chat-day-ahead: today is a Wednesday, so the
// Monday-to-Sunday week's Monday is behind it and "Monday" means the coming one, in the next plan week. Its main lift
// by name, read off the plan week that Monday's date is in. A fact about the fixture only.
;(window as unknown as { __comingMondayLift: unknown }).__comingMondayLift = (() => {
  const d = anchorDate(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7))
  const started = new Date(profile.created_at); started.setHours(0, 0, 0, 0)
  const weekNo = Math.floor((d.getTime() - started.getTime()) / (7 * 86400000)) + 1
  const day = (mesocycle.find(w => w.week_number === weekNo) ?? mesocycle[0]).days.find(x => x.day === 'Monday')
  return day?.exercises.find(e => e.tier === 'tier_1_primary')?.name ?? null
})()
// THE NEXT TIME A LIFT COMES ROUND (device check, 29 Nov 2026), for verify:chat-day-ahead §6 under ?day=rest: a lift
// that is NOT on the first training day after today but is on a later one, and the date it is next on. Read off the
// plan week each date is in. A fact about the fixture only; which day the swap lands on is the app's.
;(window as unknown as { __restAhead: unknown }).__restAhead = (() => {
  const started = new Date(profile.created_at); started.setHours(0, 0, 0, 0)
  const days = [1, 2, 3, 4, 5, 6].map(i => {
    const d = anchorDate(); d.setDate(d.getDate() + i); d.setHours(0, 0, 0, 0)
    const weekNo = Math.floor((d.getTime() - started.getTime()) / (7 * 86400000)) + 1
    const row = (mesocycle.find(w => w.week_number === weekNo) ?? mesocycle[0]).days.find(x => x.day === DAYS[d.getDay()])
    return { date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, names: (row?.exercises ?? []).map(e => e.name) }
  })
  const firstTraining = days.findIndex(d => d.names.length > 0)
  for (let i = firstTraining + 1; i < days.length; i++) {
    const lift = days[i].names.find(n => !days.slice(0, i).some(d => d.names.includes(n)))
    if (lift) return { lift, date: days[i].date, firstTrainingDate: days[firstTraining]?.date ?? null }
  }
  return null
})()
;(window as unknown as { __todaysExercises: unknown }).__todaysExercises = (mesocycle[0].days.find(d => d.day === DAYS[todayIdx])?.exercises ?? []).map(e => e.name)

// THE SESSION THAT WAS MOVED ONTO TODAY, by name — for verify:moved-edit
// (9 Oct 2026). Under ?movedin=1 today's own row is empty and __swapTarget is
// null, which is exactly the situation: the exercises a person would ask the
// coach about live on YESTERDAY's row. Facts about the fixture's plan only;
// what the coach does with them is the app's own code.
;(window as unknown as { __movedInExercises: unknown }).__movedInExercises = MOVED_IN
  ? (mesocycle[0].days.find(d => d.day === DAYS[(todayIdx + 6) % 7])?.exercises ?? []).map(e => e.name)
  : null

// A REPLACEMENT FROM A DIFFERENT DAY'S FOCUS — for verify:swap-request's cost
// section, added 14 Sep 2026 when the coach's swap card started stating what a
// swap costs the week.
//
// WHY IT HAS TO COME FROM ELSEWHERE: the card's cost sentence is the week's
// push:pull and chest:back balance moving. Swapping a lift for another on the
// SAME day is usually like-for-like and costs nothing, which is the correct
// answer and proves nothing about whether the card can report a cost at all. A
// lift off a differently-focused day is the one that moves the balance — so the
// driver can propose both and show the card DIFFERS, which is the only way to
// tell a real trial from a printed constant.
const crossPatternSwap = (() => {
  const todayName = DAYS[todayIdx]
  const week = mesocycle[0]
  const today = week.days.find(d => d.day === todayName)
  if (!today || today.exercises.length === 0) return null
  // A TRAINING LIFT, not the movement-prep drill that now opens most days
  // (9 Oct 2026): Band Face Pulls -> Wall Slides is two primers, moves no
  // pushing or pulling set, and the card was right to stay quiet about it.
  const isPrimer = (name: string) => EXERCISE_DATABASE.find(e => e.name === name)?.mechanics_tier === 'primer'
  const firstLift = (d: { exercises: { name: string }[] }) => d.exercises.find(e => !isPrimer(e.name))
  const from = firstLift(today)
  const otherDay = week.days.find(d => d.day !== todayName && d.focus !== today.focus && !!firstLift(d))
  if (!from || !otherDay) return null
  return {
    from: from.name,
    to: firstLift(otherDay)!.name,
    fromFocus: today.focus,
    toFocus: otherDay.focus,
  }
})()
;(window as unknown as { __crossPatternSwap: unknown }).__crossPatternSwap = crossPatternSwap

// A REMOVAL THAT COSTS A MUSCLE REAL WORK — for verify:tradeoff, 14 Sep 2026,
// when a change that works against the goal started being ASKED about rather
// than warned on.
//
// WHY IT IS COMPUTED HERE AND NOT NAMED IN THE DRIVER: the tier-2 rule is a
// lasting drop of 40% or more in one muscle group's weekly sets, and whether a
// given lift crosses that depends entirely on what else the generated week
// holds. A driver naming "Barbell Bench Press" would be asserting against a
// plan that may not contain it — the exact mistake __swapTarget's own comment
// records. So the page runs the real engine over the real week and publishes
// the lift that genuinely trips it, or null if none does, which is a finding
// the driver reports rather than a check it skips.
//
// TODAY FIRST, THEN ANY TRAINING DAY — and the second half is not a
// convenience. The first version searched today only and came back null every
// time, because the harness's fixed today (2026-09-16) is a WEDNESDAY and this
// profile trains Mon/Tue/Thu/Fri: it was looping over a rest day's empty
// exercise list. That is the same mistake __swapTarget's comment above
// records, made again three lines further down the same file.
const tradeoffRemoval = (() => {
  const todayName = DAYS[todayIdx]
  const week = mesocycle[0]
  const ordered = [
    ...week.days.filter(d => d.day === todayName),
    ...week.days.filter(d => d.day !== todayName),
  ].filter(d => d.exercises.length > 0)
  for (const day of ordered) {
    for (let i = 0; i < day.exercises.length; i++) {
      const name = day.exercises[i].name
      const trial = removeExerciseFromSession({
        mesocycle, profile, weekNumber: 1, dayName: day.day, exIndex: i, scope: 'permanent',
      })
      if (!trial.changed) continue
      const verdict = assessEdit({
        profile, before: mesocycle, after: trial.mesocycle, weekNumber: 1,
        dayName: day.day, kind: 'remove', scope: 'permanent', exerciseName: name,
      })
      if (verdict.tier === 2) return { name, day: day.day, reason: verdict.reason }
    }
  }
  return null
})()
;(window as unknown as { __tradeoffRemoval: unknown }).__tradeoffRemoval = tradeoffRemoval
// THE LIVE WEEK'S OWN FACTS (18 Nov 2026), for verify:tradeoff-reach: its phase and its first training day. Read off the
// generated week; the driver asks the app's own verdict for each kind, so nothing here decides an outcome.
;(window as unknown as { __weekFacts: unknown }).__weekFacts = (() => {
  const liveNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const week = mesocycle.find(w => w.week_number === liveNo)
  const day = week?.days.find(d => d.exercises.length >= 4)
  if (!week || !day) return null
  const volume = assessEdit({ profile, before: mesocycle, after: mesocycle, weekNumber: liveNo, dayName: day.day, kind: 'volume_lighter', scope: 'permanent' })
  // A lift whose BAN the app itself says to ask about this week (the block's main lift in a strength phase), if any.
  let main: { name: string; day: string; last: string } | null = null
  for (const d of week.days) for (const e of d.exercises) {
    if (main) break
    const v = assessEdit({ profile, before: mesocycle, after: mesocycle, weekNumber: liveNo, dayName: d.day, kind: 'ban', scope: 'permanent', exerciseName: e.name })
    if (v.tier === 2 && d.exercises.length >= 4) main = { name: e.name, day: d.day, last: d.exercises[d.exercises.length - 1].name }
  }
  return { main, liveWeek: liveNo, phase: week.phase_label ?? null, phases: mesocycle.map(w => `${w.week_number}:${w.phase_label}${w.is_deload ? ':deload' : ''}`), day: day.day, volumeTier: volume.tier, volumeReason: volume.reason ?? null }
})()

// AND ONE THAT IS NOT GOAL-DAMAGING — for the reason ask, which is the whole
// of the rest of the change surface.
//
// Its sibling above finds a tier-2 removal, which asks its OWN question and
// therefore never reaches the reason ask (one question, not two). So a driver
// that only had that target could never see the reason chips at all — it would
// report green on a branch it had not entered, which is the exact failure the
// tradeoff driver exists to prevent for the tier-2 path.
//
// Same search, opposite test: the first removal the engine prices at tier 0 or
// 1. Published as null rather than falling back to anything, so a plan with no
// such removal is a finding the driver reports instead of a check it skips.
const cheapRemovals = (() => {
  const out: { name: string; day: string; tier: number }[] = []
  const todayName = DAYS[todayIdx]
  const week = mesocycle[0]
  const ordered = [
    ...week.days.filter(d => d.day === todayName),
    ...week.days.filter(d => d.day !== todayName),
  ].filter(d => d.exercises.length > 0)
  for (const day of ordered) {
    for (let i = 0; i < day.exercises.length; i++) {
      const name = day.exercises[i].name
      const trial = removeExerciseFromSession({
        mesocycle, profile, weekNumber: 1, dayName: day.day, exIndex: i, scope: 'permanent',
      })
      if (!trial.changed) continue
      const verdict = assessEdit({
        profile, before: mesocycle, after: trial.mesocycle, weekNumber: 1,
        dayName: day.day, kind: 'remove', scope: 'permanent', exerciseName: name,
      })
      if (verdict.tier !== 2) out.push({ name, day: day.day, tier: verdict.tier })
      if (out.length >= 2) return out
    }
  }
  return out
})()
;(window as unknown as { __cheapRemoval: unknown }).__cheapRemoval = cheapRemovals[0] ?? null
// TWO OF THEM, because the ask fires once per block per thing: proving that a
// request WITH a reason goes straight to a card needs a lift the first section
// has not already spent its one ask on.
;(window as unknown as { __cheapRemoval2: unknown }).__cheapRemoval2 = cheapRemovals[1] ?? null

// A NAME THAT MEANS ONE THING ACROSS THE WHOLE PLAN — for verify:coach-ban.
//
// A swap is scoped to a day, so a loose name unique within that day is enough.
// A BAN IS THE WHOLE PLAN, and "row" is three different lifts across sixteen
// weeks — the app correctly asks "did you mean...?" rather than banning one of
// them. So the ban driver needs its own target: a lift whose loose name matches
// nothing else anywhere. Publishing both also lets that driver prove the
// ambiguous case asks rather than guesses, using the swap target as the
// deliberately ambiguous one.
const banTarget = (() => {
  const all = [...new Set(mesocycle.flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name))))]
  const loosely = (n: string) => n.trim().split(/\s+/).pop()!.toLowerCase()
  // WORD SETS, NOT A REGEXP BUILT FROM A NAME. The first version compiled
  // `new RegExp('\\b' + lastWord + '\\b')` per exercise, which throws the moment
  // a catalogue name contains a regex metacharacter — and a throw here is at
  // module scope, so it took the whole page down silently and the driver saw
  // only a null target.
  const words = (n: string) => new Set(n.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean))
  const unique = all.filter(n => {
    const l = loosely(n)
    return l !== n.toLowerCase() && all.filter(m => words(m).has(l)).length === 1
  })
  // A UNIQUE LAST WORD IF THE PLAN HAS ONE, otherwise the full name — which is
  // unique by construction. A plan can legitimately hold three Rows and two
  // Presses and no lift with a one-word handle of its own, and the ban path
  // still has to be drivable on such a plan.
  const full = unique[0] ?? all[0] ?? null
  if (!full) return null
  return { full, loose: unique.includes(full) ? loosely(full) : full }
})()
;(window as unknown as { __banTarget: unknown }).__banTarget = banTarget

// A NAME THAT MEANS SEVERAL THINGS ACROSS THE WHOLE PLAN — for verify:coach-ban's
// "asks which one" case. That case used the SWAP target, on the stated
// assumption that a name unique within one DAY is ambiguous across the PLAN.
// Nothing made that true; it held by coincidence ("row") until 23 Sep 2026,
// when new catalogue entries reshuffled the seeded plan and the probe became
// "circles" — one lift plan-wide, which the coach correctly banned, and the
// driver reported as a guess. Chosen now by the rule the ban path itself
// applies (ChatAssistant: a word-bounded match against every name on the plan,
// more than one is a question), so it is ambiguous by construction.
const banAmbiguous = (() => {
  const all = [...new Set(mesocycle.flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name))))]
  const words = (n: string) => new Set(n.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean))
  const lastWords = [...new Set(all.map(n => n.trim().split(/\s+/).pop()!.toLowerCase()))]
    .filter(l => /^[a-z0-9]+$/.test(l))
  const loose = lastWords.find(l => all.filter(m => words(m).has(l)).length >= 2) ?? null
  return loose ? { loose, matches: all.filter(m => words(m).has(loose)) } : null
})()
;(window as unknown as { __banAmbiguous: unknown }).__banAmbiguous = banAmbiguous

// ...and the same on this page, for the other half of that comparison.
;(window as unknown as { __todayFocus: unknown }).__todayFocus =
  mesocycle[0].days.find(d => d.day === DAYS[todayIdx])?.focus ?? null

// A conversation long enough to overflow the card, seeded through the SAME
// cache the real chat restores from — an empty thread cannot show whether the
// newest message is reachable, which is the whole question.
const seeded = Array.from({ length: 14 }, (_, i) => ({
  role: i % 2 === 0 ? 'assistant' : 'user',
  content: i % 2 === 0
    ? `Coach line ${i / 2 + 1}. Long enough to wrap onto more than one line so the thread actually overflows the card the way a real conversation does.`
    : `User line ${(i + 1) / 2}.`,
}))
// KEY AND SHAPE BOTH MATTER, and my first attempt got both wrong: the real
// key is `chat_history_cache_<profileId>` (chat-cache.ts's CHAT_CACHE_PREFIX)
// and the value is a BARE ARRAY, not { messages, savedAt }. With the wrong
// key the chat restored nothing and the harness measured an EMPTY thread —
// which would have reported a scroller that "doesn't need to scroll" as if
// that were a finding about the app.
// ?seed=opener — THE FIRST BUBBLE, ON A COLD LOAD.
//
// The other two modes both hand ChatAssistant a conversation and a plan that
// are already there, which is exactly the situation the opener never runs in.
// This one starts with NO cached thread (so the synchronous greeting is what
// renders) and NO plan (so `exercisePlan`/`mesocycle` are the empty arrays
// App.tsx holds until its read resolves — App.tsx:111,138). ?planDelay=N then
// hands the plan over N ms later, which is the whole race in one knob.
const OPENER = new URLSearchParams(location.search).get('seed') === 'opener'
const PLAN_DELAY_MS = Number(new URLSearchParams(location.search).get('planDelay') ?? '0')
// ?seed=groups — GROUPED BUBBLES (verify:chat-bubbles), 26 Sep 2026. A thread
// built to hit every grouping rule at once, timed off the harness anchor so
// "Today" and "Yesterday" never depend on the machine's calendar: a day
// change, two user messages 30s apart (one group), a coach reply whose second
// turn is a CARD with no words between two bubbles (still one group, and the
// card must not count as a bubble), then more than five minutes of silence
// before the coach speaks again (a NEW group, same sender). The words are
// only there to be shaped; nothing reads them.
const GROUPS = new URLSearchParams(location.search).get('seed') === 'groups'
// Midday on the anchor day, which is what getAppNow() answers under the dev
// clock. anchorNowMs() is local MIDNIGHT, so "40 minutes ago" from it is the
// previous evening — and the first run of this driver was the app correctly
// calling that "Yesterday".
const MIN = 60_000, DAY = 24 * 60 * MIN
const at = (msAgo: number) => new Date(anchorNowMs() + 12 * 60 * MIN - msAgo).toISOString()
const grouped = [
  { id: 'g1', role: 'assistant', status: 'complete', created_at: at(DAY + 2 * MIN), content: 'Morning — deadlifts are first today.' },
  { id: 'g2', role: 'user', status: 'complete', created_at: at(DAY + MIN), content: 'Done, felt strong.' },
  { id: 'g3', role: 'assistant', status: 'complete', created_at: at(40 * MIN), content: 'How did today go?' },
  { id: 'g4', role: 'user', status: 'complete', created_at: at(38 * MIN), content: 'Good, but my lower back was a bit tight on the rows.' },
  { id: 'g5', role: 'user', status: 'complete', created_at: at(37.5 * MIN), content: 'Nothing sharp, just tight.' },
  { id: 'g6', role: 'assistant', status: 'complete', created_at: at(37 * MIN), content: "Tight is worth keeping an eye on. If it's still there tomorrow, tell me before the session and we'll ease the rows off." },
  { id: 'g7', role: 'assistant', status: 'complete', created_at: at(36.9 * MIN), content: '',
    receipt: { kind: 'memory_context_fact_saved', title: 'Saved to your notes', rows: [{ label: 'Lower back', detail: 'tight on rows' }], status: 'done' } },
  // g8 FAILED and g9 carries a LINK (27 Sep 2026): the coach's bubble is now
  // the mint of its avatar, so the two things inside a bubble that had their
  // own colour — the retry line and a link — are on screen to be measured.
  { id: 'g8', role: 'assistant', status: 'failed', created_at: at(36.8 * MIN), content: "I'll ask about it next time." },
  { id: 'g9', role: 'assistant', status: 'complete', created_at: at(20 * MIN), content: "One more thing — you're under on water today. [Why it matters](https://www.nhs.uk/live-well/eat-well/food-guidelines-and-food-labels/water-drinks-nutrition/)" },
  { id: 'g10', role: 'user', status: 'complete', created_at: at(2 * MIN), content: 'Will do.' },
]
// ?seed=texts — THE COACH TEXTED HER WHILE THE APP WAS SHUT (6 Nov 2026). This phone remembers the ten
// grouped messages; the server holds only the last six of them plus a REMINDER the coach's server wrote a
// minute ago. That is the case the chat used to drop: a server page shorter than the screen was thrown away
// whole, reminder included. The fixture chooses the input (which rows exist where); the chat decides the rest.
const TEXTS = new URLSearchParams(location.search).get('seed') === 'texts'
const textsRows = TEXTS
  ? [
      ...grouped.slice(4).filter(m => !('receipt' in m)).map(m => ({ id: m.id, profile_id: PROFILE_ID, role: m.role, content: m.content, status: m.status, created_at: m.created_at })),
      { id: 'rem-1', profile_id: PROFILE_ID, role: 'assistant', status: 'complete', created_at: at(MIN),
        content: 'Hey Ashley, are you ready for your session today?',
        action_data: { source: 'reminder', moment: 'workout_today', shortcut: 'exercise' } },
    ]
  : []
// ?seed=store — THE PLAY STORE SCREENSHOT (20 Nov 2026, scripts/make-store-assets.cjs): an ordinary exchange, so the
// store's picture of the chat shows what a conversation looks like rather than "Coach line 6". Nothing reads the words.
const STORE = new URLSearchParams(location.search).get('seed') === 'store'
const storeThread = [
  { id: 's1', role: 'user', status: 'complete', created_at: at(9 * MIN), content: 'My shoulder feels a bit tight today. Should I still do the overhead press?' },
  { id: 's2', role: 'assistant', status: 'complete', created_at: at(8 * MIN), content: "Tight but not painful is fine to train around. Warm up with band pull-aparts, then press at the lighter end of today's range. If it pinches at any point, stop and tell me and we'll swap it for a landmine press." },
  { id: 's3', role: 'user', status: 'complete', created_at: at(6 * MIN), content: 'Ok. And what should I eat after? I have chicken, rice and spinach.' },
  { id: 's4', role: 'assistant', status: 'complete', created_at: at(5 * MIN), content: "That's a great post-session dinner. Your dinner share today is about 45g of protein, so roughly 170g raw chicken with 80g dry rice and a big handful of spinach. Want me to log it when you've eaten?" },
  { id: 's5', role: 'user', status: 'complete', created_at: at(MIN), content: 'Yes please' },
]
if (!OPENER) localStorage.setItem(`chat_history_cache_${PROFILE_ID}`, JSON.stringify(STORE ? storeThread : GROUPS || TEXTS ? grouped : seeded))
else localStorage.removeItem(`chat_history_cache_${PROFILE_ID}`)

// ---------------------------------------------------------------------------
// ?seed=nudge — THE COACH SPEAKING FIRST INTO AN ONGOING THREAD.
//
// Off by default, so verify:chat-shell measures exactly what it measured
// before. On, it supplies the three facts coach-nudge.ts needs and that the
// default fixture deliberately lacks:
//
//   - chat_messages ROWS, not just the localStorage mirror. isFirstEverChat is
//     set from the row COUNT, and a nudge refuses to speak to someone who has
//     never had a conversation. An empty table reads as a brand-new account.
//   - a finished session with no `felt` — the event itself.
//   - the attention indicator wired to the tab bar, with the chat NOT on
//     screen, which is the situation the whole feature is for: she is
//     somewhere else in the app and the coach has something to say.
// ---------------------------------------------------------------------------
const SEED_NUDGE = new URLSearchParams(location.search).get('seed') === 'nudge'
// ?seed=hello — HELLO + MORE MOMENTS (her ruling 7 Nov 2026): the same ongoing thread with NO event in it, the chat
// on screen. &said=hello adds the day's hello already in the chat, from 3pm; &meals=1 adds a meal logged yesterday
// (so she is somebody who logs meals) and none today. The fixture chooses those inputs; the app decides what to say.
const SEED_HELLO = new URLSearchParams(location.search).get('seed') === 'hello'
const SAID_HELLO = SEED_HELLO && new URLSearchParams(location.search).get('said') === 'hello'
const MEALS_YESTERDAY = SEED_HELLO && new URLSearchParams(location.search).get('meals') === '1'
const todayStr = isoOf(anchorDate())
const OPENER_ROWS = Number(new URLSearchParams(location.search).get('rows') ?? '0')
// ?seed=reply — A REPLY SAVED ON THE SERVER (22 Nov 2026, verify:chat-reply): the seeded conversation as stored rows,
// plus one of his messages saved as a reply to "Coach line 3" (its quote in the row, as the chat saves it). More rows
// than the phone's copy, so the chat takes the server's: the quote must come back from the row alone.
const REPLY_SEED = new URLSearchParams(location.search).get('seed') === 'reply'
const replyRows = REPLY_SEED
  ? [
      ...seeded.map((m, i) => ({ id: `r${i}`, profile_id: PROFILE_ID, role: m.role, content: m.content, status: 'complete', created_at: at((30 - i) * MIN) })),
      { id: 'r-reply', profile_id: PROFILE_ID, role: 'user', content: 'Saved reply to the third one', status: 'complete', created_at: at(MIN),
        action_data: { replyTo: { id: 'r4', role: 'assistant', excerpt: 'Coach line 3. Long enough to wrap onto more than one line so the thread actually overflows the card the way…' } } },
    ]
  : []
const seededRows = (SEED_NUDGE || SEED_HELLO || (OPENER && OPENER_ROWS > 0))
  ? (SEED_NUDGE || SEED_HELLO ? seeded : seeded.slice(0, OPENER_ROWS)).map((m, i) => ({
      id: `seed-${i}`,
      profile_id: PROFILE_ID,
      role: m.role,
      content: m.content,
      status: 'complete',
      created_at: new Date(anchorNowMs() - (seeded.length - i) * 60_000).toISOString(),
    }))
  : []
// The one row that makes today a day a session ARRIVED on. Same shape as
// real.tsx's ?moved=1 row, pointed the other way: origin yesterday, target
// today. getSessionMovesInRange reads both ends, so a move whose origin sits
// outside the Mon-Sun window is still seen.
const movedInSession = MOVED_IN
  ? [{
      id: 'ws-movedin', profile_id: PROFILE_ID, date: iso(-1), is_completed: false,
      split_type: 'moved', duration_minutes: 0, moved_to_date: iso(0),
    }]
  : []
// Origin TODAY, target tomorrow — the mirror of the row above.
const movedAwaySession = MOVED_AWAY
  ? [{
      id: 'ws-movedaway', profile_id: PROFILE_ID, date: iso(0), is_completed: false,
      split_type: 'moved', duration_minutes: 0, moved_to_date: iso(1),
    }]
  : []
const helloRow = SAID_HELLO
  ? [{
      id: 'seed-hello', profile_id: PROFILE_ID, role: 'assistant', status: 'complete',
      content: "Hey — how's the week treating you?",
      action_data: { source: 'reminder', moment: 'daily_hello', shortcut: null },
      created_at: new Date(anchorNowMs() + 15 * 3600000).toISOString(),
    }]
  : []
const mealYesterday = MEALS_YESTERDAY
  ? [{ id: 'me-yesterday', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - 86400000)), slot: 'dinner', event_type: 'confirmed',
      meal_name: 'Chicken and rice', macros: { kcal: 600, protein: 45, carbs: 70, fat: 12 }, source: 'manual', client_id: 'seed-yday',
      created_at: new Date(anchorNowMs() - 86400000 + 19 * 3600000).toISOString(), voided_at: null }]
  : []
const finishedSession = SEED_NUDGE
  ? [{
      id: 'ws-today', profile_id: PROFILE_ID, date: todayStr,
      day: mesocycle[0].days.find(d => d.day === DAYS[todayIdx])?.focus ?? 'Session',
      is_completed: true, felt: null,
    }]
  : []
// AND ITS WORK (1 Nov 2026): a finished session is one with working sets in it. The app now asks how a
// session felt only when it holds one (session-feel.ts), because a completed row with none is a day the
// strip calls missed. The fixture chooses the input, a real session's sets; the app decides the rest.
const finishedSets = SEED_NUDGE
  ? (mesocycle[0].days.find(d => d.day === DAYS[todayIdx])?.exercises.slice(0, 1) ?? []).flatMap(ex =>
      Array.from({ length: Math.min(3, ex.sets) }, (_, i) => ({
        id: `fs-${ex.id}-${i}`, user_id: PROFILE_ID, session_id: 'ws-today',
        exercise_id: getExerciseId(ex.name) ?? ex.id, exercise_name: ex.name, set_number: i + 1,
        weight_kg: ex.suggested_load_kg ?? 0, reps_completed: 8, is_bodyweight: !(ex.suggested_load_kg ?? 0), is_warmup: false,
        completed_at: new Date(anchorNowMs() + 9 * 3600000 + i * 120000).toISOString(), date: todayStr,
      })))
  : []

// ?earlier=<kg> — AN EARLIER SET OF TODAY'S FIRST LOADED LIFT, a week ago (19 Nov 2026, verify:chat-log-words): a
// record for a chat-logged set to beat. The fixture chooses the input (one real set row, with the session row every real
// set has: 28 Nov 2026, a read by date found none without it); whether today's set is a
// best, and what the chat says about it, is the app's.
const EARLIER_KG = Number(new URLSearchParams(location.search).get('earlier') ?? '')
const firstLoadedToday = mesocycle[0].days.find(d => d.day === DAYS[todayIdx])?.exercises.find(e => (e.suggested_load_kg ?? 0) > 0) ?? null
const earlierSets = EARLIER_KG > 0 && firstLoadedToday
  ? [{
      id: 'es-earlier-1', user_id: PROFILE_ID, session_id: 'ws-earlier',
      exercise_id: getExerciseId(firstLoadedToday.name) ?? firstLoadedToday.id, exercise_name: firstLoadedToday.name, set_number: 1,
      weight_kg: EARLIER_KG, reps_completed: 8, is_bodyweight: false, is_warmup: false, drop_index: 0,
      completed_at: new Date(anchorNowMs() - 7 * 86400000 + 9 * 3600000).toISOString(), date: isoOf(new Date(anchorNowMs() - 7 * 86400000)),
    }]
  : []
;(window as unknown as { __firstLoadedLift: string | null }).__firstLoadedLift = firstLoadedToday?.name ?? null
;(window as unknown as { __todayStr: string }).__todayStr = todayStr

// ?topup=1 — MORE OPTIONS FOR EVERY MEAL, ASKED OF THE COACH (29 Sep 2026).
// A plan made at five options a meal (three meals a day, no snack), and two
// days of shopping already on the list. The fixture chooses only the INPUT:
// which meals are short comes from the app's own topUpNeeds over the pools
// the app reads back, the start day from the app's own preview over the
// list, and the run is the app's own topUpMealPlan. The one thing faked is
// the meal generator, in the driver, at the fetch boundary.
const TOPUP = new URLSearchParams(location.search).get('topup') === '1'
// ?library=off — see real.tsx: a scenario about the meal WRITER switches the library off.
const LIBRARY_OFF = new URLSearchParams(location.search).get('library') === 'off'
// ?topfit=1 (with topup=1) — SEVEN DISHES A MEAL, ONLY TWO DINNERS THAT FIT
// (30 Sep 2026): the coach's card for a plan that is the right size and still
// repeats. Every dish is sized to the profile's own slot budgets, so which of
// them fit is the app's answer (topUpPlan), not the fixture's.
const TOPFIT = ['1', 'crowded'].includes(new URLSearchParams(location.search).get('topfit') ?? '')
// ?topfit=crowded: the same, with TEN dinners (two that fit), so the meal is
// already at the size the app will not go past.
const CROWDED = new URLSearchParams(location.search).get('topfit') === 'crowded'
// ?listlong=1 (with topup=1) — THE LIST RUNS PAST THE DAY STRIP (M62, 20 Oct 2026): ten days shopped, so the new
// meals would start after the seven days she can see, and the coach's offer adds "start them tomorrow".
const LIST_LONG = new URLSearchParams(location.search).get('listlong') === '1'
// ?daymove=1 — SWAPPING A MEAL WITH ANOTHER DAY'S, ASKED OF THE COACH (29 Sep
// 2026). The same five-options-a-meal pools and shopping list the top-up run
// uses, and the week served by the app's OWN useMealDays hook, whose plan and
// confirm are handed to the coach exactly as App.tsx hands them. Batch cooking
// is ON, so a lunch can be last night's dinner and the swap's knock-on shows.
const DAYMOVE = new URLSearchParams(location.search).get('daymove') === '1'
const TOPUP_SLOTS = ['breakfast', 'lunch', 'dinner'] as const
const topUpSeed = (() => {
  if (!TOPUP && !DAYMOVE) return { slots: [] as Record<string, unknown>[], list: [] as Record<string, unknown>[] }
  const dish = (slot: string, name: string, chicken: number, rice: number, oil: number) => {
    const ingredients = [
      { name: 'chicken breast', quantity: chicken, unit: 'g' },
      { name: 'cooked basmati rice', quantity: rice, unit: 'g' },
      { name: 'olive oil', quantity: oil, unit: 'g' },
    ]
    const m = computeMealMacros(ingredients)
    return { profile_id: PROFILE_ID, slot, name, ingredients, tags: [], prep: '',
      macros: { kcal: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) } }
  }
  // THE TOP-UP SCENARIOS' DISHES ARE SIZED TO THE PROFILE'S OWN BUDGETS (30 Sep
  // 2026). They used to be a fixed 100-132g of chicken whatever the targets
  // were, which was a plan whose dishes did not fit its numbers, and the app
  // now (rightly) notices: the first version of this fixture was offered
  // "meals that fit your targets" instead of "more options". The day-move
  // scenarios keep the dishes they were written against.
  //
  // Chicken, cooked rice and oil in the amounts that reproduce each slot's
  // protein, carbs and fat for THIS profile (3040 kcal, 160g P, 411g C, 84g F,
  // three meals): solved from the food database, not guessed, because
  // "roughly right" dishes are the ones no day can land on target with.
  // RE-SOLVED 10 Nov 2026, when cooked basmati became its dry figures at a home yield (132 kcal / 28.9 g carbs per 100 g,
  // was USDA's 121 / 25): the old amounts were solved against the old figures and no longer fitted these budgets.
  const SIZED_BASE: Record<string, [number, number, number]> = { breakfast: [114, 426, 20], lunch: [152, 567, 27], dinner: [114, 426, 20] }
  const sized = (slot: string, name: string, i: number, factor: number) => {
    const k = (0.94 + i * 0.02) * factor
    const [c, r, o] = SIZED_BASE[slot]
    return dish(slot, name, Math.round(c * k), Math.round(r * k), Math.round(o * k))
  }
  const titled = (slot: string) => `${slot[0].toUpperCase()}${slot.slice(1)}`
  const slots = TOPUP && TOPFIT
    ? TOPUP_SLOTS.flatMap(slot => Array.from({ length: slot === 'dinner' && CROWDED ? 10 : 7 }, (_, i) => ({
        // Dinner: two that fit, five at 2.3x. The other meals: seven that fit.
        ...sized(slot, `${titled(slot)} plate ${i + 1}`, i, slot === 'dinner' && i >= 2 ? 2.3 : 1), pool_index: i,
      })))
    : TOPUP_SLOTS.flatMap(slot => [0, 1, 2, 3, 4].map(i => ({
        ...(TOPUP ? sized(slot, `${titled(slot)} plate ${i + 1}`, i + 1, 1)
          : dish(slot, `${titled(slot)} plate ${i + 1}`, 100 + i * 8, 220 + i * 12, 10 + i)), pool_index: i,
      })))
  // Today and tomorrow are already shopped for, so the app must start the
  // new meals the day after: a start the driver can name in advance.
  const list = (LIST_LONG ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0, 1]).map(d => ({
    id: `g${d}`, client_id: `g${d}`, profile_id: PROFILE_ID, source: 'generated', canonical_key: `oats${d}`, display_name: 'oats',
    quantity: 80, unit: 'g', category: 'dry_goods', checked: false, dismissed: false, needs_review: false, user_edited: false,
    created_at: '2026-09-27T00:00:00.000Z', meal_refs: [{ day: d, date: iso(d), slot: 'breakfast', mealName: 'x' }],
  }))
  return { slots, list }
})()

const dayStateSeed = (() => {
  const none = { sets: [] as Record<string, unknown>[], sessions: [] as Record<string, unknown>[], meals: [] as Record<string, unknown>[] }
  const meals = ATE ? [{ id: 'me-ate', profile_id: PROFILE_ID, date: isoOf(anchorDate()), slot: 'breakfast', event_type: 'confirmed',
    meal_name: 'Greek yoghurt and oats', macros: { kcal: 630, protein: 40, carbs: 80, fat: 14 },
    source: 'manual', client_id: 'seed-ate', created_at: anchorDate().toISOString() }] : []
  if (DAY_STATE !== 'mid' && DAY_STATE !== 'done') return { ...none, meals }
  const liveWeekNo = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
  const day = mesocycle.find(w => w.week_number === liveWeekNo)?.days.find(d => d.day === DAYS[todayIdx])
  if (!day || day.exercises.length === 0) return { ...none, meals }
  const at = (min: number) => new Date(anchorNowMs() + 9 * 3600000 + min * 60000).toISOString()
  // RE-ANCHORED 7 Nov 2026: mid-session means two sets of the first WORKING exercise. Movement prep is a warm-up, not a
  // working set (whole-app QA walk), so two Arm Circles ticks count as 0 of the day's sets, rightly.
  const work = DAY_STATE === 'mid' ? day.exercises.filter(ex => !isMovementPrepRow(ex)).slice(0, 1).map(ex => ({ ex, n: Math.min(2, ex.sets) })) : day.exercises.map(ex => ({ ex, n: ex.sets }))
  const sets = work.flatMap(({ ex, n }, k) => Array.from({ length: n }, (_, i) => ({
    id: `ds-${ex.id}-${i}`, user_id: PROFILE_ID, session_id: 'sess-today',
    exercise_id: getExerciseId(ex.name) ?? ex.id, exercise_name: ex.name, set_number: i + 1,
    weight_kg: ex.suggested_load_kg ?? 0, reps_completed: 8, is_bodyweight: !(ex.suggested_load_kg ?? 0), is_warmup: false,
    completed_at: at(k * 6 + i * 2), date: isoOf(anchorDate()),
  })))
  // The day's session row the sets hang off (today's sets are read through it): open mid-session, closed when done.
  const sessions = DAY_STATE === 'done'
    ? [{ id: 'sess-today', profile_id: PROFILE_ID, date: isoOf(anchorDate()), day: day.focus, is_completed: true,
        started_at: at(0), finished_at: at(52), duration_minutes: 52 }]
    : [{ id: 'sess-today', profile_id: PROFILE_ID, date: isoOf(anchorDate()), day: day.focus, is_completed: false,
        started_at: at(0), finished_at: null, duration_minutes: 0 }]
  return { sets, sessions, meals }
})()
;(window as unknown as Record<string, unknown>).__dayState = { state: DAY_STATE, target: macros?.calories ?? null, eaten: ATE ? 630 : 0 }

const db: Db = {
  // Somebody with a conversation behind them has been asked when they train (his 22 Dec 2026 brief), so a driver about
  // something else does not meet that question first. verify:coach-messages sets its own switches.
  fitness_profiles: [{ ...profile, id: PROFILE_ID, notification_switches: { training_time_asked_at: new Date(anchorNowMs() - 30 * 86400000).toISOString() } }],
  daily_metrics: [], exercise_set_logs: [...dayStateSeed.sets, ...finishedSets, ...earlierSets], workout_sessions: [...(earlierSets.length > 0 ? [{ id: 'ws-earlier', profile_id: PROFILE_ID, date: earlierSets[0].date, is_completed: true, felt: null }] : []), ...(TRAINED_BEFORE ? [{ id: 'ws-lastweek', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - 6 * 86400000)), is_completed: true, felt: null }] : []), ...finishedSession, ...movedInSession, ...movedAwaySession, ...dayStateSeed.sessions, ...(new URLSearchParams(location.search).get('mark') === 'swim' ? [{ id: 'ws-swim', profile_id: PROFILE_ID, date: isoOf(anchorDate()), split_type: 'swapped', swapped_for_activity: 'Swim', is_completed: false }] : [])], cardio_logs: new URLSearchParams(location.search).get('oldwalk') === '1' ? [{ id: 'c-oldwalk', user_id: PROFILE_ID, date: isoOf(anchorDate()), activity_name: 'Walk', duration_minutes: 5, intensity_rpe: 3, notes: null, completed_at: new Date(anchorNowMs() - 3 * 3600000).toISOString() }] : [],
  daily_steps: [], meal_events: [...dayStateSeed.meals, ...mealYesterday], meal_plan_picks: [], meal_plan_slots: topUpSeed.slots,
  favorite_meals: [], grocery_items: topUpSeed.list, load_suggestions: [], pending_actions: [],
  plan_adaptations: KNEE_EASE ? [kneeEaseRow(PROFILE_ID)] : [], user_facts: [], user_context_facts: [], user_goals: [],
  chat_messages: [...seededRows, ...helloRow, ...textsRows, ...replyRows], exercise_plans: [], mesocycle_weeks: [],
  daily_nutrition_targets: [], workout_exercises: [], weight_basis_offers: [],
}
// verify:coach-messages chooses the INPUT: rows added to the fake database before the app reads anything, and the
// switches on the profile row. The plan's own lifts are handed to the driver so it can log them; what is said is the app's.
const coachSeed = (window as unknown as { __coachSeed?: { rows?: Record<string, Record<string, unknown>[]>; switches?: Record<string, unknown>; plan?: boolean } }).__coachSeed
if (coachSeed) {
  for (const [table, rows] of Object.entries(coachSeed.rows ?? {})) {
    const held = (db as unknown as Record<string, unknown[]>)
    held[table] = [...(held[table] ?? []), ...rows]
  }
  Object.assign(db.fitness_profiles[0] as Record<string, unknown>, { notification_switches: coachSeed.switches ?? {} })
  for (const t of ['coach_moment_log', 'coach_moment_facts', 'coach_notifications_sent']) (db as unknown as Record<string, unknown[]>)[t] ??= []
}
;(window as unknown as { __coachWeek: number }).__coachWeek = Math.floor((anchorNowMs() - Date.parse(profile.created_at)) / (7 * 86400000)) + 1
;(window as unknown as { __coachPlan: unknown }).__coachPlan = (mesocycle[Math.floor((anchorNowMs() - Date.parse(profile.created_at)) / (7 * 86400000))] ?? mesocycle[0]).days.map(d => ({ day: d.day, focus: d.focus, exercises: d.exercises.map(e => ({ name: e.name, id: getExerciseId(e.name), sets: e.sets, reps: e.reps, kg: e.suggested_load_kg ?? null, tier: e.tier ?? null })) }))
setSupabaseClient(makeFakeSupabase(db) as never)
// The driver reads rows back to prove the nudge REACHED the database rather
// than only React state — a message that exists in neither survives a reload
// nor lights the chat button.
;(window as never as Record<string, unknown>).__fakeDb = db

const noop = () => {}

// ?dock=1 — A TIMER RUNNING, so the real BottomDock is up while the chat is
// open. The dock was reported covering the composer from a real gym session;
// the full-page chat (design 2a) stacks the whole screen on top of it, and
// this is what lets a driver measure that rather than assume it.
const DOCK = new URLSearchParams(location.search).get('dock') === '1'
function StartATimer() {
  const timers = useTimers()
  useEffect(() => { timers.setMode('stopwatch'); timers.start() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}

// ?kit=1 — THE KIT LIST (Ashley, 9 Oct 2026). The coach is handed the app's
// own controller (kit-change.ts makeKitController) over this page's plan and
// fake database, and the profile is derived from the remembered facts with
// the app's own functions — App's two lines, reproduced, nothing else.
const KIT = new URLSearchParams(location.search).get('kit') === '1'
// ?kindtoday=1 — "let's do a cardio workout today" (Ashley, 19 Oct 2026). The plan
// the chat writes is held here as App holds it, so the driver can read what today
// became; and the app's OWN trial is exposed, so the driver can compare the card
// with what the day menu would build (parity by construction, read off both).
const KINDTODAY = FREEDOM || new URLSearchParams(location.search).get('kindtoday') === '1'
// ITEM 1's four coach routes (28 Nov 2026): the real controllers and App-shaped saves, recorded on window so the driver
// can read what Apply and Undo actually wrote. INPUT only: the cards are the planners' own.
const ROUTES = new URLSearchParams(location.search).get('routes') === '1'
// ?pause=1: the plan pause is wired as App wires it (handlePlanPause), recorded rather than saved, so the chat's pause
// card can be offered (without it the card refuses "not switched on yet").
const PAUSE = new URLSearchParams(location.search).get('pause') === '1'
type RouteRec = { macroSplit: Record<string, unknown>[]; elsewhere: unknown }
const routeRec = (): RouteRec => { const w = window as unknown as { __routes?: RouteRec }; return (w.__routes ??= { macroSplit: [], elsewhere: null }) }
let elsewhereLive: unknown = null
const routesElsewhere = makeMealsElsewhereController({
  read: () => elsewhereLive,
  // THE APP'S OWN SAVE against the fake store, read three ways as App reads it ('saved', 'not-yet', or a throw read as
  // 'failed'; D's controller says each in its own words), and the live answer follows only what saved.
  save: async next => {
    const result = await saveMealsElsewhere(PROFILE_ID, next).catch(() => 'failed' as const)
    if (result === 'saved') { elsewhereLive = next; routeRec().elsewhere = next }
    return result
  },
})
// ?reschedule=1 — HER TRAINING DAYS CHANGED FROM WEEK 2 (27 Oct 2026, verify:workout-scenarios-chat). Every session
// from week 2 on sits one weekday later than in week 1, the shape a "Monday, Wednesday, Friday instead" rebuild
// leaves: the weeks it rewrote differ from week 1, which App still hands the chat as `exercisePlan`. INPUT only: the
// days a stored plan would hold. Which weekdays train in each, for the driver to pick its days from.
const RESCHEDULE = new URLSearchParams(location.search).get('reschedule') === '1'
const rescheduledMeso = mesocycle.map(w => w.week_number < 2 ? w : {
  ...w,
  days: w.days.map(d => ({ ...d, day: DAYS[(DAYS.indexOf(d.day) + 1) % 7] })),
})
;(window as unknown as Record<string, unknown>).__reschedule = RESCHEDULE ? {
  week1: mesocycle[0].days.filter(d => d.exercises.length > 0).map(d => d.day),
  week2: rescheduledMeso[1].days.filter(d => d.exercises.length > 0).map(d => d.day),
} : null

function Harness() {
  const [tick, setTick] = useState(0)
  const [chatAttention, setChatAttention] = useState(false)
  const readKitFacts = () => ((db.user_facts ?? []) as unknown as UserFactRow[]).filter(f => f.status === 'active')
  const [kitFacts, setKitFacts] = useState<UserFactRow[]>(readKitFacts)
  const [kitMeso, setKitMeso] = useState(mesocycle)
  const [kindMeso, setKindMeso] = useState(mesocycle)
  useEffect(() => {
    if (!KINDTODAY) return
    const w = window as unknown as Record<string, unknown>
    const weekNumber = getActiveMesocycleWeek(profile.created_at as string, anchorDate(), mesocycle.length)
    const dayName = DAYS[todayIdx]
    w.__todayNames = () => kindMeso.find(x => x.week_number === weekNumber)?.days.find(d => d.day === dayName)?.exercises.map(e => e.name) ?? []
    w.__todayFocus2 = () => kindMeso.find(x => x.week_number === weekNumber)?.days.find(d => d.day === dayName)?.focus ?? null
    // Another day's row in this plan week, or null when the week has no row for it (a rest day): what a later-day card writes.
    w.__dayRow = (day: string) => { const d = kindMeso.find(x => x.week_number === weekNumber)?.days.find(x => x.day === day); return d ? { names: d.exercises.map(e => e.name), focus: d.focus ?? null } : null }
    w.__kindPlan = async (kind: SessionKind, moves: string[]) => {
      const r = await planSessionKindToday({ mesocycle, profile, weekNumber, dayName, kind, moves, exclusions: [], loggedSets: 0 })
      return r.ok ? r.offer.session.map(e => e.name) : r.refusal
    }
  })
  // ?routes=1: what App does with a profile write (setProfile), so the coach's Undo reads the profile the card left.
  const [routePatch, setRoutePatch] = useState<Partial<UserProfile>>({})
  // The driver's hands for "it changed since" (a split moved on Nutrition, a day put back on the plan): input only.
  useEffect(() => { if (ROUTES) Object.assign(window, { __setRoutePatch: setRoutePatch, __freestyle: mealDays.freestyle }) })
  const kitProfile = KIT ? profileWithKit(profile, compileKitStatements(kitFacts)) : ROUTES ? { ...profile, ...routePatch } as UserProfile : profile
  const kitController = KIT ? makeKitController({
    profile: kitProfile, mesocycle: kitMeso, planCreatedAt: profile.created_at, exclusions: [],
    onFile: kitFactsIn(kitFacts).map(k => ({ id: k.fact.id, statement: k.statement })),
    onSaved: result => { setKitMeso(result.mesocycle); setKitFacts(readKitFacts()) },
  }) : null
  useEffect(() => {
    if (!KIT) return
    const w = window as unknown as Record<string, unknown>
    // What the coach's confirm WROTE, and what the plan now holds from today:
    // the measurement, read off the app's catalogue and calendar.
    w.__kitRows = () => ((db.user_facts ?? []) as Record<string, unknown>[]).filter(f => f.kind === 'hard_constraint' && f.constraint_kind === 'equipment').map(f => ({ status: f.status, polarity: f.polarity, refs: f.resolved_refs, source: f.source }))
    const ahead = new Set(planDaysInWindow(kitMeso, { planCreatedAt: profile.created_at, today: isoOf(anchorDate()), moves: [] }).map(r => `${r.weekNumber}|${r.dayName}`))
    w.__needsFromToday = (eqs: string[]) => [...new Set(kitMeso.flatMap(wk => wk.days.filter(d => ahead.has(`${wk.week_number}|${d.day}`)).flatMap(d => d.exercises
      .filter(e => { const x = EXERCISE_DATABASE.find(c => c.name === e.name); return !!x && (x.equipment_alternatives ? x.equipment.every(q => eqs.includes(q)) : x.equipment.some(q => eqs.includes(q))) })
      .map(e => e.name))))]
    w.__kitSaid = kitProfile.kit_statements ?? []
  })
  // App.tsx holds [] for both of these until its plan read resolves. In every
  // mode but ?seed=opener the harness skips that window entirely, which is
  // why the opener has never been driven here.
  const [planArrived, setPlanArrived] = useState(!OPENER)
  useEffect(() => {
    // The driver reads this rather than trusting a wall-clock sample: whether
    // the plan had arrived when a sentence rendered is the actual question,
    // and bundle parse time moves first paint around by hundreds of ms.
    ;(window as unknown as Record<string, unknown>).__planArrived = planArrived
    if (planArrived) return
    const t = setTimeout(() => setPlanArrived(true), PLAN_DELAY_MS)
    return () => clearTimeout(t)
  }, [planArrived])
  const livePlan = planArrived ? mesocycle[0].days : []
  const liveMeso = planArrived ? mesocycle : []
  // ?topup=1: the pools the app reads back, re-read after a top-up lands, so
  // what is "short" is always the app's own answer and never a fixture's.
  const [pools, setPools] = useState<Partial<Record<string, PoolOption[]>>>({})
  const reloadPools = async () => setPools(await getPools(PROFILE_ID) as never)
  useEffect(() => { if (TOPUP || DAYMOVE) void reloadPools() }, [])
  // ?daymove=1: today's saved picks as App holds them, and the app's own hook.
  const [dayMovePicks, setDayMovePicks] = useState<Record<string, string>>({})
  const dayMoveShape = useMemo(() => ({ mealsPerDay: 3, includeSnacks: false, batchCooking: true }), [])
  const dayMoveRotation = useMemo(
    () => (DAYMOVE && macros && Object.keys(pools).length > 0 ? buildRotation(pools as never, macros, [], dayMoveShape) : null),
    [pools, dayMoveShape],
  )
  const mealDays = useMealDays({
    profileId: DAYMOVE ? PROFILE_ID : undefined, today: isoOf(anchorDate()), rotation: dayMoveRotation, pools: pools as never,
    targets: DAYMOVE ? macros : null, softLikedFoods: [],
    todaysPins: pinsFromPicks(dayMovePicks as never, pools as never), mealShape: dayMoveShape,
    showTodaysPick: (slot, name) => setDayMovePicks(prev => { const next = { ...prev }; if (name) next[slot] = name; else delete next[slot]; return next }),
    // What App.tsx gives the hook for a swap of two DIFFERENT meals.
    reloadPools: DAYMOVE ? reloadPools : undefined,
    dietaryPreferences: profile.dietary_preferences,
    dislikedFoods: () => [],
  })
  // The saved picks, on every page of this harness (verify:live-test-nov14 reads a meal added for every day of the week).
  useEffect(() => { (window as unknown as Record<string, unknown>).__mealPicks = () => db.meal_plan_picks }, [])
  useEffect(() => {
    if (!DAYMOVE) return
    const w = window as unknown as Record<string, unknown>
    w.__mealPicks = () => db.meal_plan_picks
    w.__applyPick = mealDays.applyPick
    // The week as the app serves it, by date: the names the driver asserts on.
    w.__weekMeals = () => {
      const out: Record<string, Record<string, string>> = {}
      const t = mealDays.today
      if (t) out[t.date] = Object.fromEntries(Object.entries(t.day.chosen).map(([s, o]) => [s, (o as PoolOption).name]))
      for (const d of mealDays.upcoming) out[d.date] = d.meals as Record<string, string>
      return Object.keys(out).length === 7 ? out : {}
    }
    // Today's meals by kcal, as the app serves them: what the coach's question must quote (moving calories, 20 Oct).
    w.__todayKcal = () => Object.fromEntries(Object.entries(mealDays.today?.day.chosen ?? {}).map(([s, o]) => [s, Math.round((o as PoolOption).macros.calories)]))
  })
  const topUpSlots = macros ? Object.keys(computeSlotBudgets(macros, 3, false)) : []
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__topUpPlan = () => (macros ? JSON.parse(JSON.stringify(topUpPlan(pools as never, topUpSlots as never, macros))) : null)
  }, [pools])
  useEffect(() => {
    ;(window as unknown as Record<string, unknown>).__libraryNames = MEAL_LIBRARY.map(d => d.name)
    ;(window as unknown as Record<string, unknown>).__topUpPools = () => Object.fromEntries(Object.entries(pools).map(([k, v]) => [k, (v ?? []).length]))
  }, [pools])
  return (
    <AppearanceProvider>
    <ActiveSessionProvider profileId={PROFILE_ID} planCreatedAt={profile.created_at} totalWeeks={mesocycle.length} refreshToken={0}>
    <TimersProvider profileId={PROFILE_ID}>
    <BottomDockHeightProvider>
      {/* VERBATIM from App.tsx: the outer shell and <main>. */}
      <div className="min-h-screen bg-background">
        <main className="max-w-6xl mx-auto px-4 space-y-6" style={{ paddingTop: 'calc(3rem + env(safe-area-inset-top))', paddingBottom: 'calc(7rem + 0px)' }}>
          <div className="space-y-6">
            <Suspense fallback={<div>Loading the coach…</div>}>
            <ChatAssistant
              onPlanPause={PAUSE ? async (pause: boolean) => { const w = window as unknown as { __planPause?: boolean[] }; w.__planPause = [...(w.__planPause ?? []), pause]; return null } : undefined}
              profile={kitProfile}
              activeAdaptations={KNEE_EASE ? [kneeEaseRow(PROFILE_ID) as never] : []}
              adaptationsKnown
              kitController={kitController}
              macros={macros}
              exercisePlan={livePlan}
              mesocycle={KIT ? kitMeso : KINDTODAY ? kindMeso : RESCHEDULE && planArrived ? rescheduledMeso : liveMeso}
              planCreatedAt={profile.created_at}
              mealPlan={mealPlan}
              exerciseExclusions={[]}
              latestWeightKg={80}
              onPlanUpdate={noop}
              // A plan whose weeks are all behind them (?started=120): App's restart, recorded for coach-answers.mjs.
              onRestartPlan={PLAN_OVER ? async () => { const w = window as unknown as { __restarted?: number }; w.__restarted = (w.__restarted ?? 0) + 1; return null } : undefined}
              onLogsUpdated={() => setTick(t => t + 1)}
              // As App does (bumpCoachData): the chat re-reads its week after a write of its own.
              dataVersion={FREEDOM ? tick : undefined}
              onWeightLogged={noop}
              onMesocycleUpdated={KINDTODAY ? setKindMeso : m => { (window as unknown as { __savedPlan?: unknown }).__savedPlan = m }}
              onProfileChanged={ROUTES ? (p: Partial<UserProfile>) => setRoutePatch(x => ({ ...x, ...p })) : noop}
              // What Profile's rebuild offer would be raised with (App's dialog is not on this page), recorded for chat-routes §7.
              onPlanInvalidated={ROUTES ? inv => { const w = window as unknown as { __invalidated?: string[] }; w.__invalidated = [...(w.__invalidated ?? []), inv.field] } : undefined}
              mealsElsewhere={ROUTES ? routesElsewhere : undefined}
              freestyle={ROUTES ? mealDays.freestyle : undefined}
              onMacroSplitChange={ROUTES ? async patch => { routeRec().macroSplit.push(patch as Record<string, unknown>); setRoutePatch(x => ({ ...x, ...patch })); return true } : undefined}
              // What a confirmed swap asked App to pick, recorded for a driver (chat-offer-replace.mjs §3); App's write itself
              // is not on this page.
              onMealSwapApplied={async (slot, name) => { const w = window as unknown as { __mealSwapsApplied?: { slot: string; name: string }[] }; w.__mealSwapsApplied = [...(w.__mealSwapsApplied ?? []), { slot, name }]; return true }}
              onFindMoreMealOptions={async () => ({ added: [] })}
              upcomingMeals={DAYMOVE ? mealDays.upcoming : undefined}
              onUpcomingMealPickApplied={DAYMOVE ? mealDays.applyPick : undefined}
              onMealOptionsChanged={DAYMOVE ? reloadPools : undefined}
              onMealDayMovePlan={DAYMOVE ? mealDays.dayMove.plan : undefined}
              onMealDayMoveConfirm={DAYMOVE ? mealDays.dayMove.confirm : undefined}
              onMealDayMoveUndo={DAYMOVE ? mealDays.dayMove.undo : undefined}
              onMealRebalance={DAYMOVE ? mealDays.dayMove.rebalance : undefined}
              onEatingOut={DAYMOVE ? mealDays.eatingOut : undefined}
              onMealKnockOn={mealDays.dayMove.knockOn}
              onMealKnockOnMove={mealDays.dayMove.knockOnMove}
              mealTopUp={TOPUP && macros ? { ...topUpPlan(pools as never, topUpSlots as never, macros), building: false } : null}
              onMealTopUpStart={TOPUP ? () => previewTopUpStart({ profileId: PROFILE_ID, today: isoOf(anchorDate()) }) : undefined}
              onMealTopUpConfirm={TOPUP && macros ? async (startTomorrow?: boolean) => {
                const r = await topUpMealPlan({
                  profileId: PROFILE_ID, today: isoOf(anchorDate()), needs: topUpPlan(pools as never, topUpSlots as never, macros).needs,
                  // As App.tsx: her sooner pick starts tomorrow and re-works the list's days through the app's own function.
                  startTomorrow,
                  refreshList: async () => refreshGroceryDays({
                    profileId: PROFILE_ID, mealPools: await getPools(PROFILE_ID) as never, targets: macros, softLikedFoods: [],
                    todaysPicks: {}, pinsByDate: {}, mealShape: { mealsPerDay: 3, includeSnacks: false }, today: isoOf(anchorDate()),
                  }),
                  generation: { targets: macros, dietaryPreferences: profile.dietary_preferences, mealsPerDay: 3, includeSnacks: false, ...(LIBRARY_OFF ? { library: false as const } : {}) },
                })
                if (r.added > 0) await reloadPools()
                return r
              } : undefined}
              memoryFacts={[]}
              memoryGoals={[]}
              memoryContextFacts={[]}
              onMemoryChanged={noop}
              groceryItems={[]}
              onAttentionChange={setChatAttention}
              chatVisible={!SEED_NUDGE}
              // The REAL menu, exactly as App.tsx hands it to the chat's header
              // (design 2a) — not a copy of the app's chrome.
              headerAction={<ProfileMenu onOpenProfile={noop} onReplayTour={noop} />}
            />
            </Suspense>
          </div>
        </main>
        {/* As in App.tsx: the dock is a sibling of <main>, before the tab bar. */}
        <BottomDock />
        {DOCK && <StartATimer />}
        {/* As App.tsx does: flat on the chat tab, raised on any other. */}
        <BottomTabBar activeTab={SEED_NUDGE ? 'dashboard' : 'chat'} onTabChange={noop} chatAttention={chatAttention && SEED_NUDGE} flatChatDisc={!SEED_NUDGE} />
      </div>
    </BottomDockHeightProvider>
    </TimersProvider>
    </ActiveSessionProvider>
    </AppearanceProvider>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><Harness /></StrictMode>)
