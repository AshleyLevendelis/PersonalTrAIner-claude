// ---------------------------------------------------------------------------
// A COMPOUND THE WEEK-BALANCE PASS ADDS GOES IN WITH THE COMPOUNDS, AND A SMITH LIFT IS A MAIN LIFT (23 Nov 2026, CSCS;
// his Push & Press day: Neutral-Grip Dumbbell Press was added after lateral raises and skull crushers, and the MAIN
// LIFT label went to it over the 90 kg Smith bench that opened the day). Measured on every 8th grid plan: compound
// after muscle isolation 735 days -> 88 of 4,608 (the 88 are knee-rehab days, by design). One exit, at the bottom.
// ---------------------------------------------------------------------------
import { generateExercisePlan, setRandomSource, resetRandomSource, isWeekSupportLeg, withCompoundPlaced } from '../src/lib/exercise-plan'
import { readFileSync } from 'fs'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { dayAnchorExercise } from '../src/lib/session-derive'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import type { Exercise } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail === '' ? '' : ` — ${JSON.stringify(detail).slice(0, 600)}`}`) }
}
const quiet = <T,>(fn: () => T): T => {
  const d = console.debug, w = console.warn, l = console.log
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}
  try { return fn() } finally { console.debug = d; console.warn = w; console.log = l }
}
const en = (n: string) => getExerciseEntry(n)
const isCompound = (n: string) => { const e = en(n); return !!e && (e.mechanics_tier === 'tier1_compound' || e.mechanics_tier === 'tier2_compound') && e.movement_pattern !== 'core' && e.movement_pattern !== 'carry' }
const isLaterWork = (n: string) => { const e = en(n); return !!e && e.mechanics_tier !== 'primer' && !isCompound(n) }

// 1. Every compound the balance pass ADDED, or SWAPPED INTO A SLOT (30 Nov 2026: the swap kept the slot's place), sits before the day's first isolation / finisher / trunk move.
let added = 0, misplaced = 0, pushPressAdds = 0, pressAdds = 0, swappedIn = 0
const bad: string[] = []
const combos = generateAllCombinations().filter((_, i) => i % 16 === 0)
for (const c of combos) {
  const r = quiet(() => { setRandomSource(seededRngFromKey(comboKey(c))); try { return generateExercisePlan(buildProfile(c)) } finally { resetRandomSource() } })
  for (const t of r.constraint_trace.structure_adjusted) {
    const a = /added "(.+?)" to (\w+)/.exec(t.reason)
    const sw = /swapped "(.+?)" for "(.+?)" on (\w+)/.exec(t.reason)
    // A compound that took a compound's slot keeps that slot (withCompoundPlaced): only one that took later work moves.
    const m = a ?? (sw && !isCompound(sw[1]) ? [sw[0], sw[2], sw[3]] : null)
    if (!m || !isCompound(m[1])) continue
    if (!a) swappedIn++
    const day = r.plan.find(d => d.day === m[2])
    const list = day?.exercises ?? []
    const at = list.findIndex(e => e.name === m[1])
    if (at === -1 || !day) continue
    const entry = en(m[1])!
    if (isWeekSupportLeg(day.focus, entry)) continue
    added++
    if (/Push/.test(day.focus) && entry.movement_pattern.endsWith('push')) pushPressAdds++
    if (entry.movement_pattern.endsWith('push')) pressAdds++
    // THE PROPERTY, NOT THE OLD MECHANISM (26 Nov 2026). This read "nothing that is not a compound sits before it",
    // which is what the pass did and also what was wrong with it: on an injured day the rehab drill sits straight after
    // the warm-up, so the only way to satisfy the check was to put the added press AHEAD of the Bird Dog and the bench
    // press. The check was enforcing the defect. What a coach means: the added compound follows the day's other
    // compounds with no isolation, finisher or trunk work between them, and never leads them. Prep in front of the
    // day's first compound (a rehab drill) is not "later work".
    // (Two compounds the pass added to a day that had none follow no compound of the day's own: 25 Dec 2026.)
    const mine = new Set(r.constraint_trace.structure_adjusted.map(o => /added "(.+?)" to (\w+)/.exec(o.reason)).filter(o => o?.[2] === m[2]).map(o => o![1]))
    const firstCompound = list.findIndex((e, i) => i !== at && isCompound(e.name) && !mine.has(e.name))
    const wrong = firstCompound === -1
      ? list.slice(0, at).some(e => isLaterWork(e.name))
      : at < firstCompound || list.slice(firstCompound, at).some(e => isLaterWork(e.name))
    if (wrong) { misplaced++; if (bad.length < 3) bad.push(`${day.focus}: ${list.map(e => e.name).join(' > ')}`) }
  }
}
// RE-ANCHORED 11 Dec 2026: a hypertrophy week's squat day now holds a chest press of its own (the QA walker's fix), so the
// balance pass no longer adds a press to a push day anywhere in this sample (0 of 66; it was the commonest add). Presses
// it adds on other days still reach the rule here; a press on a push day is held by 3a on a constructed day.
check(`1a. the grid sample reaches the pass: compounds were added or swapped in (${added}), presses among them (${pressAdds}; on push days ${pushPressAdds}), swapped into a later slot (${swappedIn})`, added >= 20 && pressAdds >= 5 && swappedIn >= 3, { added, pushPressAdds, pressAdds, swappedIn })
check('1b. none of them sits after isolation, finisher or trunk work', misplaced === 0, { misplaced, bad })

// 2. The label: his day, as drawn on his phone.
const row = (name: string, tier: Exercise['tier']): Exercise => ({ name, sets: 3, reps: '9-11', rest: '90s', tier } as Exercise)
const hisDay = [
  row('Arm Circles', 'tier_0_primer'), row('Smith Machine Bench Press', 'tier_2_secondary'), row('Push Press', 'tier_2_secondary'),
  row('Lateral Raises', 'tier_3_isolation'), row('Skull Crushers', 'tier_3_isolation'), row('Neutral-Grip Dumbbell Press', 'tier_2_secondary'),
]
check('2a. his Push & Press day: the Smith bench that opens it is the main lift', dayAnchorExercise(hisDay)?.name === 'Smith Machine Bench Press', dayAnchorExercise(hisDay)?.name)
// One candidate cannot test a choice: the harder lift still wins when it is the one written first.
const swapped = [hisDay[0], hisDay[5], hisDay[2], hisDay[3], hisDay[4], hisDay[1]]
check('2b. ...and with the dumbbell press first, it is the dumbbell press (a tie goes to the earlier lift)', dayAnchorExercise(swapped)?.name === 'Neutral-Grip Dumbbell Press', dayAnchorExercise(swapped)?.name)
const smithSquat = [row('Leg Swings', 'tier_0_primer'), row('Smith Machine Squat', 'tier_2_secondary'), row('Walking Lunges', 'tier_2_secondary'), row('Leg Extensions', 'tier_3_isolation')]
check('2c. a Smith squat outranks walking lunges written before it would', dayAnchorExercise([smithSquat[0], smithSquat[2], smithSquat[1], smithSquat[3]])?.name === 'Smith Machine Squat')

// 3. THE ONE RULE EVERY REPLACE-IN-PLACE PATH USES (30 Nov 2026, his push day as drawn: the dumbbell press LAST).
const r3 = (name: string, tier: Exercise['tier'], extra: Partial<Exercise> = {}): Exercise => ({ ...row(name, tier), ...extra })
const pushDay = [r3('Arm Circles', 'tier_0_primer'), r3('Barbell Bench Press', 'tier_1_primary'), r3('Shoulder Press Machine', 'tier_2_secondary'),
  r3('Lateral Raises', 'tier_3_isolation'), r3('Straight-Bar Tricep Pushdown', 'tier_3_isolation'), r3('Neutral-Grip Dumbbell Press', 'tier_2_secondary')]
const names = (l: { name: string }[]) => l.map(e => e.name).join(' > ')
const fixed = withCompoundPlaced(pushDay, 5, 'Cable Flyes')
check('3a. a press that took a flye\'s slot goes in after the compounds, before the laterals',
  names(fixed) === 'Arm Circles > Barbell Bench Press > Shoulder Press Machine > Neutral-Grip Dumbbell Press > Lateral Raises > Straight-Bar Tricep Pushdown', names(fixed))
check('3b. a press that took a COMPOUND\'s slot keeps the place it was given', withCompoundPlaced(pushDay, 5, 'Incline Dumbbell Press') === pushDay)
check('3c. an isolation move is never moved', withCompoundPlaced(pushDay, 3, 'Cable Flyes') === pushDay)
const pair = pushDay.map((e, i) => (i === 5 ? { ...e, superset_label: 'B2' } : i === 4 ? { ...e, superset_label: 'B1' } : e))
check('3d. half of a superset is never pulled out of it', withCompoundPlaced(pair, 5, 'Cable Flyes') === pair)
const rehabFirst = [r3('Leg Swings', 'tier_0_primer'), r3('Bird Dog', 'tier_3_isolation'), r3('Barbell Bench Press', 'tier_1_primary'),
  r3('Lateral Raises', 'tier_3_isolation'), r3('Neutral-Grip Dumbbell Press', 'tier_2_secondary')]
check('3e. a rehab drill after the warm-up never pulls the press ahead of the main lift',
  names(withCompoundPlaced(rehabFirst, 4)) === 'Leg Swings > Bird Dog > Barbell Bench Press > Neutral-Grip Dumbbell Press > Lateral Raises', names(withCompoundPlaced(rehabFirst, 4)))

// N3 (the lead's review): a day with NO other compound. The press goes after the rehab drill that opens the day and
// after the main lift, never ahead of either.
const noOther = [r3('Wrist Circles', 'tier_0_primer'), r3('Seated Short-Arc Quad Set', 'tier_3_isolation'), r3('Lateral Raises', 'tier_1_primary'),
  r3('Face Pulls', 'tier_3_isolation'), r3('Neutral-Grip Dumbbell Press', 'tier_2_secondary')]
check('3f. no other compound: after the rehab drill and the main lift, before the isolation after it',
  names(withCompoundPlaced(noOther, 4)) === 'Wrist Circles > Seated Short-Arc Quad Set > Lateral Raises > Neutral-Grip Dumbbell Press > Face Pulls', names(withCompoundPlaced(noOther, 4)))
const noMain = noOther.map(e => (e.name === 'Lateral Raises' ? { ...e, tier: 'tier_3_isolation' as Exercise['tier'] } : e))
check('3g. ...and with no main lift, after the drills that open the day', names(withCompoundPlaced(noMain, 4)) === 'Wrist Circles > Seated Short-Arc Quad Set > Neutral-Grip Dumbbell Press > Lateral Raises > Face Pulls', names(withCompoundPlaced(noMain, 4)))

// 4. Every path that puts a lift into a day calls it (source; the rule itself is section 3). Comments stripped.
const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
const edit = src('../src/lib/mesocycle-edit.ts')
check('4a. the screen and coach swap, and the ban, place a compound by the rule', (edit.match(/withCompoundPlaced\(/g) ?? []).length >= 2
  && /withCompoundPlaced\(clearOrphanedSupersetLabels\([\s\S]{0,120}\), exIndex, slot\.name\)/.test(edit)
  && /withCompoundPlaced\(clearOrphanedSupersetLabels\([\s\S]{0,120}\), idx, oldSlot\.name\)/.test(edit))
const adapt = src('../src/lib/plan-adaptations.ts')
check('4e. S6: an injury or ease-off replacement, and a rebuild replaying his swap, place by the rule', /kept = withCompoundPlaced\(kept, kept\.findIndex\(e => e\.name === sl\.became\), sl\.was\.name\)/.test(adapt)
  && /withCompoundPlaced\(clearOrphanedSupersetLabels\(current\.exercises\.map\([\s\S]{0,80}\), exIndex, slot\.name\)/.test(adapt))
check('4b. rebuild today places each rebuilt compound by the rule', /withCompoundPlaced\(rebuilt, rebuilt\.findIndex\(e => e\.name === r\.to\), r\.from\)/.test(src('../src/lib/session-rebuild.ts')))
check('4c. an added exercise that is a compound is placed by the rule, not the old tier scan', /isPlacedWithCompounds\(entry\)\) return withCompoundPlaced\(\[\.\.\.exercises, slot\], exercises\.length\)/.test(src('../src/lib/session-edit.ts')))
const gen = src('../src/lib/exercise-plan.ts')
check('4d. generation: the balance swap, the balance add, and the press-heavy pull all place by the rule',
  /days\[dayIdx\]\.exercises = withCompoundPlaced\(days\[dayIdx\]\.exercises, exIdx, oldName\)/.test(gen)
  && /if \(at !== -1\) days\[dayIdx\]\.exercises = withCompoundPlaced\(list, at\)/.test(gen)
  && /exercises: withCompoundPlaced\(withPull, withPull\.length - 1\)/.test(gen))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
