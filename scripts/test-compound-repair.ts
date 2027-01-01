// ---------------------------------------------------------------------------
// test:compound-repair — A PLAN ALREADY SAVED PUTS ITS COMPOUNDS WITH THE COMPOUNDS (beta prep (a), 3 Dec 2026; CSCS,
// mine). His push day kept Neutral-Grip Dumbbell Press after Lateral Raises and the pushdown until the day was edited;
// on open it now moves up by the edit paths' own rule, today's started session excepted, and nothing but the order moves.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { placeSavedCompounds } from '../src/lib/compound-repair'
import { moveExerciseInSession } from '../src/lib/session-edit'
import type { MesocycleWeek, UserProfile } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) } }
const ex = (name: string, tier: string, extra: Record<string, unknown> = {}) => ({ name, sets: 3, reps: '8-10', rest: '90s', tier, suggested_load_kg: 20, ...extra })
const pushDay = (day: string, extra: Record<string, unknown> = {}) => ({
  day, focus: 'Push', exercises: [
    ex('Arm Circles', 'primer'), ex('Barbell Bench Press', 'tier_1_primary'), ex('Overhead Press', 'tier_2_secondary'),
    ex('Lateral Raises', 'tier_3_accessory'), ex('Straight-Bar Tricep Pushdown', 'tier_3_accessory'), ex('Neutral-Grip Dumbbell Press', 'tier_2_secondary', extra),
  ],
})
const week = (n: number, days: unknown[]) => ({ week_number: n, label: `Week ${n}`, days }) as unknown as MesocycleWeek
const names = (w: MesocycleWeek, d = 0) => w.days[d].exercises.map(e => e.name)

console.log('\n1. His push day: the press moves up to follow the compounds')
{
  const weeks = [week(1, [pushDay('Monday')]), week(2, [pushDay('Monday')])]
  const { next, changed } = placeSavedCompounds(weeks)
  const order = names(next[0])
  check(`the press now comes before the raises and the pushdown: ${order.join(' > ')}`,
    order.indexOf('Neutral-Grip Dumbbell Press') !== -1 && order.indexOf('Neutral-Grip Dumbbell Press') < order.indexOf('Lateral Raises'), order)
  check('...and after the main lift and the warm-up', order[0] === 'Arm Circles' && order.indexOf('Barbell Bench Press') < order.indexOf('Neutral-Grip Dumbbell Press'), order)
  check('both weeks are returned to be saved', changed.length === 2, changed.length)
  const before = weeks[0].days[0].exercises, after = next[0].days[0].exercises
  check('only the order moved: the same exercise objects, sets, reps and weights', before.length === after.length && before.every(e => after.includes(e)))
  check('the saved weeks passed in are not changed', names(weeks[0])[5] === 'Neutral-Grip Dumbbell Press')
}

console.log('\n2. A plan that already agrees costs nothing; supersets and today\'s started session are left alone')
{
  const { next } = placeSavedCompounds([week(1, [pushDay('Monday')])])
  const again = placeSavedCompounds(next)
  check('a second open changes nothing', again.changed.length === 0 && again.next[0] === next[0])
  const ss = placeSavedCompounds([week(1, [pushDay('Monday', { superset_label: 'A' })])])
  check('a press in a superset keeps its pair\'s place', ss.changed.length === 0)
  // THE CURRENT PLAN WEEK IS LEFT ALONE (the lead's review of b1575ff, MUST 5): it holds today's row, a session moved
  // onto today, one pulled in by "Train anyway" and anything logged today; next week is put right.
  const today = placeSavedCompounds([week(3, [pushDay('Monday'), pushDay('Thursday')]), week(4, [pushDay('Monday')])], 3)
  check('no day of the current plan week is redrawn, the next week is', names(today.next[0], 0)[5] === 'Neutral-Grip Dumbbell Press' && names(today.next[0], 1)[5] === 'Neutral-Grip Dumbbell Press' && names(today.next[1], 0)[5] !== 'Neutral-Grip Dumbbell Press', [names(today.next[0], 0), names(today.next[0], 1), names(today.next[1], 0)])
  const carry = placeSavedCompounds([week(1, [{ day: 'Monday', focus: 'Squat & Carry', exercises: [ex('Barbell Squats', 'tier_1_primary'), ex('Suitcase Carry', 'tier_3_accessory'), ex('Dumbbell Reverse Lunge', 'tier_2_secondary')] }])])
  check('a carry the generator put after the main lift is not treated as isolation work', carry.changed.length === 0)
}

console.log('\n2b. HIS OWN ORDER STANDS (the lead\'s sweep of 3 Dec 2026): a compound he moves after the isolation work stays')
{
  const profile = { age: 30, gender: 'male', weight_kg: 80, equipment_access: 'full_gym', injuries: [], training_style: 'bodybuilding',
    training_experience: 'intermediate', session_duration_preference: '45-60', training_days: [], concurrent_activities: [], exercise_exclusions: [] } as unknown as UserProfile
  // A plan the repair has already put right: the press sits with the compounds, in a future week (week 4; week 3 is live).
  const fixed = placeSavedCompounds([week(3, [pushDay('Monday')]), week(4, [pushDay('Monday')])], 3).next
  const order = names(fixed[1])
  const press = order.indexOf('Neutral-Grip Dumbbell Press')
  // He browses week 4 and moves the press down, below the raises and the pushdown, by the one move every surface uses.
  let plan = fixed
  for (let at = press; at < order.length - 1; at++) {
    const r = moveExerciseInSession({ mesocycle: plan, profile, weekNumber: 4, dayName: 'Monday', fromIndex: at, toIndex: at + 1, scope: 'today' })
    plan = r.mesocycle
  }
  const his = names(plan[1])
  check(`his move is made: the press is last again (${his.join(' > ')})`, his[his.length - 1] === 'Neutral-Grip Dumbbell Press', his)
  check('...and the day carries his order', plan[1].days[0].order_set_by_person === true)
  const reopened = placeSavedCompounds(plan, 3)
  check('...and opening the app again leaves it where he put it (nothing to save)', names(reopened.next[1])[his.length - 1] === 'Neutral-Grip Dumbbell Press' && reopened.changed.length === 0, { order: names(reopened.next[1]), changed: reopened.changed.length })
  const twice = placeSavedCompounds(reopened.next, 4)
  check('...and still when that week becomes the live one and the next opens', names(twice.next[1])[his.length - 1] === 'Neutral-Grip Dumbbell Press')
  check('a day he never re-ordered is still put right (the mark is per day, not per plan)', names(placeSavedCompounds([week(5, [pushDay('Monday')]), plan[1]], 3).next[0])[5] !== 'Neutral-Grip Dumbbell Press')
}

console.log('\n3. The app runs it when a plan opens, and saves what moved')
{
  const app = readFileSync('src/App.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
  const at = app.indexOf('placeSavedCompounds(')
  const body = at === -1 ? '' : app.slice(at, at + 900)
  check('App calls placeSavedCompounds on open', at !== -1)
  check('...in ONE pass with the warm-up repricing, skipping the current plan week', /placeSavedCompounds\(primed\.next, liveWeek\)/.test(app) && /const tidied = \(from: MesocycleWeek\[\], now: UserProfile\) => \{\s*const primed = repricePrimerSlots\(from, now\)/.test(app) && /writeForApp\(profileId, planNow\(profileId\), \{ profile \}, async \(from, who\) => tidied\(from, who\.profile\)\)/.test(app))
  check('...with ONE save of the weeks either changed, and a visible line if it fails', /\? \{ next: ordered\.next, value: null \} : null/.test(body) && (body.slice(0, body.indexOf('setAdaptationMessages(')).match(/writeForApp\(|save[A-Z]\w*\(/g) ?? []).length === 1 && /setAdaptationMessages\(/.test(body), body.slice(0, 300))
  check('...and the old separate primer effect is gone (one save, not two)', (app.match(/repricePrimerSlots\(/g) || []).length === 1)
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('A saved plan puts its compounds with the compounds.')
