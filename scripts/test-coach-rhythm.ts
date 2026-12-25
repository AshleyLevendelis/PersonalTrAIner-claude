/**
 * test:coach-rhythm — his strategy of 13 Nov 2026, slice 2 (docs/plans/coach-rhythm.md):
 *   1. weekly consistency in place of the streak (his "Replace"): the on-plan rule, the count over the last 12
 *      finished weeks, the pill's words; no streak left anywhere a person or the coach reads it;
 *   2. the comeback path: one small step at 3 quiet days with no word of what was missed, one "door is open" at 14,
 *      then SILENCE until he logs again;
 *   3. the weekly review (Saturday from noon, one number) and plan-the-week (Sunday from noon), switchable, inside the
 *      daily limit, both copies saying the same;
 *   5. the weeks-on-plan milestone in the chat.
 */
import { readFileSync } from 'fs'
import { join } from 'path'
process.env.TZ = 'Europe/London'

let ran = 0, failures = 0
function check(name: string, ok: boolean, detail?: unknown) {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const ROOT = process.cwd()
const src = (rel: string) => readFileSync(join(ROOT, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

async function main() {
  const c = await import('../src/lib/consistency')
  const voice = await import('../src/lib/coach-voice')

  console.log('\n1. Weekly consistency, in place of the streak')
  check('on plan needs three quarters, rounded up: 2/2, 3/3, 3/4, 4/5, 5/6',
    [2, 3, 4, 5, 6].map(c.sessionsForOnPlan).join() === '2,3,3,4,5', [2, 3, 4, 5, 6].map(c.sessionsForOnPlan))
  check('one missed of four is still on plan; one missed of three is not', c.weekIsOnPlan(3, 4) && !c.weekIsOnPlan(2, 3))
  check('a week with nothing planned is never on plan', !c.weekIsOnPlan(0, 0))
  const w = (done: number, planned: number) => ({ sessionsDone: done, sessionsPlanned: planned })
  const r = c.weeksOnPlan([w(4, 4), w(2, 4), w(0, 0), w(3, 4), w(3, 3)])
  check('weeks with nothing planned are left out, never counted against him (3 of 4)', r.onPlan === 3 && r.of === 4, r)
  const long = c.weeksOnPlan(Array.from({ length: 20 }, (_, i) => w(i < 12 ? 4 : 0, 4)))
  check('only the last 12 finished weeks are counted', long.of === 12 && long.onPlan === 12 && c.WEEKS_LOOKED_BACK === 12, long)
  check('nothing finished yet: nothing to show', c.weeksOnPlan([]).of === 0 && voice.weeksOnPlanPill({ onPlan: 0, of: 0 }) === null)
  check('the pill says "9 of 12 weeks"; one week says "week"', voice.weeksOnPlanPill({ onPlan: 9, of: 12 }) === '9 of 12 weeks' && voice.weeksOnPlanPill({ onPlan: 1, of: 1 }) === '1 of 1 week')
  check('a screen reader hears "9 of the last 12 weeks on plan"', voice.weeksOnPlanSentence({ onPlan: 9, of: 12 }) === '9 of the last 12 weeks on plan')
  const home = src('src/components/Dashboard.tsx')
  check('Home draws the weeks-on-plan pill and no streak', /data-testid="home-consistency"/.test(home) && /weeksOnPlanPill\(data\.weeksOnPlan\)/.test(home) && !/home-streak/.test(home) && !/in a row/.test(home))
  const dash = src('src/lib/dashboard-data.ts')
  check('Home counts the finished weeks from the strip\'s own week builder, 13 weeks in one read',
    /readTrainingWeeksBack\(profileId, todayStr, activeWeekDays, mesocycle, planCreatedAt \?\? undefined, WEEKS_LOOKED_BACK \+ 1, windowMoves\)/.test(dash)
    && /weeksOnPlan\(weeksBack\.slice\(1\)\.map\(w => tallyWeek\(w, todayStr\)\)\)/.test(dash) && !/computeStreak/.test(dash))
  const fn = src('supabase/functions/chat-gemini/index.ts')
  const rules = src('supabase/functions/_shared/coach-rules.ts')
  check('the coach is told weeks on plan, and that there is no streak', /WEEKS ON PLAN: \$\{context\.weeks_on_plan\}/.test(fn) && !/CURRENT STREAK/.test(fn) && /9 of 12 weeks/.test(rules) && !/12 in a row/.test(rules))
  check('no "in a row" left in what the app says (phrasebook, chat, accountability)',
    ['src/lib/coach-voice.ts', 'src/lib/accountability.ts', 'src/components/ChatAssistant.tsx', 'supabase/functions/_shared/reach-out.ts', 'supabase/functions/_shared/reminder-writer.ts']
      .every(f => !/in a row/.test(src(f).replace(/the way a person sends two texts in a row/g, ''))))

  console.log('\n6. The shortest version, a floor that counts')
  const ep = await import('../src/lib/exercise-plan')
  const { seededRngFromKey } = await import('../src/lib/seeded-random')
  const { estimateDaySeconds } = await import('../src/lib/session-duration')
  const { getExerciseEntry } = await import('../src/lib/exercise-db')
  const profile = {
    age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate', fitness_goal: 'hypertrophy', preferred_time: 'morning',
    bmr: 1800, tdee: 2500, equipment_access: 'full_gym', injuries: [], training_style: 'hybrid', training_experience: 'intermediate',
    session_duration_preference: '45-60', workout_split_preference: 'ai_recommendation',
    training_days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => ({ day, available: ['Monday', 'Tuesday', 'Thursday', 'Friday'].includes(day) })),
    weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [], macro_calculation_mode: 'STANDARD_STATIC',
    coaching_persona: 'supportive', recovery_capacity: 'moderate', conditioning_preference: 'tolerate',
  } as never
  ep.setRandomSource(seededRngFromKey('coach-rhythm-floor'))
  const week = ep.generateMesocycle(profile)[1]
  ep.resetRandomSource()
  const day = week.days.find(d => d.exercises.length > 0)!
  const full = estimateDaySeconds(day) / 60
  const floor = ep.shortenOrFloor(week, day.day, profile, ep.SHORTEST_VERSION_MINUTES)
  const floorDay = floor.week.days.find(d => d.day === day.day)!
  const thirty = ep.shortenOrFloor(week, day.day, profile, 30)
  const tier1 = (d: typeof day) => d.exercises.filter(e => getExerciseEntry(e.name)?.mechanics_tier === 'tier1_compound').map(e => `${e.name}:${e.sets}`)
  check('asked as 0 minutes it is the shortest the session goes: shorter than the full one and no longer than "30 minutes"',
    floor.changed && floor.achievedMinutes < full && floor.achievedMinutes <= (thirty.changed ? thirty.achievedMinutes : full), { full: Math.round(full), floor: floor.achievedMinutes, thirty: thirty.achievedMinutes })
  check('...the main lift kept whole, every set', tier1(day).length > 0 && tier1(day).every(t => tier1(floorDay).includes(t)), { before: tier1(day), after: tier1(floorDay) })
  check('...and at least three real exercises', floorDay.exercises.filter(e => e.tier !== 'tier_0_primer').length >= 3, floorDay.exercises.map(e => e.name))
  check('...marked with the minutes it really takes, never the 0 asked', floorDay.shortened_to_minutes === floor.achievedMinutes && floor.achievedMinutes > 0, floorDay.shortened_to_minutes)
  check('any other number still means that number', ep.shortenOrFloor(week, day.day, profile, 30).achievedMinutes === ep.shortenDayTo(week, day.day, profile, 30).achievedMinutes)
  const sheet = src('src/components/exercise/WhatHappenedSheet.tsx')
  check('the day menu offers it, and says it still counts', /onClick=\{\(\) => runShorten\(SHORTEST_VERSION_MINUTES\)\} data-shorten-floor/.test(sheet) && /still counts as today/.test(sheet))
  check('the screen, the coach\'s card and its executor all go through the one function',
    /shortenOrFloor\(week, target\.planDayName, profile, minutes\)/.test(src('src/components/exercise/TodayPanel.tsx'))
    && /shortenOrFloor\(week, payload\.dayName, profile, payload\.minutes\)/.test(src('src/lib/pending-action-executor.ts'))
    && /shortenOrFloor\((?:on\.)?week, day\.day, profile, minutes\)/.test(src('src/components/ChatAssistant.tsx')))
  check('the coach is told 0 is the short version', /0 means THE SHORTEST VERSION/.test(fn) && /call propose_session_shorten with minutes 0/.test(fn))

  console.log(`\n${ran} checks ran, ${failures} failed.`)
  if (failures > 0) process.exit(1)
  console.log('PASSED — weeks on plan, never a run; and the shortest version still counts.')
}
main().catch(e => { console.error(e); process.exit(1) })
