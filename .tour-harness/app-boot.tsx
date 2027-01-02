// ---------------------------------------------------------------------------
// THE WHOLE APP, FROM COLD — 31 Oct 2026, Ashley: "When I first open the app, it takes a few seconds to load ...
// make it load quicker, and not show that loading as soon as you open it."
//
// Every other harness page mounts ONE tab with its props handed in, so none of them has ever run App.tsx's own
// start: sign in, find the profile, read the plan, the meals and the weigh-ins, then Home's own reads. That start is
// exactly what she was looking at. This page boots the real <App/> (main.tsx's tree, minus the service worker)
// against the harness's fake database, and ?slow=N makes every database answer take N ms, the way a phone on 4G
// does. A driver can then time how long the loading screens stay up, and whether they show at all.
//
// THE FIXTURE CHOOSES INPUT ONLY: a profile row, the plan the app's own generator makes for it (stored through the
// app's own saveMesocycle), meal rows as the database holds them, and two weigh-ins. Nothing the app derives is
// written here.
//
// ?warm=1 — a RE-OPEN: the app has been opened on this phone before, so whatever it keeps on the phone between
// visits is there. Done by booting once with no delay, then reloading (the driver does the reload; this flag only
// says which visit the page is on, for the record).
// ---------------------------------------------------------------------------
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@/index.css'
import App from '@/App'
import { AppearanceProvider } from '@/hooks/useAppearance'
import { getAppearance, applyAppearance } from '@/lib/appearance-store'
import { AppErrorBoundary } from '@/components/AppErrorBoundary'
import { setSupabaseClient } from '@/lib/supabase'
import './fake-health'
import './fake-strap'
import { makeFakeSupabase, type Db } from './fake-supabase'
import { setDevClockOverride } from '@/lib/dev-clock'
import { generateMesocycle, setRandomSource } from '@/lib/exercise-plan'
import { fromSource } from '@/lib/plan-source'

// main.tsx's first line, so a saved theme is worn from the first frame here as on the phone (19 Dec 2026, verify:theme-screens).
applyAppearance(getAppearance())
import { toRow } from '@/lib/mesocycle-shape'
import { stampEngineVersion } from '@/lib/plan-version'
import { seededRngFromKey } from '@/lib/seeded-random'
import { computeMealMacros } from '@/lib/food-db'
import { computeTargets } from '@/lib/nutrition-targets'
import { ANCHOR_ISO, anchorNowMs, iso as isoOf } from './anchor.mjs'
import type { UserProfile } from '@/lib/types'
import { getExerciseEntry, getExerciseId } from '@/lib/exercise-db'
import { isExternallyLoaded } from '@/lib/load-prescription'

const PROFILE_ID = '00000000-0000-4000-8000-00000000b007'
const USER_ID = '00000000-0000-4000-8000-0000000000a1'
const OTHER_PERSON = sessionStorage.getItem('harness_user')
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
// ?plan-today: the plan began TODAY (an INPUT: when he finished setup), his live test of 14 Nov 2026, so the days of this
// Monday-to-Sunday week before it are before the plan. verify:live-test-nov14.
const PLAN_TODAY = new URLSearchParams(location.search).has('plan-today')
// ?plan-sunday: the plan was made last SUNDAY evening and is saved (an INPUT: when he finished setup, and the saved rows
// a returning phone reads), his 16 Nov 2026 calendar. verify:live-test-nov14 section D.
const PLAN_SUNDAY = new URLSearchParams(location.search).has('plan-sunday')
const sundayBefore = (() => { const d = new Date(anchorNowMs()); d.setDate(d.getDate() - d.getDay()); d.setHours(20, 0, 0, 0); return d })()
// ?plan-days-ago=N: the plan began N days ago (an INPUT, the pause driver's long-pause case); 9 when absent.
const PLAN_DAYS_AGO = new URLSearchParams(location.search).has('plan-days-ago') ? Number(new URLSearchParams(location.search).get('plan-days-ago')) : 9
// ?strength-week: the plan was started eight weeks earlier (an INPUT: when he began), so today falls in the SECOND week of
// its Maximal Strength block, where the squat's work is 4-6 and builds up in three rows (11 Dec 2026, the build-up by
// pattern and intensity). For verify:watch-sets and verify:warmups-one-tap, whose warm-up sections need three rows.
// MOVED A WEEK 12 Dec 2026 (B5h): the block's first week is a block start, where the main lift's build-up is the
// calibration ramp's two rungs (his 12 Dec "Go with the build-up in the session"), so it no longer had three.
const STRENGTH_WEEK = new URLSearchParams(location.search).has('strength-week')
const created = PLAN_SUNDAY ? sundayBefore.toISOString() : new Date(anchorNowMs() - (PLAN_TODAY ? 0 : PLAN_DAYS_AGO + (STRENGTH_WEEK ? 56 : 0)) * 86400000).toISOString()
const TRAIN_TODAY = new URLSearchParams(location.search).has('session-day')
// ?session-day=first: today is the week's FIRST training day, an upper-body one (the figure's push-day drawing).
const TRAIN_FIRST = new URLSearchParams(location.search).get('session-day') === 'first'
// ?cardio-day: he trains Sunday, Monday, Wednesday and Friday and asked for two cardio days a week (INPUTS: Profile's
// days and "Cardio days a week"); the generator then decides which days are cardio. verify:watch-workouts reads the
// plan beside a workout the watch recorded on such a day.
const CARDIO_DAY = new URLSearchParams(location.search).has('cardio-day')
// ?running-goal: he trains Sunday, Monday, Wednesday and Friday and has a 5 km goal (INPUTS: Profile's days and the
// running goal); the generator then makes some of those days easy walk-runs. &easy-ran-hard: he did today's session
// and its heart rate averaged 162, highest 174, an hour before the page's now (an INPUT: the cardio row as the app's own log writes it, under the
// session's own name, which is read off the plan the generator made). verify:heart-uses reads the coach's mention.
const RUNNING_GOAL = new URLSearchParams(location.search).has('running-goal')
const EASY_RAN_HARD = new URLSearchParams(location.search).has('easy-ran-hard')
// ?heart-history: six weeks of the same 30-minute easy jog at a falling heart rate, and resting heart rate at 58 for two
// weeks then 64, 65, 63 on the last three mornings (INPUTS: rows as the strap's fill and the watch's sync write them).
// verify:heart-uses reads Home's fitness line and the coach's recovery offer off them.
const HEART_HISTORY = new URLSearchParams(location.search).has('heart-history')
const heartDay = (ago: number) => isoOf(new Date(anchorNowMs() - ago * 86400000))
// The anchor's Wednesday is "Rest day · optional cardio" on this profile, a planned day with no lifting. ?no-cardio:
// she would rather avoid cardio (an INPUT), and the generator then leaves Wednesday a plain rest day with no plan
// entry (verify:home-day-named). ?weigh=79.55: yesterday's weigh-in (an INPUT), so a reading with two decimals
// reaches Home and Profile. Without them the page is unchanged.
const NO_CARDIO = new URLSearchParams(location.search).has('no-cardio')
const MEALS_A_DAY = Number(new URLSearchParams(location.search).get('meals')) || 3
// ?fresh: a phone that holds no plan (a first open, or after signing out), for verify:welcome. An INPUT: what the
// phone remembers, nothing about what the app shows.
const FRESH_PHONE = new URLSearchParams(location.search).has('fresh')
// &anchor-new: a person who signs up on this page lives on the page's fixed today too (an INPUT: the clock of the
// profile setup makes, which has no id until the row is written). The page owns the clock (test:harness-clock), so the
// new id's clock is set here, as the row is made. audit:beta-walk.
if (FRESH_PHONE && new URLSearchParams(location.search).has('anchor-new')) {
  ;(window as unknown as { __rowPatch?: Record<string, (row: Record<string, unknown>) => Record<string, unknown>> }).__rowPatch = {
    fitness_profiles: raw => { const id = String(raw.id ?? crypto.randomUUID()); setDevClockOverride(id, ANCHOR_ISO); return { id } },
  }
}
const NO_SNACKS = new URLSearchParams(location.search).has('no-snacks')
const WEIGH = Number(new URLSearchParams(location.search).get('weigh')) || 80
// ?setup-typo: he signed up TODAY and setup kept 187 kg (his live report, 14 Nov 2026). INPUTS only: the weight on the
// profile, the sign-up weigh-in, and the sign-up target row as the app writes it at sign-up (anchorTargetsAtSignUp:
// the targets computeTargets gives for the profile, anchored at its weight). verify:setup-weight-correction.
const WEIGH_HISTORY = new URLSearchParams(location.search).has('weigh-history')
/** Seeded by date, never random: the same rows every run. Skips every fifth day; day 40 back is the 9 kg-off reading. */
function weighHistory() {
  const rows: { id: string; profile_id: string; date: string; weight_kg: number }[] = []
  for (let back = 125; back >= 0; back--) {
    if (back % 5 === 3) continue
    const wobble = [0.3, -0.2, 0.1, -0.4, 0.2, 0, -0.1][back % 7]
    const kg = back === 40 ? 93 : Math.round((80 + back * 0.043 + wobble) * 10) / 10
    rows.push({ id: `w${back}`, profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - back * 86400000)), weight_kg: kg })
  }
  return rows
}
const SETUP_TYPO = new URLSearchParams(location.search).has('setup-typo')
// ?knee-injury: a knee on the injuries list (an INPUT), so Profile's Injuries & health sheet has one ticked, for
// verify:tester-shot-mask (the report picture must leave that sheet out).
const KNEE_INJURY = new URLSearchParams(location.search).has('knee-injury')
const DUE_DATE = new URLSearchParams(location.search).get('due')
const PAUSED_DAYS_AGO = new URLSearchParams(location.search).has('paused-days-ago') ? Number(new URLSearchParams(location.search).get('paused-days-ago')) : null

// ?clear-storage: a phone with nothing kept from an earlier visit, wiped HERE, before anything of the app's runs, so a
// page the driver just left cannot write into it afterwards.
if (new URLSearchParams(location.search).has('clear-storage')) { try { localStorage.clear() } catch { /* none */ } }
// ?second-phone: the same account on a phone that holds nothing of its own, only what the server kept (an INPUT; ?persist).
if (new URLSearchParams(location.search).has('second-phone')) for (const k of Object.keys(localStorage)) if (!k.startsWith('harness_')) localStorage.removeItem(k)
// ?drop-boot: the copy of the app kept on the phone is gone, removed HERE before the app runs (an INPUT). Removed from the
// page before instead, the page still open could write it back on its way out (verify:app-boot, 3 runs in 14, 4 Dec 2026).
if (new URLSearchParams(location.search).has('drop-boot')) { try { localStorage.removeItem('fitplan_boot_v1') } catch { /* none */ } }
setDevClockOverride(PROFILE_ID, ANCHOR_ISO)
// ?clock-runs (22 Dec 2026, verify:rest-bar): the anchor's noon, RUNNING, so a rest counts down and ends as it does on a
// phone. The page's own Date is the anchor plus the time since it loaded; `__clockAhead(seconds)` moves it on.
if (new URLSearchParams(location.search).has('clock-runs')) {
  const RealDate = Date
  const startedAt = Date.now()
  const noon = new RealDate(`${ANCHOR_ISO}T12:00:00`).getTime()
  // Kept with the phone, so a reload carries on from the same moment.
  let ahead = Number(localStorage.getItem('harness_clock_ahead')) || 0
  class RunningDate extends RealDate {
    constructor(...args: unknown[]) { super(...((args.length ? args : [noon + (RealDate.now() - startedAt) + ahead]) as [number])) }
    static now() { return noon + (RealDate.now() - startedAt) + ahead }
  }
  globalThis.Date = RunningDate as unknown as DateConstructor
  setDevClockOverride(PROFILE_ID, null)
  ;(window as unknown as { __clockAhead: (s: number) => void }).__clockAhead = (s: number) => { ahead += s * 1000 }
  ;(window as unknown as { __now: () => number }).__now = () => noon + (RealDate.now() - startedAt) + ahead
  window.addEventListener('pagehide', () => localStorage.setItem('harness_clock_ahead', String(ahead + (RealDate.now() - startedAt))))
}
// THE PAGE OWNS THE CLOCK (test:harness-clock): a driver that must see the NEXT MORNING without a reload (the app
// re-opened, verify:coach-reopen) asks the page to move it, and reads the day it stands on from the page.
;(window as unknown as { __harnessToday: string; __nextMorning: (time: string) => string }).__harnessToday = ANCHOR_ISO
;(window as unknown as { __nextMorning: (time: string) => string }).__nextMorning = (time: string) => {
  const [y, m, d] = ANCHOR_ISO.split('-').map(Number)
  const next = isoOf(new Date(y, m - 1, d + 1, 12))
  setDevClockOverride(PROFILE_ID, next, time)
  return next
}
// A WALKER LIVES THROUGH WEEKS (QA walk, 11 Dec 2026): it asks the page to stand on any day, without a reload (the
// database lives in the page). The page still owns the clock; the driver names the day.
;(window as unknown as { __setToday: (iso: string, time?: string) => string }).__setToday = (iso: string, time?: string) => {
  setDevClockOverride(PROFILE_ID, iso, time)
  return iso
}
// ?chat-stale-offer: a LONGER conversation from yesterday (24 messages, more than the chat's first page of 20, so the
// phone's own copy is what shows) in which an offer of the coach's was left untapped (an INPUT: he tapped neither
// Apply nor Not now). The phone keeps that card as it last drew it, as every phone does.
const STALE_OFFER = new URLSearchParams(location.search).has('chat-stale-offer')
const staleChat = STALE_OFFER ? Array.from({ length: 24 }, (_, i) => {
  const at = new Date(anchorNowMs() - 26 * 3600000 + i * 60000).toISOString()
  const coach = i % 2 === 1
  return { id: `s${i}`, profile_id: '00000000-0000-4000-8000-00000000b007', role: coach ? 'assistant' : 'user', content: coach ? `Coach reply ${i}.` : `Question ${i}?`, status: 'complete', action_data: null, created_at: at }
}) : []
if (STALE_OFFER) {
  const yesterday = new Date(anchorNowMs() - 26 * 3600000 + 6 * 60000)
  const cached = staleChat.map(r => ({ id: r.id, role: r.role, content: r.content, status: r.status, created_at: r.created_at,
    ...(r.id === 's5' ? { pendingAction: { id: 'pa-stale', kind: 'swap_exercise', status: 'pending', diff: { rows: [], lead: 'Swap it for Leg Press?' }, expiresAt: new Date(yesterday.getTime() + 10 * 60000).toISOString() } } : {}) }))
  try { localStorage.setItem('chat_history_cache_00000000-0000-4000-8000-00000000b007', JSON.stringify(cached)) } catch { /* none */ }
}
try {
  // Returning, not new: this phone already knows whose profile it holds, and has seen the tour.
  if (!FRESH_PHONE && !OTHER_PERSON) localStorage.setItem('fitplan_profile_id', PROFILE_ID)
  localStorage.setItem(`fitplan_tour_v1:${PROFILE_ID}`, 'done')
  localStorage.setItem('fitplan_last_tab', 'dashboard')
} catch { /* a page without storage boots as a new phone, which a driver will see */ }
// ?own-hotel / ?own-circuit: a saved workout of his put on today, as the chat's Apply writes it (INPUTS, WA1;
// verify:watch-own): the hotel workout's moves, or a designed circuit with its shape.
{
  const q = new URLSearchParams(location.search)
  const day = isoOf(new Date(anchorNowMs()))
  const plans = [
    ...(q.has('own-hotel') ? [{ id: 'plan-hotel', name: 'Hotel workout', onDates: [day], updatedAt: ANCHOR_ISO, items: [
      { kind: 'cardio', key: 'c0', activity: 'Warm-up: march, arm circles, leg swings', minutes: '4' },
      { kind: 'lift', key: 'l1', name: 'Push-Ups', exerciseId: getExerciseId('Push-Ups'), sets: 3, reps: '10-12', weight: '', restSeconds: 60 },
      { kind: 'lift', key: 'l2', name: 'Dumbbell Bench Press', exerciseId: getExerciseId('Dumbbell Bench Press'), sets: 3, reps: '8', weight: '20', restSeconds: 90 },
      { kind: 'lift', key: 'l3', name: 'Band Pull-Aparts', exerciseId: getExerciseId('Band Pull-Aparts'), sets: 2, reps: '15', weight: '', restSeconds: 45 },
    ] }] : []),
    ...(q.has('own-circuit') ? [{ id: 'plan-circ', name: '20-minute circuit', onDates: [day], updatedAt: ANCHOR_ISO,
      circuit: { stations: 4, rounds: 3, workSeconds: 40, restSeconds: 20 }, items: [
        { kind: 'cardio', key: 'c0', activity: 'Warm-up: march, arm circles, leg swings', minutes: '5' },
        { kind: 'lift', key: 'l1', name: 'Push-Ups', exerciseId: getExerciseId('Push-Ups'), sets: 3, reps: '40s', weight: '', restSeconds: 20 },
        // All four of its moves, as the designer saves them (22 Dec 2026: it held one of the four, which no plan does).
        ...['Split Squat (Bodyweight)', 'Plank', 'Towel Row'].map((name, k) => ({ kind: 'lift', key: `l${k + 2}`, name, exerciseId: getExerciseId(name), sets: 3, reps: '40s', weight: '', restSeconds: 20 })),
      ] }] : []),
  ]
  if (plans.length) try { localStorage.setItem(`fitplan_own_plans_v1:${PROFILE_ID}`, JSON.stringify(plans)) } catch { /* none */ }
}

// THE QA WALKER'S PEOPLE (11 Dec 2026): setup answers only, each a person a real coach would meet.
const PERSONA = new URLSearchParams(location.search).get('persona')
const PERSONAS: Record<string, Record<string, unknown>> = {
  // Someone who said they enjoy HIIT, and circuits: the generator writes an EMOM and a circuit after lifting (verify:circuit-day).
  'enjoys-hiit': { fitness_goal: 'conditioning', conditioning_preference: 'love', enjoyed_training: ['hiit'] },
  'enjoys-circuits': { fitness_goal: 'conditioning', conditioning_preference: 'love', enjoyed_training: ['circuits'] },
  'home-beginner': { display_name: 'Jo', gender: 'female', age: 34, weight_kg: 68, height_cm: 165, training_experience: 'beginner',
    equipment_access: 'home_gym', training_style: 'hybrid', fitness_goal: 'fat_loss', session_duration_preference: '30-45' },
  'older-novice': { display_name: 'Pat', gender: 'male', age: 64, weight_kg: 84, height_cm: 175, training_experience: 'novice',
    equipment_access: 'full_gym', fitness_goal: 'functional', session_duration_preference: '45-60' },
  'pregnant': { display_name: 'Mia', gender: 'female', age: 31, weight_kg: 66, height_cm: 168, training_experience: 'intermediate',
    equipment_access: 'full_gym', fitness_goal: 'functional', health_conditions: ['pregnancy'], session_duration_preference: '45-60' },
  // A novice whose third day (today, the anchor's Wednesday) holds an assisted pull-up. &assisted-short: last week he got
  // 3, 2 and 1 reps on it and tapped Too hard (an INPUT; verify:weights-truth reads the help today's card then gives).
  'assisted': { display_name: 'Ben', training_experience: 'novice', training_days: DAYS.map((day, i) => ({ day, available: [1, 2, 3, 5].includes(i) })) },
  'short': { display_name: 'Ravi', gender: 'male', age: 41, weight_kg: 77, height_cm: 180, training_experience: 'intermediate',
    equipment_access: 'full_gym', fitness_goal: 'hypertrophy', session_duration_preference: '20-30' },
}
const profileRow = {
  id: PROFILE_ID, owner_id: USER_ID, display_name: 'Sam',
  // What the database fills: health_conditions is NOT NULL DEFAULT '{}' (a persona may set its own below).
  health_conditions: [] as string[],
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  // ?meals=2 and ?no-snacks are INPUTS (what Profile's "Meals a day" and "Snacks" hold), for verify:meal-shape-rows:
  // the stored dishes below still cover lunch and the snack, which is exactly the state after he changes either.
  fitness_goal: 'hypertrophy', preferred_time: 'morning', meals_per_day: MEALS_A_DAY, include_snacks: !NO_SNACKS,
  equipment_access: 'full_gym', injuries: [], training_style: 'hybrid', training_experience: 'intermediate',
  session_duration_preference: '45-60', workout_split_preference: 'upper_lower',
  // ?session-day makes the anchor's Wednesday a training day (an INPUT: which days she trains), for a driver that
  // needs a session today on the whole app (verify:live-set-count). Without it the page is exactly as before.
  training_days: DAYS.map((day, i) => ({ day, available: (RUNNING_GOAL ? [0, 1, 3, 5] : CARDIO_DAY ? [0, 1, 3, 5] : TRAIN_TODAY ? (TRAIN_FIRST ? [3, 4, 5, 6] : [1, 3, 4, 5]) : [1, 2, 4, 5]).includes(i) })),
  ...(RUNNING_GOAL ? { running_goal: '5k' } : {}),
  ...(CARDIO_DAY ? { cardio_days_per_week: 2 } : {}),
  weekly_schedule: {}, dietary_preferences: [], exercise_exclusions: [],
  // ?muay-thai: Muay Thai on Tuesday and Thursday evenings (an INPUT, Ashley's own sport), for the QA walker.
  // ?gp-held: he ticked chest pain yesterday and his GP has not cleared him (an INPUT; gp-hold.ts).
  ...(new URLSearchParams(location.search).has('gp-held') ? { health_symptoms: ['chest_pain'], health_symptoms_on: '2026-09-15', health_symptoms_at: '2026-09-15T08:00:00.000Z', gp_walks_since: '2026-09-15' } : {}),
  concurrent_activities: new URLSearchParams(location.search).has('muay-thai')
    ? [{ name: 'Muay Thai', intensity: 0.8, days: ['Tuesday', 'Thursday'], movement_demands: ['striking', 'conditioning'], timeOfDay: 'evening' }]
    : [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate',
  conditioning_preference: NO_CARDIO ? 'avoid' : 'tolerate', created_at: created,
  // Already asked when he trains: the one-off time question is verify:coach-messages' subject, not these drivers'.
  notification_switches: { training_time_asked_at: isoOf(new Date(anchorNowMs() - 30 * 86400000)) },
  bmr: 1800, tdee: 2500, calorie_target: 2700, protein_g: 160, carbs_g: 320, fat_g: 80,
  ...(SETUP_TYPO ? { weight_kg: 187 } : {}),
  ...(KNEE_INJURY ? { injuries: ['knee'] } : {}),
  // ?paused-days-ago=N: he paused his plan N days ago and has not resumed (an INPUT: the date the pause began), for
  // verify:pause-resume.
  ...(PAUSED_DAYS_AGO != null ? { plan_paused_since: isoOf(new Date(anchorNowMs() - PAUSED_DAYS_AGO * 86400000)) } : {}),
  // ?due=YYYY-MM-DD: her due date as saved (an INPUT, with ?persona=pregnant), for verify:due-date-rebuild.
  ...(DUE_DATE ? { due_date: DUE_DATE } : {}),
  // ?goal=: his stated goal (an INPUT), for a driver whose subject a goal decides: a functional week keeps its carry and
  // core superset, which a hypertrophy week trades for upper work (the QA walker's Q2, 11 Dec 2026).
  ...(new URLSearchParams(location.search).get('goal') ? { fitness_goal: new URLSearchParams(location.search).get('goal') } : {}),
  // ?persona=: the QA walker's people (INPUTS only: who they are and what they answered at setup), 11 Dec 2026.
  ...(PERSONA ? PERSONAS[PERSONA] ?? {} : {}),
}

// The plan the app's own generator makes for this profile, seeded so a re-run is comparable.
setRandomSource(seededRngFromKey('app-boot'))
// &sheet=1 (2 Jan 2027, verify:rest-day-in-plan): made off the session sheets, whose fat-loss week holds its easy cardio as part of the plan.
const weeks = new URLSearchParams(location.search).has('sheet') ? fromSource('blueprint', () => generateMesocycle(profileRow as unknown as UserProfile)) : generateMesocycle(profileRow as unknown as UserProfile)

// ?testing-day-unfinished: last week was the plan's testing week, and on its Thursday he lifted the day's first loaded
// lift 20 kg over the printed guess and never tapped Finish (INPUTS: the date, the lift by its place in that day, what
// he lifted; a session row left open, as the six-hour window leaves one). The app decides what next week then reads.
// &testing-day-used: those sets were already used once and the weight was brought down afterwards (an INPUT: the plan
// as an earlier anchor and a later correction left it, the stamp on week 1's slot and later weeks at the lower number).
const UNFINISHED_TESTING = new URLSearchParams(location.search).has('testing-day-unfinished')
const testingThursday = isoOf(new Date(new Date(created).getTime() + 3 * 86400000))
const testingLift = (() => {
  const d = weeks[0]?.days.find(x => x.day === 'Thursday')
  const i = d ? d.exercises.findIndex(e => e.suggested_load_kg != null && !!getExerciseEntry(e.name) && isExternallyLoaded(getExerciseEntry(e.name)!)) : -1
  // REPS FOR NEXT WEEK'S RANGE (24 Nov 2026): the testing week reads a set against the reps of the week it sets, so a
  // set that is to carry its weight across is done for the top of week 2's range (8 reps into a 10-12 week is worked
  // down through the reps, test:testing-week-both-ways). An INPUT: how many reps he did.
  const nextReps = weeks[1]?.days.find(x => x.day === 'Thursday')?.exercises[i]?.reps ?? d?.exercises[i]?.reps ?? ''
  const reps = Math.max(8, ...(String(nextReps).match(/\d+/g)?.map(Number) ?? []))
  return d && i >= 0 ? { index: i, name: d.exercises[i].name, printedKg: d.exercises[i].suggested_load_kg!, reps } : null
})()
;(window as unknown as Record<string, unknown>).__testingLift = testingLift
if (new URLSearchParams(location.search).has('testing-day-used') && testingLift) {
  const d = weeks[0].days.find(x => x.day === 'Thursday')!
  d.exercises[testingLift.index] = { ...d.exercises[testingLift.index], calibration_anchored_kg: testingLift.printedKg + 20 }
}
// ?week-done: a session this week before today, trained and finished (INPUTS: the session row and its sets, on the
// first day this Monday-to-Sunday week before today that the plan trains). Device test 29 Nov 2026, B8: offline,
// and for a second on every cold start, Home read "0 of 5 sessions done". verify:app-boot reads the count.
const WEEK_DONE = new URLSearchParams(location.search).has('week-done')
const weekDoneDay = (() => {
  if (!WEEK_DONE) return null
  const now = new Date(anchorNowMs())
  for (let back = (now.getDay() + 6) % 7; back >= 1; back--) {
    const d = new Date(anchorNowMs() - back * 86400000)
    const dayName = DAYS[d.getDay()]
    const weekNo = Math.floor((d.getTime() - new Date(created).getTime()) / (7 * 86400000)) + 1
    const row = weeks.find(w => w.week_number === weekNo)?.days.find(x => x.day === dayName)
    const ex = row?.exercises.find(e => e.tier !== 'tier_0_primer')
    if (row && ex) return { date: isoOf(d), name: ex.name }
  }
  return null
})()
;(window as unknown as Record<string, unknown>).__weekDoneDay = weekDoneDay
const weekDoneSets = weekDoneDay ? [1, 2].map(n => ({
  id: `wd${n}`, user_id: PROFILE_ID, session_id: 'ws-weekdone', exercise_id: getExerciseId(weekDoneDay.name), exercise_name: weekDoneDay.name,
  set_number: n, weight_kg: 20, reps_completed: 8, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'kg', rpe: null,
  completed_at: `${weekDoneDay.date}T10:0${n}:00.000Z`, date: weekDoneDay.date,
})) : []
// ?seen-loaded — EVERY LOADED LIFT IN THE PLAN HAS BEEN DONE BEFORE (4 Dec 2026, the simulator's F8): a lift with no
// log now opens as a find-your-weight session (Set 2 his to choose). A driver about an ORDINARY session gives each loaded
// lift one earlier session, a week before today inside the plan (no break in training), 3 sets at its printed weight for
// the bottom of its range. INPUT only.
const SEEN_LOADED = new URLSearchParams(location.search).has('seen-loaded')
const seenLoadedSets = (() => {
  if (!SEEN_LOADED) return []
  // A WEEK BEFORE TODAY, INSIDE THE PLAN (the lead's review of e6b989f, S5): the day before the plan began sat 10 days
  // back, inside a break's 'hold' band, which now changes a never-logged lift's card. The same weekday last week (or
  // the plan's first day when the plan is younger), never today: a session done, no break in training.
  const todayMs = Date.parse(`${isoOf(new Date(anchorNowMs()))}T12:00:00Z`)
  const startMs = Date.parse(`${(created).slice(0, 10)}T12:00:00Z`)
  const whenMs = Math.max(todayMs - 7 * 86400000, startMs)
  const when = new Date(whenMs >= todayMs ? todayMs - 86400000 : whenMs)
  const firstLoad = new Map<string, { kg: number; reps: number }>()
  for (const w of weeks) for (const d of w.days) for (const e of d.exercises) {
    if ((e.suggested_load_kg ?? 0) > 0 && !firstLoad.has(e.name)) firstLoad.set(e.name, { kg: e.suggested_load_kg as number, reps: Number(String(e.reps).split('-')[0].replace(/[^0-9]/g, '')) || 8 })
  }
  return [...firstLoad].flatMap(([name, v], k) => [1, 2, 3].map(n => ({
    id: `seen${k}-${n}`, user_id: PROFILE_ID, session_id: 'ws-seen', exercise_id: getExerciseId(name), exercise_name: name,
    set_number: n, weight_kg: v.kg, reps_completed: v.reps, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'kg', rpe: null,
    completed_at: `${isoOf(when)}T10:0${n}:00.000Z`, date: isoOf(when),
  })))
})()
// THE WEEKS AHEAD FOLLOW HIS LOG (verify:reforecast-line, 19 Dec 2026): today's main lift logged 10 kg over the plan at
// the top of its range, three sets, the session NOT finished. Chosen as INPUT (what he lifted, today); what the plan does
// with it is the app's. Today must be a training day (session-day). `reforecast-log=light`: about two thirds of the plan's number instead.
const REFORECAST_TODAY = new URLSearchParams(location.search).has('reforecast-log')
const reforecastLift = (() => {
  if (!REFORECAST_TODAY) return null
  const now = new Date(anchorNowMs())
  const weekNo = Math.floor((now.getTime() - new Date(created).getTime()) / (7 * 86400000)) + 1
  const row = weeks.find(w => w.week_number === weekNo)?.days.find(x => x.day === DAYS[now.getDay()])
  const ex = row?.exercises.find(e => e.tier !== 'tier_0_primer' && (e.suggested_load_kg ?? 0) > 0 && !!getExerciseEntry(e.name) && isExternallyLoaded(getExerciseEntry(e.name)!))
  if (!row || !ex) return null
  const top = Math.max(...(String(ex.reps).match(/\d+/g)?.map(Number) ?? [8])), light = new URLSearchParams(location.search).get('reforecast-log') === 'light'
  const next = weeks.find(w => w.week_number === weekNo + 1)?.days.find(x => x.day === row.day)?.exercises.find(e => e.name === ex.name)
  return { name: ex.name, day: row.day, weekNumber: weekNo, printedKg: ex.suggested_load_kg as number, liftedKg: light ? Math.round((ex.suggested_load_kg as number) * 0.65 / 5) * 5 : (ex.suggested_load_kg as number) + 10, reps: top, nextWeekKg: next?.suggested_load_kg ?? null }
})()
;(window as unknown as Record<string, unknown>).__reforecastLift = reforecastLift
const reforecastSets = reforecastLift ? [1, 2, 3].map(n => ({
  id: `rf${n}`, user_id: PROFILE_ID, session_id: 'ws-reforecast', exercise_id: getExerciseId(reforecastLift.name), exercise_name: reforecastLift.name,
  set_number: n, weight_kg: reforecastLift.liftedKg, reps_completed: reforecastLift.reps, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'kg', rpe: null,
  completed_at: new Date(`${isoOf(new Date(anchorNowMs()))}T09:0${n}:00`).toISOString(), date: isoOf(new Date(anchorNowMs())),
})) : []
// ?pair-best: a dumbbell pair pressed at 22 a hand last week and 24 yesterday (an INPUT: what he lifted), so Home has a best
// that is a per-hand number, the longest its half-width tile holds. verify:weights-truth.
const pairBestSets = new URLSearchParams(location.search).has('pair-best') ? [[8, 22], [1, 24]].flatMap(([ago, kg]) => [1, 2, 3].map(n => ({
  id: `pb${ago}-${n}`, user_id: PROFILE_ID, session_id: `ws-pair-${ago}`, exercise_id: getExerciseId('Neutral-Grip Dumbbell Press'), exercise_name: 'Neutral-Grip Dumbbell Press',
  set_number: n, weight_kg: kg, reps_completed: 10, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', rpe: null,
  completed_at: `${isoOf(new Date(anchorNowMs() - ago * 86400000))}T10:0${n}:00.000Z`, date: isoOf(new Date(anchorNowMs() - ago * 86400000)),
}))) : []
const lastWeekToday = isoOf(new Date(anchorNowMs() - 7 * 86400000))
const assistedSets = new URLSearchParams(location.search).has('assisted-short') ? [3, 2, 1].map((reps, i) => ({
  id: `as${i}`, user_id: PROFILE_ID, session_id: 'ws-assisted', exercise_id: getExerciseId('Pull-Ups (Assisted)'), exercise_name: 'Pull-Ups (Assisted)',
  set_number: i + 1, weight_kg: 0, reps_completed: reps, is_bodyweight: true, is_warmup: false, drop_index: 0, unit: 'reps', rpe: i === 2 ? 10 : null,
  completed_at: `${lastWeekToday}T10:0${i}:00.000Z`, date: lastWeekToday,
})) : []
// ?past-logs=[{name, ago, sets: [[kg, reps], ...]}] (an INPUT, verify:weights-truth 5): what he lifted, days before today.
const PAST_LOGS = JSON.parse(new URLSearchParams(location.search).get('past-logs') ?? '[]') as { name: string; ago: number; sets: [number, number][] }[]
const pastOn = (ago: number) => isoOf(new Date(anchorNowMs() - ago * 86400000))
const pastSets = PAST_LOGS.flatMap((p, k) => p.sets.map(([kg, reps], i) => ({
  id: `past${k}-${i}`, user_id: PROFILE_ID, session_id: `ws-past${p.ago}`, exercise_id: getExerciseId(p.name), exercise_name: p.name,
  set_number: i + 1, weight_kg: kg, reps_completed: reps, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'reps', rpe: null,
  completed_at: `${pastOn(p.ago)}T10:0${i}:00.000Z`, date: pastOn(p.ago),
})))
const pastSessions = [...new Set(PAST_LOGS.map(p => p.ago))].map(ago => ({ id: `ws-past${ago}`, profile_id: PROFILE_ID, date: pastOn(ago), is_completed: true, felt: null, duration_minutes: 41 }))
const testingSets = UNFINISHED_TESTING && testingLift ? [1, 2, 3].map(n => ({
  id: `tw${n}`, user_id: PROFILE_ID, session_id: 'ws-testing', exercise_id: getExerciseId(testingLift.name), exercise_name: testingLift.name,
  set_number: n, weight_kg: testingLift.printedKg + 20, reps_completed: testingLift.reps, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'kg', rpe: null,
  completed_at: new Date(new Date(created).getTime() + 3 * 86400000 + 10 * 3600000 + n * 180000).toISOString(), date: testingThursday,
})) : []

const meal = (slot: string, idx: number, name: string, ingredients: { name: string; quantity: number; unit: string }[]) => {
  const m = computeMealMacros(ingredients)
  return {
    id: `pool-${slot}-${idx}`, profile_id: PROFILE_ID, slot, pool_index: idx, name, ingredients, tags: [], prep: '',
    macros: { kcal: Math.round(m.kcal), protein: Math.round(m.protein), carbs: Math.round(m.carbs), fat: Math.round(m.fat) },
  }
}

// ?plan-older: his plan was saved BEFORE the latest version of the app's programming (INPUTS: the rows as an older engine
// left them: a longer session's shape, no version stamp), for verify:plan-update. Every other stored plan here is one
// saved by today's version (an INPUT too: the stamp the rows carry), so no other driver is offered the update.
const PLAN_OLDER = new URLSearchParams(location.search).has('plan-older')
// ?testing-heavy (with ?plan-older): the older engine priced the TESTING WEEK half again heavier (an INPUT: the weights
// the rows carry, as a plan saved before the first-session fix printed them), for verify:plan-update's safety fix.
const TESTING_HEAVY = new URLSearchParams(location.search).has('testing-heavy')
const heavier = (e: { suggested_load_kg?: number | null; suggested_load?: string; per_set_load?: { set_number: number; load_kg: number; display: string }[] | null }) => {
  if (e.suggested_load_kg == null || e.suggested_load_kg <= 0) return e
  const kg = Math.round((e.suggested_load_kg * 1.5) / 2.5) * 2.5
  return { ...e, suggested_load_kg: kg, suggested_load: `~${kg}kg`, per_set_load: e.per_set_load ? e.per_set_load.map(p => ({ ...p, load_kg: kg, display: `~${kg}kg` })) : e.per_set_load }
}
const storedWeeks = PLAN_OLDER ? (() => {
  setRandomSource(seededRngFromKey('app-boot:older'))
  const older = generateMesocycle({ ...profileRow, session_duration_preference: '90+' } as unknown as UserProfile)
  return TESTING_HEAVY ? older.map(w => (w.isCalibrationWeek ? { ...w, days: w.days.map(d => ({ ...d, exercises: d.exercises.map(heavier) })) } : w)) : older
})() : stampEngineVersion(weeks, { liveWeek: 1 })

// ?block-half: five sessions trained in the plan's first four weeks (an INPUT: the days he trained), on its first five
// training days, so the block that just ended was about a third done. verify:smart-blocks, with ?plan-days-ago=30.
const BLOCK_HALF = new URLSearchParams(location.search).has('block-half')
const blockHalfSessions = BLOCK_HALF ? (() => {
  const out: { id: string; profile_id: string; date: string; is_completed: boolean; felt: null }[] = []
  for (let d = 0; d < 28 && out.length < 5; d++) {
    const when = new Date(new Date(created).getTime() + d * 86400000)
    if ([1, 2, 4, 5].includes(when.getDay())) out.push({ id: `ws-half-${d}`, profile_id: PROFILE_ID, date: isoOf(when), is_completed: true, felt: null })
  }
  return out
})() : []
// ...and the work in each (an INPUT: what he lifted). A session marked finished with no working set has never counted as
// trained on the strip or Home (classifyDay, Ashley's empty Thursday), and the block review now reads that same count.
const blockHalfSets = blockHalfSessions.map((s, i) => ({
  id: `half-set-${i}`, user_id: PROFILE_ID, session_id: s.id, exercise_id: getExerciseId('Dumbbell Rows'), exercise_name: 'Dumbbell Rows',
  set_number: 1, weight_kg: 20, reps_completed: 8, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'kg', rpe: null,
  completed_at: new Date(`${s.date}T10:00:00`).toISOString(), date: s.date,
}))

// ?run-down: four sessions trained in the last seven days, the last two rated 9 and 10 out of 10 (INPUTS: the days he
// trained and his own 1-10), so the readiness check-in has a sign to ask on and phase 1 has nothing to offer.
// verify:readiness, with ?session-day (today, the anchor's Wednesday, is a training day) and the default plan start.
const RUN_DOWN = new URLSearchParams(location.search).has('run-down')
// ?all-trained: the same four sessions, none rated (an INPUT): nothing looks off, so nothing is asked.
const ALL_TRAINED = new URLSearchParams(location.search).has('all-trained')
const runDownSessions = RUN_DOWN || ALL_TRAINED ? [7, 6, 5, 2].map(back => ({
  id: `ws-rd-${back}`, profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - back * 86400000)), is_completed: true, felt: null,
  effort: RUN_DOWN ? (back === 5 ? 9 : back === 2 ? 10 : null) : null,
})) : []
const runDownSets = runDownSessions.map((s, i) => ({
  id: `rd-set-${i}`, user_id: PROFILE_ID, session_id: s.id, exercise_id: getExerciseId('Dumbbell Rows'), exercise_name: 'Dumbbell Rows',
  set_number: 1, weight_kg: 20, reps_completed: 8, is_bodyweight: false, is_warmup: false, drop_index: 0, unit: 'kg', rpe: null,
  completed_at: new Date(`${s.date}T10:00:00`).toISOString(), date: s.date,
}))

const db: Db = {
  fitness_profiles: FRESH_PHONE ? [] : [profileRow],
  mesocycle_weeks: PLAN_SUNDAY ? storedWeeks.map(w => ({ ...toRow(PROFILE_ID, w), created_at: created })) : [], exercise_plans: [],
  meal_plan_slots: [
    meal('breakfast', 0, 'Porridge with berries', [{ name: 'dry oats', quantity: 90, unit: 'g' }, { name: 'whole milk', quantity: 300, unit: 'ml' }, { name: 'blueberries', quantity: 100, unit: 'g' }]),
    meal('lunch', 0, 'Chicken and rice', [{ name: 'raw chicken breast', quantity: 205, unit: 'g' }, { name: 'dry white rice', quantity: 90, unit: 'g' }]),
    meal('dinner', 0, 'Salmon and potatoes', [{ name: 'salmon', quantity: 170, unit: 'g' }, { name: 'raw potato', quantity: 350, unit: 'g' }]),
    meal('snack', 0, 'Yoghurt and banana', [{ name: 'greek yoghurt 0%', quantity: 170, unit: 'g' }, { name: 'banana', quantity: 120, unit: 'g' }]),
    // &deep-pool: two more dishes a meal (an INPUT: what his meal plan holds), so a swap between days, a meal out and a
    // day's search have real choices. QA walk Q2, 11 Dec 2026.
    ...(new URLSearchParams(location.search).has('deep-pool') ? [
      meal('breakfast', 1, 'Eggs on toast', [{ name: 'egg', quantity: 150, unit: 'g' }, { name: 'wholemeal bread', quantity: 100, unit: 'g' }, { name: 'butter', quantity: 10, unit: 'g' }]),
      meal('breakfast', 2, 'Yoghurt granola bowl', [{ name: 'greek yoghurt 0%', quantity: 250, unit: 'g' }, { name: 'granola', quantity: 70, unit: 'g' }, { name: 'raspberries', quantity: 100, unit: 'g' }]),
      meal('lunch', 1, 'Tuna pasta', [{ name: 'tuna canned in water', quantity: 140, unit: 'g' }, { name: 'pasta dry', quantity: 100, unit: 'g' }, { name: 'sweetcorn', quantity: 80, unit: 'g' }]),
      meal('lunch', 2, 'Turkey wrap', [{ name: 'turkey breast raw', quantity: 180, unit: 'g' }, { name: 'tortilla wrap', quantity: 120, unit: 'g' }, { name: 'spinach', quantity: 40, unit: 'g' }]),
      meal('dinner', 1, 'Beef chilli and rice', [{ name: 'beef mince 5% fat', quantity: 180, unit: 'g' }, { name: 'kidney beans canned', quantity: 100, unit: 'g' }, { name: 'white rice dry', quantity: 80, unit: 'g' }]),
      meal('dinner', 2, 'Cod with sweet potato', [{ name: 'cod raw', quantity: 220, unit: 'g' }, { name: 'sweet potato raw', quantity: 350, unit: 'g' }, { name: 'olive oil', quantity: 10, unit: 'g' }]),
      meal('snack', 1, 'Apple and peanut butter', [{ name: 'apple', quantity: 180, unit: 'g' }, { name: 'peanut butter', quantity: 25, unit: 'g' }]),
      meal('snack', 2, 'Protein shake', [{ name: 'whey protein powder', quantity: 30, unit: 'g' }, { name: 'milk semi skimmed', quantity: 300, unit: 'ml' }]),
    ] : []),
  ],
  // ?weigh-history: about four months of weigh-ins, most days, falling about 0.3 kg a week with day-to-day wobble, plus
  // one reading 9 kg off that the targets set aside (an INPUT; verify:weight-history reads the graph and week list).
  daily_metrics: WEIGH_HISTORY ? weighHistory() : SETUP_TYPO ? [
    { id: 'm1', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs())), weight_kg: 187 },
  ] : [
    { id: 'm1', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - 86400000)), weight_kg: WEIGH },
    { id: 'm2', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - 5 * 86400000)), weight_kg: 80.4 },
  ],
  daily_steps: [], water_logs: [], exercise_set_logs: [...pastSets, ...pairBestSets, ...assistedSets, ...reforecastSets, ...seenLoadedSets, ...testingSets, ...weekDoneSets, ...blockHalfSets, ...runDownSets],
  workout_sessions: [
    ...pastSessions,
    ...blockHalfSessions,
    ...(reforecastSets.length ? [{ id: 'ws-reforecast', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs())), is_completed: false, felt: null }] : []),
    ...runDownSessions,
    // ?today-missed / ?today-rest: today already marked missed, or made a rest day, as the day menu writes it (an INPUT;
    // verify:chat-session-buttons asks the chat to start it and expects Home's answer, never a started session).
    ...(new URLSearchParams(location.search).has('today-missed') ? [{ id: 'ws-today-missed', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs())), is_completed: false, felt: null, marked_missed: true }] : []),
    // ?today-swapped: today's plan session swapped "instead" for his Hotel workout, as the chat's Apply writes it (an
    // INPUT, WA1; verify:watch-own).
    ...(new URLSearchParams(location.search).has('today-swapped') ? [{ id: 'ws-today-swapped', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs())), is_completed: false, felt: null, swapped_for_activity: 'Hotel workout' }] : []),
    ...(new URLSearchParams(location.search).has('today-rest') ? [{ id: 'ws-today-rest', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs())), is_completed: false, felt: null, deliberate_rest: true }] : []),
    ...(testingSets.length ? [{ id: 'ws-testing', profile_id: PROFILE_ID, date: testingThursday, is_completed: false, felt: null }] : []),
    ...(weekDoneDay ? [{ id: 'ws-weekdone', profile_id: PROFILE_ID, date: weekDoneDay.date, is_completed: true, felt: null, split_type: 'training', duration_minutes: 40 }] : []),
  ],
  cardio_logs: EASY_RAN_HARD ? (() => {
    const todayName = DAYS[new Date(anchorNowMs()).getDay()]
    const planned = weeks[1]?.days.find(d => d.day === todayName)?.plannedActivity
    return planned ? [{ id: 'easyhard', user_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs())), activity_name: planned.activity, duration_minutes: planned.duration, intensity_rpe: 4,
      avg_heart_rate: 162, max_heart_rate: 174, completed_at: new Date(`${ANCHOR_ISO}T11:00:00`).toISOString() }] : []
  })() : HEART_HISTORY ? ([[42, 153], [35, 151], [21, 147], [14, 144], [7, 142], [1, 140]] as const).map(([ago, hr], i) => ({
    id: `jog${i}`, user_id: PROFILE_ID, date: heartDay(ago), activity_name: 'Easy jog', duration_minutes: 30, intensity_rpe: 4,
    avg_heart_rate: hr, max_heart_rate: hr + 18, completed_at: new Date(anchorNowMs() - ago * 86400000 - 3 * 3600000).toISOString(),
  })) : [],
  daily_resting_heart_rate: HEART_HISTORY ? [
    ...Array.from({ length: 14 }, (_, i) => ({ id: `r${i}`, profile_id: PROFILE_ID, date: heartDay(i + 4), bpm: 58, source: 'health_connect' })),
    ...([[2, 64], [1, 65], [0, 63]] as const).map(([ago, bpm]) => ({ id: `rr${ago}`, profile_id: PROFILE_ID, date: heartDay(ago), bpm, source: 'health_connect' })),
  ] : [],
  meal_events: [], meal_plan_picks: [], favorite_meals: [],
  // ?list-stale: tomorrow is on the shopping list, built from a dinner the day no longer serves (an INPUT: a row as the
  // list writes it, his live test of 14 Nov 2026, a dinner since marked as eating out). verify:live-test-nov14.
  grocery_items: new URLSearchParams(location.search).has('list-stale') ? [
    { id: 'g1', profile_id: PROFILE_ID, canonical_key: 'chicken thigh', display_name: 'Chicken thigh', quantity: 200, unit: 'g', category: 'meat_fish', source: 'generated', meal_refs: [{ day: 1, slot: 'dinner', mealName: "Hunter's chicken with potato wedges", date: isoOf(new Date(anchorNowMs() + 86400000)) }], checked: false, needs_review: false, client_id: null, created_at: new Date(anchorNowMs() - 3600000).toISOString(), dismissed: false, user_edited: false },
  ] : [],
  load_suggestions: [], pending_actions: [],
  plan_adaptations: [], user_facts: [], user_context_facts: [], user_goals: [],
  // ?chat-yesterday: a RETURNING conversation (an INPUT), one exchange yesterday, as every account past its first day
  // has. The coach's daily hello is for exactly this account (verify:coach-hello mounts the chat alone; this boots it
  // through App.tsx's own start).
  // ?chat-session-yesterday: the app's own "Today's session" line said YESTERDAY (an INPUT; its button must be gone today).
  chat_messages: new URLSearchParams(location.search).has('chat-session-yesterday') ? [
    { id: 'csy1', profile_id: PROFILE_ID, role: 'user', content: 'start my workout', status: 'complete', created_at: new Date(anchorNowMs() - 86400000).toISOString() },
    { id: 'csy2', profile_id: PROFILE_ID, role: 'assistant', content: "Today's session: Yesterday's Legs.", status: 'complete', created_at: new Date(anchorNowMs() - 86400000 + 1000).toISOString() },
  ] : STALE_OFFER ? staleChat : new URLSearchParams(location.search).has('chat-yesterday') ? [
    { id: 'c1', profile_id: PROFILE_ID, role: 'user', content: 'How much protein should I eat?', status: 'complete', action_data: null, created_at: new Date(anchorNowMs() - 26 * 3600000).toISOString() },
    { id: 'c2', profile_id: PROFILE_ID, role: 'assistant', content: 'About 160g a day for you.', status: 'complete', action_data: null, created_at: new Date(anchorNowMs() - 26 * 3600000 + 5000).toISOString() },
    // &reminder-today: a row the reminders' SERVER wrote this morning (an INPUT, as the phone notification's echo), so a
    // driver can see what the app's own messages do on a day that already holds one (verify:watch-mention, 28 Nov 2026).
    ...(new URLSearchParams(location.search).has('reminder-today') ? [{ id: 'c3', profile_id: PROFILE_ID, role: 'assistant', content: 'Morning Sam — water bottle and shoes ready?', status: 'complete', action_data: { source: 'reminder', moment: 'water', shortcut: null }, created_at: new Date(anchorNowMs() + 60000).toISOString() }] : []),
  ] : [],
  // ?targets-moved: an earlier target snapshot with other numbers (an INPUT: a row as the app writes it), so the start
  // says his targets moved (verify:new-plan-carryover needs a person with that line, to show the next person never gets it).
  daily_nutrition_targets: SETUP_TYPO ? (() => {
    const t = computeTargets(profileRow as unknown as UserProfile)!
    return [{ id: 't0', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs())), workout_split: 'REST', target_calories: t.calories, target_protein_g: t.protein, target_carbs_g: t.carbs, target_fats_g: t.fat, calculated_bmr: 2400, calculated_tdee: 4000, calculated_weight_kg: 187 }]
  })() : new URLSearchParams(location.search).has('targets-moved') ? [
    { id: 't0', profile_id: PROFILE_ID, date: isoOf(new Date(anchorNowMs() - 3 * 86400000)), workout_split: 'REST', target_calories: 1900, target_protein_g: 150, target_carbs_g: 180, target_fats_g: 60, calculated_bmr: 1700, calculated_tdee: 2400, calculated_weight_kg: 84 },
  ] : [],
  workout_exercises: [], weight_basis_offers: [],
  // ?ignored3: the same evening message went unanswered three days running (an INPUT: the moment log as the app keeps it,
  // his strategy slice 1), so the coach should turn itself down a level (slice 2).
  coach_moment_log: new URLSearchParams(location.search).has('ignored3') ? [1, 2, 3].map(d => ({
    id: `ml${d}`, user_id: '00000000-0000-4000-8000-00000000b007', moment: 'protein_short', surface: 'phone', chat_message_id: null,
    sent_at: new Date(anchorNowMs() - d * 86400000 + 3600000).toISOString(), answered_at: null, answer: null,
  })) : [],
}

// ?keep-logs: the sets and sessions saved before the app was closed are there when it is opened again, as the server's are
// (an INPUT: rows the app itself wrote; verify:watch-joined). Without it every load starts from the fixture.
if (new URLSearchParams(location.search).has('keep-logs')) {
  try { Object.assign(db, JSON.parse(localStorage.getItem('harness_logs') ?? '{}')) } catch { /* the fixture */ }
  window.addEventListener('pagehide', () => localStorage.setItem('harness_logs', JSON.stringify({ exercise_set_logs: db.exercise_set_logs, workout_sessions: db.workout_sessions })))
}

// The plan goes in through the app's own writer (so the rows are the shape the app stores), with no delay: the
// fixture is being laid down, not timed. ?slow is applied to the reads the app makes once it boots.
// ?persist (23 Dec 2026, verify:own-day): the database outlives the page, as his does, so a driver can close the app after
// a set and open it again, or open it next month. Kept in the browser's own storage on the way out and read back here.
const params = new URLSearchParams(location.search)
const HELD_DB = 'harness_db'
const held = params.has('persist') ? localStorage.getItem(HELD_DB) : null
if (held) { for (const t of Object.keys(db)) delete db[t]; Object.assign(db, JSON.parse(held)) }
const holdDb = () => { try { localStorage.setItem(HELD_DB, JSON.stringify(db)) } catch (e) { console.warn('the harness could not keep its database', e) } }
if (params.has('persist')) { window.addEventListener('pagehide', holdDb); setInterval(holdDb, 250) }
// ?email: he has saved an email, so he can sign out (an INPUT).
const EMAIL = params.get('email')
// harness_user (sessionStorage, so a sign-out's clearing leaves it): somebody else is signed in on this phone from the next
// load (verify:sign-out-push). Their login owns nothing here.
const SIGNED_IN = OTHER_PERSON ? { id: OTHER_PERSON, email: null } : { id: USER_ID, email: EMAIL }
const fake = makeFakeSupabase(db, { session: { user: SIGNED_IN } }) as never
setSupabaseClient(makeFakeSupabase(db, { session: { user: { id: USER_ID, email: null } }, slowMs: 0, alwaysUp: true }) as never)
void (async () => {
const { saveMesocycle } = await import('@/lib/mesocycle-persistence')
if (!held) await saveMesocycle(PROFILE_ID, storedWeeks, created)
setSupabaseClient(fake)
;(window as unknown as Record<string, unknown>).__fakeDb = db
// THE PHONE APP'S BACK (verify:phone-back): window.__ptBack, as main.tsx installs it in the phone app.
;(await import('@/lib/back-closes')).installPhoneBack()
// A phone signed out of with no way to say so gives up its address on opening and when the signal is back, as main.tsx.
;(await import('@/lib/push-keys')).watchOwedPush()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <AppearanceProvider>
        <App />
      </AppearanceProvider>
    </AppErrorBoundary>
  </StrictMode>,
)
})()
