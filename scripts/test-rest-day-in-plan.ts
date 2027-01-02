// ---------------------------------------------------------------------------
// npm run test:rest-day-in-plan (2 Jan 2027; docs/plans/session-blueprints/blueprints.md (t)). For fat loss the easy cardio on a rest day is PART OF THE PLAN (the lead's decision):
// one flag, recommendedCardio.in_plan. Nobody is told it is optional, and nobody is ever told they missed it. A real plan, read by the functions the screens and the coach ask.
// How many, how long and on which days: test:session-blueprints. The card itself: verify:rest-day-in-plan.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import type { MesocycleWeek, UserProfile, WorkoutDay } from '../src/lib/types'

const store = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, String(v)), removeItem: (k: string) => void store.delete(k), key: () => null, length: 0, clear() { store.clear() } }

let ran = 0, failed = 0
const check = (what: string, ok: boolean, saw?: unknown) => { ran++; if (!ok) failed++; console.log(`  ${ok ? 'ok' : 'FAIL'}: ${what}${ok ? '' : ` -- ${JSON.stringify(saw)?.slice(0, 400)}`}`) }
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const person = (over: Partial<UserProfile> = {}) => ({ id: 'rd', age: 41, gender: 'female', weight_kg: 78, height_cm: 168, training_experience: 'beginner', fitness_goal: 'fat_loss', equipment_access: 'full_gym', session_duration_preference: '45-60', recovery_capacity: 'moderate', training_style: 'hybrid', injuries: [], health_conditions: [], concurrent_activities: [], training_days: DAYS.map(day => ({ day, available: ['Monday', 'Wednesday', 'Friday'].includes(day) })), ...over }) as unknown as UserProfile

async function main() {
  const { blueprintWeek } = await import('../src/lib/blueprint-week')
  const { generateExercisePlan, generateMesocycle } = await import('../src/lib/exercise-plan')
  const { buildTrainingWeekDays, tallyWeek } = await import('../src/hooks/useTrainingWeek')
  const { dayHasSession } = await import('../src/lib/day-verbs')
  const { isHardPlanDay } = await import('../src/lib/hard-days')
  const { calendarDayKind } = await import('../src/lib/program-calendar')
  const { todayAnswer } = await import('../src/lib/coach-down-answer')
  const { whyCardioInPlan } = await import('../src/lib/why-cardio')
  const { buildCoachExerciseSummary } = await import('../src/lib/chat-plan-context')
  const { buildSessionReview } = await import('../src/lib/session-review')

  const who = person(), born = '2026-12-14T08:00:00.000Z', weeks: MesocycleWeek[] = generateMesocycle(who, structuredClone(generateExercisePlan(who).plan), [], undefined, born), week = weeks[2]
  const mine = week.days.filter(d => d.recommendedCardio?.in_plan), day = mine[0] as WorkoutDay
  const old = { ...day, recommendedCardio: { ...day.recommendedCardio!, in_plan: undefined } } as WorkoutDay

  console.log('1. The week')
  check('two of them, on days off the weights', mine.length === 2 && mine.every(d => d.exercises.length === 0 && !who.training_days.find(t => t.day === d.day)?.available), week.days.map(d => [d.day, d.focus]))
  const held = (o: Partial<UserProfile>) => { const w = blueprintWeek(person(o), 1); return w.covered ? w.cardio.filter(c => c.inPlan).flatMap(c => c.days).length : -1 }
  check('one where recovery is low, none for another goal, while pregnant, for a runner or for a fighter', held({ recovery_capacity: 'low' }) === 1 && [{ fitness_goal: 'hypertrophy' }, { health_conditions: ['pregnancy'] }, { running_goal: '5k' }, { training_experience: 'novice', concurrent_activities: [{ name: 'Muay Thai', intensity: 0.8, days: ['Tuesday', 'Thursday', 'Saturday'] }] }].every(o => held(o as Partial<UserProfile>) === 0), [held({ recovery_capacity: 'low' }), held({ health_conditions: ['pregnancy'] } as never), held({ running_goal: '5k' } as never)])
  check('five training days leave one, and six leave none: a day stays empty', held({ training_experience: 'novice', training_days: DAYS.map((d, i) => ({ day: d, available: i < 5 })) as never }) === 1 && held({ training_experience: 'intermediate', recovery_capacity: 'high', training_days: DAYS.map((d, i) => ({ day: d, available: i < 6 })) as never }) === 0)

  console.log('2. Nobody missed it')
  check('it is no session, and not a hard day', !dayHasSession(day) && !isHardPlanDay(day) && !day.is_scheduled && !day.plannedActivity)
  const monday = new Date(2026, 11, 28), today = '2027-01-03'
  const cells = (plan: WorkoutDay[]) => buildTrainingWeekDays({ monday, today, plan, mesocycle: weeks, planCreatedAt: born, dashboard: [], moves: [], loading: false, profileId: 'rd' } as never)
  const c = cells(week.days), bare = week.days.filter(d => !d.recommendedCardio?.in_plan)
  const at = (name: string) => c[DAYS.indexOf(name)]
  check('skipped, its day reads as a day off, and never missed or due', mine.every(d => !['missed', 'due', 'partial'].includes(at(d.day).state)), mine.map(d => at(d.day).state))
  check('...while a skipped lifting day is missed (so the check can fail)', at('Monday').state === 'missed', at('Monday').state)
  check('the week counts the same sessions with and without it', JSON.stringify(tallyWeek(c, today)) === JSON.stringify(tallyWeek(cells(bare), today)) && tallyWeek(c, today).sessionsPlanned === 3, [tallyWeek(c, today), tallyWeek(cells(bare), today)])

  console.log('3. Nobody is told it is optional')
  const review = (d: WorkoutDay) => buildSessionReview({ today: { when: d.day, session: d, logs: [], own: [], status: 'idle', startedAtIso: null, card: null, prs: null, effort: null, cardio: [] }, phase: null, last: null, next: null, sports: [], todayName: d.day, tomorrowName: 'Sunday' } as never)
  const words: [string, (d: WorkoutDay) => string][] = [
    ['the plan\'s own words', d => `${d.focus} ${d.conditioning_note} ${d.recommendedCardio!.reason}`],
    ['why it is there', d => whyCardioInPlan(d, who, week.days).map(w => w.reason).join(' ')],
    ['the answer when the coach is down', d => todayAnswer(d)],
    ['the coach\'s week', d => buildCoachExerciseSummary({ days: [d], week: undefined } as never)],
    ['the coach\'s today', d => { try { return review(d) } catch (e) { return `threw ${(e as Error).message}` } }],
  ]
  for (const [what, say] of words) { const s = say(day); check(`${what}: there, and not optional`, s.length > 20 && !/threw|optional|feel like moving|skip it and/i.test(s), s) }
  check('the coach is told skipping it is never a missed workout, in both', /never a missed workout/.test(words[3][1](day)) && /never a missed workout/.test(words[4][1](day)))
  check('without the flag each of the three readers still says optional', [1, 2, 4].every(i => /optional/i.test(words[i][1](old))), [1, 2, 4].map(i => words[i][1](old).slice(0, 80)))
  check('the calendar draws it as an activity, and an offer as an offer', calendarDayKind(day) === 'activity' && calendarDayKind(old) === 'optional')
  const card = readFileSync('src/components/exercise/RestDayCard.tsx', 'utf8'), browse = readFileSync('src/components/exercise/ProgramBrowse.tsx', 'utf8')
  check('the day\'s card and the program ask the flag before the word (source: the card is driven by verify:rest-day-in-plan)', /optional=\{!cardio\.in_plan\}/.test(card) && /recommendedCardio\.in_plan \? '' : 'Optional: '/.test(browse))

  console.log(`\nrest-day-in-plan: ${ran} checks ran, ${failed} failed`)
  if (failed) process.exit(1)
}
void main()
