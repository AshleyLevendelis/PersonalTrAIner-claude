// ---------------------------------------------------------------------------
// A NEVER-LOGGED LIFT PRICED FROM THE SAME LIFT ON THE OTHER FREE-WEIGHT IMPLEMENT (30 Nov 2026, his push day:
// barbell bench printed at 52.5 kg with Neutral-Grip Dumbbell Press logged at 25 kg x 9-10). related-lift-price.ts is
// asked directly; the card wiring (todays-card-weights.ts, TodayPanel, LoadChip) by source. One exit, at the bottom.
// ---------------------------------------------------------------------------

import { readFileSync } from 'fs'
import { relatedLiftsFor, priceFromRelatedLift, DUMBBELL_PAIR_TO_BARBELL, BARBELL_TO_DUMBBELL_PAIR } from '../src/lib/related-lift-price'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { relatedLiftNote } from '../src/lib/coach-voice'
import { loadSourceLabel } from '../src/components/exercise/LoadChip'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail === '' ? '' : ` — ${JSON.stringify(detail)}`}`) }
}
const E = (n: string) => getExerciseEntry(n)!
const BB = E('Barbell Bench Press'), NG = E('Neutral-Grip Dumbbell Press'), DBB = E('Dumbbell Bench Press')
const INC_BB = E('Incline Barbell Bench Press')
const s = (kg: number, reps: number, extra: object = {}) => ({ weight_kg: kg, reps_completed: reps, ...extra })
check('0. fixtures exist', !!BB && !!NG && !!DBB && !!INC_BB)

// 1. what counts as related
const relBB = relatedLiftsFor(BB).map(e => e.name)
check('1a. barbell bench <- the flat dumbbell presses, neutral grip included', relBB.includes('Neutral-Grip Dumbbell Press') && relBB.includes('Dumbbell Bench Press'), relBB)
check('1b. never a machine, cable or Smith, either way', [BB, NG, DBB].every(t => relatedLiftsFor(t).every(e => !e.equipment.some(q => /machine|cable|smith/i.test(q)))), relatedLiftsFor(DBB).map(e => e.name))
check('1c. never across angles (incline is not flat)', !relBB.some(n => /incline|decline/i.test(n)) && relatedLiftsFor(INC_BB).every(e => /incline/i.test(e.name)), { relBB, inc: relatedLiftsFor(INC_BB).map(e => e.name) })
check('1d. never the same implement', relatedLiftsFor(BB).every(e => !/barbell/i.test(e.name)))

// 2. his push day: 25 kg per hand x 9-10 prices bench above the printed 52.5, on the light side
const his = [{ entry: NG, daysAgo: 7, sets: [s(24, 10), s(25, 9), s(25, 10)] }]
const p = priceFromRelatedLift(BB, '6-8', 52.5, his)
check('2a. raised from 52.5, to a real 2.5 kg step', p != null && p.kg > 52.5 && p.kg % 2.5 === 0, p)
// The low end: 25 x 10 -> 33.3 per hand, pair 66.7, x1.1 = 73.3 to the bar; 8 reps with two left is 76.9% -> 56.4.
check('2b. the conversion is the low end (55, never the pair x1.25)', p?.kg === 55, p)
check('2c. it names what it came from', p?.fromName === 'Neutral-Grip Dumbbell Press' && p.fromKg === 25 && p.fromPerHand, p)
check('2d. the ratios are the published low ends', DUMBBELL_PAIR_TO_BARBELL === 1.1 && BARBELL_TO_DUMBBELL_PAIR === 0.8)

// 3. where it must stay out
check('3a. a related lift that reads LIGHTER changes nothing', priceFromRelatedLift(BB, '6-8', 52.5, [{ entry: NG, daysAgo: 7, sets: [s(14, 10)] }]) === null)
check('3b. a log older than 8 weeks says nothing', priceFromRelatedLift(BB, '6-8', 52.5, [{ entry: NG, daysAgo: 60, sets: [s(25, 10)] }]) === null
  && priceFromRelatedLift(BB, '6-8', 52.5, [{ entry: NG, daysAgo: 55, sets: [s(25, 10)] }]) != null)
check('3c. warm-ups, bodyweight and 16+ rep sets are not evidence', priceFromRelatedLift(BB, '6-8', 52.5, [{ entry: NG, daysAgo: 7, sets: [s(30, 10, { is_warmup: true }), s(30, 16), s(0, 10, { is_bodyweight: true })] }]) === null)
check('3d. a timed prescription is not priced', priceFromRelatedLift(BB, '30s', 20, his) === null)
check('3e. never past a stated kit limit', (priceFromRelatedLift(DBB, '8-10', 10, [{ entry: BB, daysAgo: 7, sets: [s(80, 8)] }], 20)?.kg ?? 0) <= 20
  && (priceFromRelatedLift(DBB, '8-10', 10, [{ entry: BB, daysAgo: 7, sets: [s(80, 8)] }])?.kg ?? 0) > 20)

// 4. barbell -> dumbbells: per hand, at the 0.8 end. 80 x 8 -> e1rm 101.3 -> pair 81 -> 40.5 per hand -> 10 reps two
// left (12 to failure, 72.6%) = 29.4 -> 29 per hand on 1 kg dumbbell steps... read off the implement's own step.
const toDb = priceFromRelatedLift(DBB, '8-10', 10, [{ entry: BB, daysAgo: 7, sets: [s(80, 8)] }])
check('4. barbell -> dumbbells is per hand and lighter than half the bar', toDb != null && toDb.kg < 40 && toDb.kg > 20 && !toDb.fromPerHand, toDb)

const CG = E('Close-Grip Bench Press')
const cg = priceFromRelatedLift(CG, '6-8', 20, his)
check('4b. a lighter variant keeps its own discount (close-grip under flat bench)', !!CG && cg != null && p != null && cg.kg < p.kg, { cg, p })

// 5. the words
check('5a. the note names the lift, the set and per hand', relatedLiftNote({ kg: 55, fromName: 'Neutral-Grip Dumbbell Press', fromKg: 25, fromReps: 9, fromPerHand: true })
  === 'From your Neutral-Grip Dumbbell Press (25 kg per hand × 9): about 55 kg here to start. Go up if it moves fast.')
check('5b. the chip says it is from a related lift, never "from your last session"', loadSourceLabel('related_lift') === 'from a related lift')

// 6. the card is wired: only when this lift has no log of its own, never over a setup number, and labelled
const strip = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
const card = strip('../src/lib/todays-card-weights.ts')
check('6a. asked only when the lift\'s own log has nothing', /if \(rec \|\| ex\.suggested_load_kg == null\) return \[ex\.name, rec, 'load'\]/.test(card) && /relatedLiftPriceFor\(/.test(card))
check('6b. a setup number stands', /ex\.load_source === 'known_weight' \? null/.test(card))
check('6c. the related number reaches the row with its note', /nextLoads\[name\] = r\.kg/.test(card) && /relatedLiftNote\(r\)/.test(card)
  && /load_source: 'related_lift' as const, load_source_from: relatedFrom/.test(card))
const panel = strip('../src/components/exercise/TodayPanel.tsx')
check('6d. the chip reads "related_lift", ahead of "logged"', panel.indexOf("?.related) return 'related_lift'") > 0 && panel.indexOf("?.related) return 'related_lift'") < panel.indexOf("!= null) return 'logged'"))
check('6e. today\'s row carries the source and the lift it came from (the coach reads the row)', /notes: progressionNotes/.test(panel))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
