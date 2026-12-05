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
import { weighInStanding, writtenOnDate, isBackfilled } from '../src/lib/weigh-in-check'
import { writtenLater } from '../src/lib/nutrition-targets'
import { pastDayRefusal, PAST_DAY_TOO_FAR } from '../src/lib/past-day'
import { publishScreenEdit, lastScreenEdit, forgetAllScreenEdits } from '../src/lib/screen-edit-undo'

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
  check('a wrong reading can be deleted, and Undo writes back what was there', /restoreWeighIn\(profileId, date, null\)/.test(card) && /restoreWeighIn\(profileId, undo\.date, undo\.previousKg, undo\.previousUpdatedAt\)/.test(card))
  check('an Undo is offered only after a read that worked (the lead\'s rule, kept for every day)', /const known = !!read && read\.today === today/.test(card) && /setUndo\(known \?/.test(card))
  const dash = strip(read('src/components/Dashboard.tsx'))
  check('steps for an earlier day: the count before is READ first, and a failed read offers no Undo', /const before = await getStepsForDate\(profile\.id, date\)\.then\(r => \(\{ ok: true, r \}\), \(\) => \(\{ ok: false, r: null \}\)\)/.test(dash) && /known = before\.ok/.test(dash) && /setStepsUndo\(known \?/.test(dash))
  check('...and an Undo of an earlier day leaves today\'s count on screen alone', /if \(was\.date === activeSession\.date\) setSteps\(/.test(dash))
}

// ---------------------------------------------------------------------------
console.log('\n5b. The week\'s bound is enforced AT THE SAVE, on both (the lead\'s review, 5 Dec 2026)')
// ---------------------------------------------------------------------------
{
  const card = strip(read('src/components/WeighInCard.tsx'))
  const save = card.slice(card.indexOf('const save = async'), card.indexOf('const handleUndo'))
  const remove = card.slice(card.indexOf('const remove = async'), card.indexOf('const startEdit'))
  const handle = card.slice(card.indexOf('const handleSave = async'), card.indexOf('const remove = async'))
  const bound = /if \(!isOfferedDay\(date, targetsToday\(profileId\)\)\) \{ setError\(PAST_DAY_TOO_FAR\); return \}/
  check('the weigh-in save refuses a day past the week, read on today\'s clock at the save', bound.test(save) && save.search(bound) < save.indexOf('upsertDailyMetric('))
  check('...and the delete does too, before it deletes', bound.test(remove) && remove.search(bound) < remove.indexOf('restoreWeighIn('))
  check('...and the typed save checks it before asking or saving', /if \(!isOfferedDay\(day, current\.today\)\) \{ setError\(PAST_DAY_TOO_FAR\); return \}/.test(handle))
  check('a row older than the week has no Edit', /\{isOfferedDay\(h\.date, today\) && <button/.test(card))
  check('a card left open over midnight saves to the new today (no stored "today")', /const day = pickedDay \?\? today/.test(card))
  const dash = strip(read('src/components/Dashboard.tsx'))
  const steps = dash.slice(dash.indexOf('const date = stepsDay ?? activeSession.date'), dash.indexOf('const saved = await logStepsManual('))
  check('steps refuse a day past the week at the save, before writing', /if \(!isOfferedDay\(date, activeSession\.date\)\) \{ setStepsError\(PAST_DAY_TOO_FAR\); return \}/.test(steps))
  const del = remove
  check('a delete reads the row fresh and Undo restores THAT row', /fresh = await refresh\(\)/.test(del) && /const row = fresh\.recent\.find\(w => w\.date === date\)/.test(del) && /previousKg: row\.weight_kg/.test(del))
}

// ---------------------------------------------------------------------------
console.log('\n5c. A weigh-in typed for a past day never releases a held one (the lead\'s ruling, 5 Dec 2026)')
// ---------------------------------------------------------------------------
{
  const dates = (xs: { date: string }[]) => xs.map(x => x.date).sort().join(',')
  // 80 on the 1st, a surprising 85 on the 2nd (held), then 85.2 typed LATER for the 3rd.
  const real = weighInStanding([{ date: '2026-12-01', kg: 80 }, { date: '2026-12-02', kg: 85 }, { date: '2026-12-03', kg: 85.2 }])
  const back = weighInStanding([{ date: '2026-12-01', kg: 80 }, { date: '2026-12-02', kg: 85 }, { date: '2026-12-03', kg: 85.2, backfilled: true }])
  check('the fixture binds: typed on its own day, the 3rd agrees and releases the 2nd', dates(real.trusted) === '2026-12-01,2026-12-02,2026-12-03', real)
  check('typed later, the 3rd does not release the 2nd, nor count as agreeing', dates(back.trusted) === '2026-12-01' && back.held.some(h => h.date === '2026-12-02'), back)
  const ok = weighInStanding([{ date: '2026-12-01', kg: 80 }, { date: '2026-12-02', kg: 80.2, backfilled: true }])
  check('a backfilled reading that fits is trusted: it counts toward the readings in the window', dates(ok.trusted) === '2026-12-01,2026-12-02', ok)
  const between = weighInStanding([{ date: '2026-12-01', kg: 80 }, { date: '2026-12-02', kg: 85 }, { date: '2026-12-03', kg: 80.1, backfilled: true }, { date: '2026-12-04', kg: 85.1 }])
  check('...and it never ends a held one\'s wait: the next REAL reading that agrees still releases it', between.trusted.some(t => t.date === '2026-12-02') && between.trusted.some(t => t.date === '2026-12-04'), between)
  check('"typed later" is the local day of the write stamp, by the person\'s offset (one definition)', writtenOnDate('2026-12-03T23:30:00Z', 60) === '2026-12-04' && writtenOnDate('2026-12-03T23:30:00Z', 0) === '2026-12-03' && writtenOnDate('2026-12-04T00:30:00Z', -300) === '2026-12-03')
  check('...later than the row\'s own date is typed later; same day is not', isBackfilled('2026-12-03', '2026-12-04T09:00:00Z', 0, false) && !isBackfilled('2026-12-03', '2026-12-03T20:00:00Z', 0, false))
  check('...and when it cannot tell, the caller says which way: the server holds (true), the app trusts its own rows (false)', isBackfilled('2026-12-03', null, 0, true) && isBackfilled('2026-12-03', '2026-12-04T09:00:00Z', null, true) && !isBackfilled('2026-12-03', null, 0, false))
  {
    // The app's conversion: this machine's own offset at the write's instant (the gate runs where the browser would).
    const at = new Date(2026, 11, 4, 9, 0).toISOString() // 4 Dec, 09:00 LOCAL
    check('the app reads a row typed on the 4th for the 3rd as typed later, and one typed on its day as not', writtenLater({ date: '2026-12-03', updated_at: at }) === true && writtenLater({ date: '2026-12-04', updated_at: at }) === false && writtenLater({ date: '2026-12-03', updated_at: null }) === false)
  }
  const nt = strip(read('src/lib/nutrition-targets.ts'))
  check('both weigh-in reads take the write stamp and mark the reading', (nt.match(/\.select\('date, weight_kg, updated_at'\)/g) ?? []).length === 2 && (nt.match(/backfilled: writtenLater\(/g) ?? []).length === 2)
  check('a weigh-in is stamped on the app\'s clock when written', /updated_at: getAppNow\(metric\.profile_id\)\.toISOString\(\)/.test(strip(read('src/lib/daily-tracking.ts'))))
  const restore = strip(read('src/lib/daily-tracking.ts'))
  check('Undo puts a reading back with ITS OWN write stamp (else noon of its day), never stamped now', /updated_at: previousUpdatedAt \?\? new Date\(`\$\{date\}T12:00:00`\)\.toISOString\(\)/.test(restore))
  const cardU = strip(read('src/components/WeighInCard.tsx'))
  check('...and the card hands it that stamp, for an edit and for a delete', /restoreWeighIn\(profileId, undo\.date, undo\.previousKg, undo\.previousUpdatedAt\)/.test(cardU) && /previousUpdatedAt: previousRow\?\.updated_at \?\? null/.test(cardU) && /previousUpdatedAt: row\.updated_at \?\? null/.test(cardU))
  const server = read('supabase/functions/chat-gemini/index.ts')
  check('the coach\'s server marks a typed-later reading by the same function, holding when it cannot tell', /backfilled: isBackfilled\(r\.date, r\.updated_at \?\? null, typeof context\.utc_offset_minutes === "number" \? context\.utc_offset_minutes : null, true\)/.test(server))
  check('...and the app sends its offset', /utc_offset_minutes: -getAppNow\(profile\.id\)\.getTimezoneOffset\(\)/.test(strip(read('src/components/ChatAssistant.tsx'))))
  check('the card\'s question and the coach\'s card treat a past day as typed later', /current\.anchors, \{ backfilled: day < current\.today \}\)/.test(strip(read('src/components/WeighInCard.tsx'))) && /backfilled: date < picture\.today/.test(strip(read('src/lib/weigh-in-proposal.ts'))))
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

// ---------------------------------------------------------------------------
console.log('\n7. The review\'s small ones (the lead, 5 Dec 2026)')
// ---------------------------------------------------------------------------
{
  const line = strip(read('src/components/exercise/ScreenEditUndoLine.tsx'))
  check('the Undo line speaks when the plan is not loaded yet, never a silent tap', /if \(!profileId \|\| !mesocycle\) \{ setNote\(\{ text: UNDO_NOT_READY, undo: false \}\); arm\(\); return \}/.test(line))
  check('...and when the menu\'s change is gone', /if \(!target \|\| target\.id !== id\) \{ setNote\(\{ text: UNDO_GONE, undo: false \}\); arm\(\); return \}/.test(line))
  publishScreenEdit({ id: 991, at: 1, text: 'Swapped A for B.', note: null } as never)
  const had = lastScreenEdit()?.id === 991
  forgetAllScreenEdits()
  check('a new plan or profile leaves nothing to undo', had && lastScreenEdit() === null)
  check('...App clears it whenever the profile changes', /if \(undoOwner\.current !== undefined && undoOwner\.current !== \(storedProfile\?\.id \?\? null\)\) forgetAllScreenEdits\(\)/.test(strip(read('src/App.tsx'))))
  const stage = strip(read('src/lib/tour-stage.ts'))
  check('a replay asked before the tour loads is kept, from any sender', /window\.addEventListener\(TOUR_REPLAY_EVENT, \(\) => \{ replayWaiting = true \}\)/.test(stage))
  check('...and the tour takes it when it mounts', /if \(profileId && takeWaitingReplay\(\)\) onReplay\(\)/.test(strip(read('src/components/AppTour.tsx'))))
  const own = strip(read('src/components/exercise/OwnWorkoutDay.tsx'))
  check('the tour\'s Start a workout stop shows the chooser and nothing in it starts', /onClickCapture=\{tourShows \? e => \{ e\.preventDefault\(\); e\.stopPropagation\(\) \} : undefined\}/.test(own) && /style=\{tourShows \? \{ pointerEvents: 'none' \} : undefined\}/.test(own))
  check('an iPhone\'s Watch app row says the watch report is there', /'Not on iPhone yet · watch report'/.test(read('src/components/ProfileScreen.tsx')) && !/: 'Android only'/.test(read('src/components/ProfileScreen.tsx')))
}

// ---------------------------------------------------------------------------
console.log('\n8. The review\'s second round (the lead, 5 Dec 2026)')
// ---------------------------------------------------------------------------
{
  check('the coach\'s cards keep the week\'s bound: a day ahead and one more than a week back are refused in words', pastDayRefusal('2026-12-06', '2026-12-05') === "That day hasn't happened yet, so there's nothing to log for it." && pastDayRefusal('2026-11-27', '2026-12-05') === PAST_DAY_TOO_FAR && pastDayRefusal('2026-11-29', '2026-12-05') === null)
  const chat = strip(read('src/components/ChatAssistant.tsx'))
  const steps = chat.slice(chat.indexOf('const resolveAndSaveSteps = async'), chat.indexOf('await logStepsManual(profileId, date, raw)'))
  check('the chat\'s steps refuse at the confirm, before writing', /const refusal = pastDayRefusal\(date, activeSession\.date\)\s*if \(refusal\) return \{ text: refusal \}/.test(steps))
  const prop = strip(read('src/lib/weigh-in-proposal.ts'))
  const exec = prop.slice(prop.indexOf('export async function executeWeighIn'))
  check('the coach\'s weigh-in card refuses at the confirm, before writing', /const refusal = pastDayRefusal\(payload\.date, targetsToday\(profileId\)\)\s*if \(refusal\) return/.test(exec) && exec.indexOf('pastDayRefusal(') < exec.indexOf('upsertDailyMetric('))
  const ps = strip(read('src/components/ProfileScreen.tsx'))
  check('the memory box reads the chat\'s symptom list first: a symptom gets the advice at once', /if \(!hurt && mentionsSymptom\(t\)\) \{ setAskingHurt\(false\); setNote\(\{ ok: true, text: RED_FLAG_ADVICE \}\); return \}/.test(ps) && ps.indexOf('mentionsSymptom(t)') < ps.indexOf('MEMORY_PAIN.test(t)) { setAskingHurt(true)'))
  check('...and the three-way question hears twinge, throbbing, burning, stiff, torn and pulled', ['twinge', 'throbb', 'burning', 'stiff', 'torn', 'pulled'].every(w => ps.includes(w)))
  const card = strip(read('src/components/WeighInCard.tsx'))
  check('a delete with nothing there says so', /setUndoLine\(`Nothing to delete for \$\{dayIn\(date\)\}\.`\)/.test(card))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} tidy-up check(s) FAILED`); process.exit(1) }
console.log('test:tidy-up passed')
