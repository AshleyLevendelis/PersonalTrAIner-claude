// ---------------------------------------------------------------------------
// test:add-sport — ANOTHER SPORT CAN BE ADDED ON PROFILE (the AI testers' report, 4 Dec 2026, a parity gap the lead
// approved: "Other training" was chat-only, so with the coach down there was no way). The form's one builder, the list
// it saves, and that the save takes the rebuild-offer road removing a sport already takes. verify:add-sport drives it.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { activityFromForm, withActivity, activityCountsAsLoad, describeActivity, HARD_ACTIVITY_INTENSITY, SPORT_EFFORT_INTENSITY } from '../src/lib/concurrent-activity'
import { detectPlanInvalidation } from '../src/lib/plan-invalidation'
import type { UserProfile, ConcurrentActivity } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) } }

console.log('\n1. The form builds the coach\'s own shape')
const a = activityFromForm({ name: '  Muay   Thai ', days: ['Thursday', 'tuesday', 'Tuesday', 'Funday'], effort: 'hard', timeOfDay: 'evening' })
check('name tidied, days in week order (spelling the app\'s own, unknowns dropped, repeats once), Hard, evening', 'activity' in a && a.activity.name === 'Muay Thai' && a.activity.days.join() === 'Tuesday,Thursday' && a.activity.intensity === SPORT_EFFORT_INTENSITY.hard && a.activity.timeOfDay === 'evening', a)
check('...and reads as the coach\'s card writes it', 'activity' in a && describeActivity(a.activity) === 'Muay Thai · Tuesday & Thursday evenings', 'activity' in a ? describeActivity(a.activity) : a)
check('no time of day is never guessed', (() => { const r = activityFromForm({ name: 'Yoga', days: ['Sunday'], effort: 'easy' }); return 'activity' in r && r.activity.timeOfDay === undefined })())
check('no name: asked for one, nothing built', 'error' in activityFromForm({ name: '  ', days: ['Monday'], effort: 'easy' }))
check('no days: asked for them, nothing built', 'error' in activityFromForm({ name: 'Swimming', days: [], effort: 'easy' }) && 'error' in activityFromForm({ name: 'Swimming', days: ['Someday'], effort: 'easy' }))
check('a name too long is refused', 'error' in activityFromForm({ name: 'x'.repeat(41), days: ['Monday'], effort: 'easy' }))

console.log('\n2. How hard, in the rule\'s terms (CSCS: Hard alone counts as load, Easy and Steady alone do not)')
const one = (effort: 'easy' | 'steady' | 'hard') => { const r = activityFromForm({ name: 'Class', days: ['Monday'], effort }); return 'activity' in r ? r.activity : null }
check('one Hard session a week counts as load', activityCountsAsLoad(one('hard')!) && SPORT_EFFORT_INTENSITY.hard >= HARD_ACTIVITY_INTENSITY)
check('one Easy or Steady session does not', !activityCountsAsLoad(one('easy')!) && !activityCountsAsLoad(one('steady')!))

console.log('\n2b. The same demands whichever road a sport came by (the lead\'s review S4, 11 Dec 2026)')
{
  const { sportsIn } = await import('../src/lib/setup-sports')
  const { demandsForSport } = await import('../src/lib/sport-demands')
  const fromSetup = sportsIn('I do muay thai tue and thu evenings')[0]
  check('a Muay Thai class added on Profile carries the same movement demands setup gives it (striking among them)',
    'activity' in a && JSON.stringify(a.activity.movement_demands) === JSON.stringify(fromSetup?.movement_demands) && a.activity.movement_demands.includes('striking'), { profile: 'activity' in a ? a.activity.movement_demands : a, setup: fromSetup?.movement_demands })
  const bjj = activityFromForm({ name: 'Jiu jitsu', days: ['Monday', 'Wednesday', 'Friday'], effort: 'steady' })
  check('...so three Steady jiu jitsu classes a week count as load on Profile, as they do from setup (combat more than twice a week)',
    'activity' in bjj && activityCountsAsLoad(bjj.activity) && bjj.activity.movement_demands.includes('grappling'), bjj)
  check('a name the table does not know has no demands (nothing invented)', demandsForSport('Ultimate frisbee').length === 0 && demandsForSport('Five-a-side').includes('running'))
  const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/(^|[^:])\/\/.*$/gm, '$1')
  check('the coach\'s card reads the same table (demandsForSport(name)) beside its own estimate, and stores no made-up effort',
    /const demands = \[\.\.\.new Set\(\[\.\.\.demandsForSport\(name\)/.test(chat) && !/typeof rawArgs\.intensity === 'number' \? rawArgs\.intensity : 0\.6/.test(chat))
  // NO EFFORT RATING KEEPS THE OLD RULE (S4): two sessions, or any combat class, count; one easy-sounding class does not.
  const unrated = (days: string[], demands: string[] = []) => ({ name: 'Class', days, movement_demands: demands }) as ConcurrentActivity
  check('a sport with no effort rating: two sessions a week count, one does not, one combat class does',
    activityCountsAsLoad(unrated(['Monday', 'Thursday'])) && !activityCountsAsLoad(unrated(['Monday'])) && activityCountsAsLoad(unrated(['Monday'], ['striking'])))
  check('...while a RATED Easy pair does not (the 11 Dec "only if hard" rule stands for rated sports)',
    !activityCountsAsLoad({ ...unrated(['Monday', 'Thursday']), intensity: SPORT_EFFORT_INTENSITY.easy }))
}

console.log('\n3. Saved into the list, replacing one of the same name, and the rebuild offer follows')
const yoga: ConcurrentActivity = { name: 'Yoga', days: ['Sunday'], intensity: 0.4, movement_demands: [] }
const thai: ConcurrentActivity = { name: 'muay thai', days: ['Monday'], intensity: 0.6, movement_demands: ['striking'] }
const next = withActivity([yoga, thai], (a as { activity: ConcurrentActivity }).activity)
check('a new sport is added beside the others; the same name (case-blind) replaced, never twice', next.length === 2 && next.some(x => x.name === 'Yoga') && next.filter(x => x.name.toLowerCase() === 'muay thai').length === 1 && next.find(x => x.name === 'Muay Thai')?.days.join() === 'Tuesday,Thursday', next)
const before = { concurrent_activities: [yoga] } as unknown as UserProfile
check('adding one is a plan change the rebuild offer names (as removing one already is)', detectPlanInvalidation(before, { concurrent_activities: next })?.field === 'concurrent_activities', detectPlanInvalidation(before, { concurrent_activities: next }))
const profile = readFileSync('src/components/ProfileScreen.tsx', 'utf8').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
check('Profile saves the form through savePatch with withActivity (the road that raises the offer)', /<AddSportForm onSave=\{activity => savePatch\(\{ concurrent_activities: withActivity\(profile\.concurrent_activities, activity\) \}\)\} \/>/.test(profile))
check('...and builds through activityFromForm, nothing of its own', /activityFromForm\(\{ name, days, effort, timeOfDay: time \}\)/.test(profile))
check('the empty line no longer sends him to the chat as the only way', !/None yet — tell your Personal TrAIner in chat/.test(profile))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('Another sport can be added on Profile, in the coach\'s own shape, and the plan offers to rebuild around it.')
