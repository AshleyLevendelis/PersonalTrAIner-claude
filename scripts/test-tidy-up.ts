// test:tidy-up — THE TIDY-UP OF 4 DEC 2026 (his ruling "Build as recommended", batches 3 and 4 of the app map;
// docs/design/tidy/proposal.md). The parts a source or a pure function can hold; the screens are held by their
// verify: drivers (profile-tidy, home-tiles, tour-real, ...). One exit at the bottom.
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { shareListText } from '../src/lib/grocery-display'
import { watchSeenLine } from '../src/lib/watch-seen'
import type { GroceryItemRow } from '../src/lib/grocery-store'
import { weeksOnPlan } from '../src/lib/consistency'
import { lastSevenDays, dayWord, isOfferedDay } from '../src/lib/past-day'
import { TOUR_STEPS } from '../src/lib/app-tour-steps'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (f: string) => readFileSync(join(ROOT, f), 'utf8')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail === undefined ? '' : ` — ${JSON.stringify(detail)}`}`) }
}

// ---------------------------------------------------------------------------
console.log('\n1. Share the list sends the items (item 6)')
// ---------------------------------------------------------------------------
type Row = Pick<GroceryItemRow, 'display_name' | 'quantity' | 'unit' | 'category' | 'checked'>
const items: Row[] = [
  { display_name: 'chicken breast', quantity: 1000, unit: 'g', category: 'meat_fish', checked: false },
  { display_name: 'banana', quantity: 2, unit: 'whole', category: 'produce', checked: false },
  { display_name: 'eggs', quantity: 6, unit: 'whole', category: 'dairy', checked: true },
  { display_name: 'broccoli', quantity: 500, unit: 'g', category: 'produce', checked: false },
]
const text = shareListText(items) ?? ''
check('it names how many are left to buy', /^Shopping list · 3 items/.test(text), text)
check('every unticked item is in it, by name', ['chicken breast', 'banana', 'broccoli'].every(n => text.includes(n)), text)
check('...with its amount', /broccoli · \S+/.test(text), text)
check('a ticked item is left out', !text.includes('eggs'), text)
check('grouped under aisle headings, in the list\'s own aisle order', text.indexOf('Produce') > 0 && text.indexOf('Produce') < text.indexOf('Meat & fish') && text.indexOf('banana') > text.indexOf('Produce') && text.indexOf('chicken') > text.indexOf('Meat & fish'), text)
check('an empty aisle has no heading', !text.includes('Dairy'), text)
check('nothing left to buy: nothing to send (no empty message)', shareListText(items.map(i => ({ ...i, checked: true }))) === null)
const screen = strip(read('src/components/GroceryScreen.tsx'))
check('the button shares that text, and is drawn only when there is some', /navigator\.share\(\{ title: 'Shopping list', text: shareText \}\)/.test(screen) && /canShare && shareText &&/.test(screen) && !/My shopping list/.test(screen))
check('the list hands the screen the text from its own items', /shareText: shareListText\(items\)/.test(strip(read('src/components/GroceryList.tsx'))))

// ---------------------------------------------------------------------------
console.log('\n2. Own workouts say where they are in plain words (item 7)')
// ---------------------------------------------------------------------------
const own = read('src/components/exercise/OwnWorkoutDay.tsx')
check('no "update is switched on" jargon', !/update is switched on/.test(own))
check('"Saved on this phone. Another phone won\'t show them yet."', /Saved on this phone\. Another phone won't show them yet\./.test(own))

// ---------------------------------------------------------------------------
console.log('\n3. The watch app is explained, and the phone says when it last heard from one (item 1)')
// ---------------------------------------------------------------------------
const watch = read('src/components/WatchAppSection.tsx')
check('the install steps name the watch\'s Play Store, "Apps on your phone" and the same Google account', /Apps on your phone/.test(watch) && /same Google account/.test(watch) && /On the watch, open Play Store/.test(watch))
check('no Home card for it (his "less is more"): only Profile reads the section', !/WatchAppSection/.test(read('src/components/Dashboard.tsx')))
check('the bridge notes the watch whenever it sends something', /if \(events\.length\) \{ noteWatchSeen\(\);/.test(strip(read('src/lib/watch-bridge.ts'))))
const now = new Date('2026-12-04T15:00:00').getTime()
check('never heard: says so', watchSeenLine(null, now) === 'Not heard from a watch on this phone yet.')
check('heard today: "today at HH:MM"', /^Last heard from your watch today at 07:42\.$/.test(watchSeenLine(new Date('2026-12-04T07:42:00').getTime(), now)), watchSeenLine(new Date('2026-12-04T07:42:00').getTime(), now))
check('heard another day: names the day', /^Last heard from your watch on Wed,? 2 Dec at 09:05\.$/.test(watchSeenLine(new Date('2026-12-02T09:05:00').getTime(), now)), watchSeenLine(new Date('2026-12-02T09:05:00').getTime(), now))

// ---------------------------------------------------------------------------
console.log('\n4. The weeks-on-plan pill opens the weeks themselves (item 5)')
// ---------------------------------------------------------------------------
{
  const w = (done: number, planned: number) => ({ sessionsDone: done, sessionsPlanned: planned })
  const r = weeksOnPlan([w(4, 4), w(1, 4), w(0, 0), w(3, 4)])
  check('each counted week, newest first, on plan or not; an empty week is skipped', JSON.stringify(r.weeks) === '[true,false,true]', r)
  check('...and the count is those weeks', r.onPlan === 2 && r.of === 3, r)
  const sheet = read('src/components/WeeksOnPlanSheet.tsx')
  check('the sheet draws them oldest first', /\[\.\.\.\(weeks\.weeks \?\? \[\]\)\]\.reverse\(\)/.test(sheet))
  check('...and never a run (his 13 Nov ruling)', !/in a row|streak/i.test(strip(sheet)))
}

// ---------------------------------------------------------------------------
console.log('\n5. A weigh-in or steps for any of the last seven days (item 11)')
// ---------------------------------------------------------------------------
{
  const days = lastSevenDays('2026-12-04')
  check('seven days, today first, a week back', days.length === 7 && days[0].date === '2026-12-04' && days[6].date === '2026-11-28', days)
  check('named Today, Yesterday, then the weekday', days[0].label === 'Today' && days[1].label === 'Yesterday' && days[2].label === 'Wed' && days[6].label === 'Sat', days.map(d => d.label))
  check('across a month end', lastSevenDays('2026-12-02')[3].date === '2026-11-29' && dayWord('2026-11-30', '2026-12-01') === 'Yesterday')
  check('eight days back is not offered', !isOfferedDay('2026-11-26', '2026-12-04') && isOfferedDay('2026-11-28', '2026-12-04'))
  const card = strip(read('src/components/WeighInCard.tsx'))
  check('the weigh-in saves to the day picked, not always today', /const date = day\n/.test(card) && /upsertDailyMetric\(\{ profile_id: profileId, date, weight_kg: kg \}\)/.test(card))
  check('...and the surprise question reads the day picked', /weighInQuestion\(kg, day,/.test(card))
  check('a wrong reading can be deleted, and Undo writes back what was there', /restoreWeighIn\(profileId, date, null\)/.test(card) && /restoreWeighIn\(profileId, undo\.date, undo\.previousKg\)/.test(card))
  check('an Undo is offered only after a read that worked (the lead\'s rule, kept for every day)', /const known = !!read && read\.today === today/.test(card) && /setUndo\(known \?/.test(card))
  const dash = strip(read('src/components/Dashboard.tsx'))
  check('steps for an earlier day: the count before is READ first, and a failed read offers no Undo', /const before = await getStepsForDate\(profile\.id, date\)\.then\(r => \(\{ ok: true, r \}\), \(\) => \(\{ ok: false, r: null \}\)\)/.test(dash) && /known = before\.ok/.test(dash) && /setStepsUndo\(known \?/.test(dash))
  check('...and an Undo of an earlier day leaves today\'s count on screen alone', /if \(was\.date === activeSession\.date\) setSteps\(/.test(dash))
}

// ---------------------------------------------------------------------------
console.log('\n6. The tour says what the app really does (item 2)')
// ---------------------------------------------------------------------------
{
  const copy = (k: string) => TOUR_STEPS.find(t => t.key === k)?.copy ?? ''
  check('the Exercise stop says today and the next six days, not "this week\'s days"', /today and the next six days/.test(copy('exercise')) && !/this week.s days/.test(copy('exercise')), copy('exercise'))
  check('the plate stop says how adjustable dumbbells work: set the bar to the handle', /set the bar to your handle's weight/.test(copy('plates')) && !/works for adjustable dumbbells too/.test(copy('plates')), copy('plates'))
  check('the new stops are in the order he approved', ['mealsheet', 'grocery', 'exercise'].every((k, i, a) => i === 0 || TOUR_STEPS.findIndex(t => t.key === a[i - 1]) < TOUR_STEPS.findIndex(t => t.key === k))
    && ['whathappened', 'startworkout', 'tools', 'plates', 'toolsrows', 'settings', 'profile', 'reminders', 'phonewatch', 'chat'].every((k, i, a) => i === 0 || TOUR_STEPS.findIndex(t => t.key === a[i - 1]) < TOUR_STEPS.findIndex(t => t.key === k)), TOUR_STEPS.map(t => t.key))
  check('the Reminders stop is true whether or not reminders are live', !/switch for each/.test(copy('reminders')) && /choose which messages/.test(copy('reminders')))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} tidy-up check(s) FAILED`); process.exit(1) }
console.log('test:tidy-up passed')
