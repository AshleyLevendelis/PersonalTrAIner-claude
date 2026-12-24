// ---------------------------------------------------------------------------
// test:class-day-heavy — his ruling of 20 Dec 2026, "Heavy on class days" (Builder S1; it reverses his 6 Sep "lighter
// sessions on class days" for a HARD sport). Hard days hard, easy days easy: the week's heavy leg sessions go ON the hard
// class days, the days either side light; an easy class keeps the lighter session.
//   [1] the placement, on constructed weeks (hard-days.ts placeLegDaysForHardSport)
//   [2] generated plans: the panel's Muay Thai persona, and a grid sample against measured ceilings
//   [3] the session note's line (classDayLiftLine) and where the screens draw it
//   [4] the coach: a hard class the same day as heavy legs is no clash; the day before still is; an easy class still is
//   [5] the readers of the 6 Sep rule were moved with it
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { placeLegDaysForHardSport, classDayLiftLine, hardDaysOf, hardDayFaults, isHeavyLegDay, dayIndex, hardSportDays } from '../src/lib/hard-days'
import { generateMesocycle, setRandomSource, resetRandomSource, isLegMainTrack } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { CLASS_DAY_LIFT_WORDS } from '../src/lib/coach-voice'
import { dayBriefOf } from '../src/lib/days-ahead'
import { buildDaysAround } from '../src/lib/days-around'
import { beforeFindings } from '../src/lib/coach-findings'
import { buildCtx } from './standards-panel/run'
import { PERSONAS } from './standards-panel/personas'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import { SHAPES, profileFor, readWeek } from './measure-class-day-heavy'
import type { ConcurrentActivity, WorkoutDay } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 400)}` : ''}`) }
}
const quiet = <T>(f: () => T): T => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return f() } finally { console.log = l; console.warn = w } }
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')
const MT = (days: string[], intensity = 0.8, timeOfDay: ConcurrentActivity['timeOfDay'] = 'evening'): ConcurrentActivity[] => [{ name: 'Muay Thai', days, intensity, movement_demands: ['striking', 'knee_dominant', 'conditioning'], timeOfDay }]
const YOGA: ConcurrentActivity[] = [{ name: 'Yoga', days: ['Tuesday', 'Thursday'], intensity: 0.3, movement_demands: [] }]
const leg = (t: string) => isLegMainTrack(t)

console.log('\n[1] The placement, on constructed weeks')
{
  // The panel persona's shape: combat, conditioning, four days; the split as the generator writes it.
  const days = ['Monday', 'Tuesday', 'Thursday', 'Friday']
  const split = ['Full Body Power', 'Push & Press', 'Pull & Hinge', 'Conditioning & Core']
  const out = placeLegDaysForHardSport(days, split, MT(['Tuesday', 'Thursday']), leg)
  check('1a. classes Tue/Thu, lifting Mon/Tue/Thu/Fri: both leg sessions go on the class days', out[1] === 'Full Body Power' && out[2] === 'Pull & Hinge', out)
  check('1b. ...the other tracks keep their order on the days left (press Monday, conditioning Friday)', out[0] === 'Push & Press' && out[3] === 'Conditioning & Core', out)
  check('1c. ...the same tracks, none added or lost', [...out].sort().join() === [...split].sort().join())
  check('1d. no sport: the tracks come back exactly as given', placeLegDaysForHardSport(days, split, [], leg).join() === split.join())
  check('1e. an easy class (yoga, effort 0.3): untouched here (the 6 Sep lighter-session reorder keeps it)', placeLegDaysForHardSport(days, split, YOGA, leg).join() === split.join())
  check('1f. combat more than twice a week counts as hard whatever the stated effort', placeLegDaysForHardSport(days, split, MT(['Tuesday', 'Thursday', 'Saturday'], 0.5), leg).join() !== split.join())
  // Leg tracks keep their own order: squat before hinge as the split wrote them.
  const ul = ['Push & Press', 'Squat & Carry', 'Upper Pull & Core', 'Hinge & Legs']
  const ulOut = placeLegDaysForHardSport(days, ul, MT(['Tuesday', 'Thursday']), leg)
  check('1g. leg tracks keep their own order (squat day before hinge day)', ulOut[1] === 'Squat & Carry' && ulOut[2] === 'Hinge & Legs', ulOut)
  check('1h. ...and it moved: the hinge day left Friday (the day after Thursday\'s class) for Thursday', ul[3] === 'Hinge & Legs' && ulOut[3] === 'Upper Pull & Core', ulOut)
  const right = ['Push & Press', 'Squat & Carry', 'Hinge & Legs', 'Upper Pull & Core']
  check('1h2. a week already right is left exactly as it was', placeLegDaysForHardSport(days, right, MT(['Tuesday', 'Thursday']), leg).join() === right.join())
  // Impossible: he lifts only between his classes. Two leg tracks over Mon/Wed/Fri: Mon+Fri (two pairs) beats any pair
  // holding Wednesday (three).
  const between = placeLegDaysForHardSport(['Monday', 'Wednesday', 'Friday'], ['Full Body Power', 'Full Body Power', 'Conditioning & Core'], MT(['Tuesday', 'Thursday']), leg)
  check('1i. lifting only between the classes: the best spread (legs Monday and Friday, Wednesday light)', between.join() === 'Full Body Power,Conditioning & Core,Full Body Power', between)
  // The week is read round: a Sunday class makes Monday its next day.
  const round = placeLegDaysForHardSport(['Monday', 'Wednesday', 'Friday', 'Saturday'], ['Squat & Carry', 'Push & Press', 'Upper Pull & Core', 'Push & Press'], [{ name: 'Football', days: ['Sunday'], intensity: 0.8, movement_demands: ['running'] }], leg)
  check('1j. a Sunday class: the leg day leaves Monday (the week read round) and Saturday', round[0] !== 'Squat & Carry' && round[3] !== 'Squat & Carry' && round.includes('Squat & Carry'), round)
  // Three classes, two leg tracks: on two class days, three hard days.
  const three = placeLegDaysForHardSport(['Monday', 'Tuesday', 'Thursday', 'Saturday'], ['Squat & Carry', 'Push & Press', 'Hinge & Legs', 'Upper Pull & Core'], MT(['Tuesday', 'Thursday', 'Saturday']), leg)
  const threeHard = new Set([1, 3, 5, ...three.map((t, i) => (leg(t) ? [0, 1, 3, 5][i] : -1)).filter(i => i >= 0)])
  check('1k. three classes, two leg tracks: both on class days, three hard days, none in a row', threeHard.size === 3 && !hardDayFaults(threeHard).over && hardDayFaults(threeHard).backToBack.length === 0, three)
  // The ruling's core, where the spread alone would not ask for it: one class (Thursday), lifting Mon/Tue/Thu, the squat
  // day on Monday. Monday is no pair with Thursday, so only "on a class day" moves it: legs and class together, two hard
  // days become one.
  const onto = placeLegDaysForHardSport(['Monday', 'Tuesday', 'Thursday'], ['Squat & Carry', 'Push & Press', 'Upper Pull & Core'], MT(['Thursday']), leg)
  check('1m. a leg day moves ONTO the class day even when where it was made no pair (hard days 2 -> 1)', onto[2] === 'Squat & Carry' && onto[0] !== 'Squat & Carry', onto)
  // Stability: a Saturday class, lifting Mon-Thu, none of it next to Saturday. Every place is as good as every other, so the
  // squat day stays where the split put it.
  const still = ['Squat & Carry', 'Push & Press', 'Upper Pull & Core', 'Push & Press']
  check('1n. when every place is as good, the leg day stays where the split put it', placeLegDaysForHardSport(['Monday', 'Tuesday', 'Wednesday', 'Thursday'], still, MT(['Saturday']), leg).join() === still.join())
  check('1l. a week of only leg tracks cannot move (nothing to place)', placeLegDaysForHardSport(days, ['Full Body Strength', 'Full Body Strength', 'Full Body Strength', 'Full Body Strength'], MT(['Tuesday', 'Thursday']), leg).every(t => t === 'Full Body Strength'))
}

console.log('\n[2] Generated plans')
{
  const p22 = buildCtx(PERSONAS.find(p => p.id === 'P22')!)
  const loading = p22.weeks.filter(w => !w.is_deload && w.days.some(d => d.exercises.length > 0))
  const acts = p22.profile.concurrent_activities
  const legDays = loading.map(w => w.days.filter(d => isHeavyLegDay(d)).map(d => d.day))
  check('2a. P22 (Muay Thai Tue/Thu): every loading week has its heavy leg days on Tuesday and Thursday only', loading.length > 8 && legDays.every(ds => ds.length >= 1 && ds.every(d => d === 'Tuesday' || d === 'Thursday')), legDays.slice(0, 3))
  const reads = loading.map(w => { const h = hardDaysOf(w.days, acts, false); return { n: h.size, b2b: hardDayFaults(h).backToBack.length } })
  check('2b. ...two or three hard days a week, never two in a row (it was four, in two back-to-back pairs)', reads.every(r => r.n <= 3 && r.b2b === 0), reads.slice(0, 3))
  const mon = loading[0].days.find(d => d.day === 'Monday'), fri = loading[0].days.find(d => d.day === 'Friday')
  check('2c. ...the days either side are light (Monday and Friday hold no heavy leg lift)', !!mon && !!fri && !isHeavyLegDay(mon) && !isHeavyLegDay(fri), [mon?.focus, fri?.focus])
  // A grid sample (every third of the measurement's 96 combinations) against ceilings measured on 20 Dec 2026 (shape A,
  // the panel's week on every style, goal and level): before the ruling 1.38 back-to-back pairs a week, 42.7% of weeks
  // over three hard days, 1.38 heavy leg days next to a class a week; after, on the full 96: 0.33, 2.1%, 0.33 (what is
  // left is a split holding three leg days over two class days, so one sits next to a class).
  const shapeA = SHAPES[0]
  const combos = generateAllCombinations().filter((_, i) => i % 97 === 0).filter((_, i) => i % 3 === 0)
  let weeks = 0, over = 0, b2b = 0, legNext = 0, legOn = 0
  for (const c of combos) {
    const meso = quiet(() => { setRandomSource(seededRngFromKey(`classday|${shapeA.key}|${comboKey(c)}`)); try { return generateMesocycle(profileFor(buildProfile(c), shapeA)) } finally { resetRandomSource() } })
    for (const w of meso) {
      if (w.is_deload || !w.days.some(d => d.exercises.length > 0)) continue
      const r = readWeek(w.days, shapeA.sport, false)
      weeks++; over += r.over ? 1 : 0; b2b += r.backToBack; legNext += r.legNextToClass; legOn += r.legOnClass
    }
  }
  console.log(`   grid sample: ${combos.length} plans, ${weeks} loading weeks; over three ${over}, back-to-back pairs ${b2b}, heavy legs next to a class ${legNext}, on a class day ${legOn}`)
  check('2d. grid sample: back-to-back hard pairs under 0.5 a week (1.38 before)', weeks > 200 && b2b / weeks < 0.5, { b2b, weeks })
  check('2e. ...weeks over three hard days under 5% (42.7% before)', weeks > 200 && over / weeks < 0.05, { over, weeks })
  check('2f. ...heavy leg days next to a class under 0.5 a week (1.38 before), and more of them on a class day than next to one', weeks > 200 && legNext / weeks < 0.5 && legOn > 2 * legNext, { legNext, legOn, weeks })
  // The easy class keeps the 6 Sep rule: a lighter track on its days where the week has one.
  const yogaP = profileFor(buildProfile(generateAllCombinations()[5]), SHAPES[7])
  const yogaWeek = quiet(() => { setRandomSource(seededRngFromKey('classday|yoga')); try { return generateMesocycle(yogaP) } finally { resetRandomSource() } }).find(w => !w.is_deload)!
  const tue = yogaWeek.days.find(d => d.day === 'Tuesday'), thu = yogaWeek.days.find(d => d.day === 'Thursday')
  check('2g. an easy class keeps the lighter session on at least one of its days (the 6 Sep rule)', [tue, thu].some(d => !!d && !isHeavyLegDay(d)), [tue?.focus, thu?.focus])
}

console.log('\n[3] The session note\'s line')
{
  const squat: WorkoutDay = { day: 'Tuesday', focus: 'Squat & Carry', exercises: [{ name: 'Barbell Squats', sets: 4, reps: '5-8', rest: '120s', tier: 'tier_1_primary' }] } as never
  const press: WorkoutDay = { ...squat, exercises: [{ name: 'Barbell Bench Press', sets: 4, reps: '5-8', rest: '120s', tier: 'tier_1_primary' }] } as never
  check('3a. heavy legs on a hard evening class day: lift earlier, class later', classDayLiftLine(squat, MT(['Tuesday', 'Thursday'])) === CLASS_DAY_LIFT_WORDS.later('Muay Thai'))
  check('3b. ...a morning class asks for a gap instead (it cannot come later)', classDayLiftLine(squat, MT(['Tuesday'], 0.8, 'morning')) === CLASS_DAY_LIFT_WORDS.morningClass('Muay Thai'))
  check('3c. no line on a day without a class, on a press day, in a deload, or with an easy class',
    classDayLiftLine({ ...squat, day: 'Monday' }, MT(['Tuesday'])) === null && classDayLiftLine(press, MT(['Tuesday'])) === null
    && classDayLiftLine(squat, MT(['Tuesday']), true) === null && classDayLiftLine(squat, YOGA) === null)
  check('3d. the words name the sport and say lift earlier, class later', /^Muay Thai today too: lift earlier in the day and go to class later/.test(CLASS_DAY_LIFT_WORDS.later('Muay Thai')))
  for (const [file, name] of [['src/components/exercise/TodayPanel.tsx', 'today\'s card'], ['src/components/exercise/ProgramBrowse.tsx', 'the program view']] as const) {
    const src = strip(readFileSync(file, 'utf8'))
    check(`3e. ${name} draws the line from classDayLiftLine( with the plan's activities`, /classDayLiftLine\(\{ day: \w+, exercises:/.test(src) && /concurrent_activities/.test(src.slice(src.indexOf('classDayLiftLine('), src.indexOf('classDayLiftLine(') + 300)) && /data-testid="class-day-lift-note"/.test(src))
  }
}

console.log('\n[4] The coach')
{
  const squat: WorkoutDay = { day: 'Tuesday', focus: 'Squat & Carry', exercises: [{ name: 'Barbell Squats', sets: 4, reps: '5-8', rest: '120s', tier: 'tier_1_primary', suggested_load_kg: 80 }] } as never
  const brief = dayBriefOf(squat, 'Tuesday', MT(['Tuesday', 'Thursday']))
  check('4a. the day brief marks a hard class on a heavy leg day as the plan\'s own (withHeavyLegsByDesign)', brief.heavyLegs && brief.hardActivities.includes('Muay Thai') && (brief.withHeavyLegsByDesign ?? []).includes('Muay Thai'), brief)
  const easyCombat: ConcurrentActivity[] = [{ name: 'Boxing', days: ['Tuesday'], intensity: 0.4, movement_demands: ['striking'] }]
  const easyBrief = dayBriefOf(squat, 'Tuesday', easyCombat)
  check('4b. ...an easy combat class (leg-taxing, not hard) is not marked', easyBrief.hardActivities.includes('Boxing') && !easyBrief.withHeavyLegsByDesign, easyBrief)
  // The coach's clash (coach-findings.ts, 22 Dec 2026), asked of Tuesday's squat day.
  const clash = async (classes: ConcurrentActivity[]) => {
    const found = await beforeFindings({ profileId: 'p', today: '2026-12-22', liveWeek: 1, liveWeekPlan: [], mesocycle: [], planCreatedAt: undefined, currentWeek: undefined, profile: { concurrent_activities: classes } as never, trainedDates: [] },
      { days: { '2026-12-22': squat }, recentSets: [] })
    return found.find(f => f.id === 'class_clash')?.data as { when?: string; activity?: string } | undefined
  }
  const same = await clash(MT(['Tuesday']))
  check('4c. a hard class the same day as heavy legs is no clash', !same, same)
  const easy = await clash(easyCombat)
  check('4d. an easy leg-taxing class the same day still is', easy?.when === 'same_day' && easy.activity === 'Boxing', easy)
  const after = await clash(MT(['Monday']))
  check('4e. heavy legs the day after a hard class still is a clash', after?.when === 'day_before' && after.activity === 'Muay Thai', after)
  const around = (cls: ConcurrentActivity[]) => buildDaysAround([
    { date: '2026-12-21', weekday: 'Monday', day: null, deload: false },
    { date: '2026-12-22', weekday: 'Tuesday', day: squat, deload: false },
    { date: '2026-12-23', weekday: 'Wednesday', day: null, deload: false },
  ], cls)
  check('4f. the coach\'s next days: a hard class the same day as heavy legs is not listed as a clash', !/same day as heavy legs/.test(around(MT(['Tuesday']))), around(MT(['Tuesday'])))
  check('4g. ...an easy leg-taxing class the same day is', /Boxing on the same day as heavy legs/.test(around(easyCombat)))
  check('4h. ...a hard class the day before heavy legs is', /Muay Thai today is the day before heavy legs|day before heavy legs/.test(around(MT(['Monday']))), around(MT(['Monday'])))
}

console.log('\n[5] The readers of the 6 Sep rule')
{
  const gen = strip(readFileSync('src/lib/exercise-plan.ts', 'utf8'))
  check('5a. the generator hands the 6 Sep reorder the EASY classes only, then places the leg days for the hard ones',
    /reorderTracksForClassDays\(availableDays, baseSplit, easyClassDays\)/.test(gen) && /filter\(a => !activityCountsAsLoad\(a\)\)/.test(gen) && /placeLegDaysForHardSport\(availableDays\.map\(d => d\.day\), easyPlaced, profile\.concurrent_activities, isLegMainTrack\)/.test(gen))
  const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
  check('5b. the sport card: a hard sport says the heavy leg sessions land on its days, and drops the "heavy one on a class night" warning',
    /hardSport \? \{ unavoidable: \[\] as string\[\] \}/.test(chat) && /your heavy leg sessions land on \$\{days\.join\(' and '\)\}/.test(chat))
  const prompt = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
  check('5c. the coach is told: a hard sport gets the heavy leg sessions ON its class days, never called a clash',
    /A HARD sport \(a stated hard effort, or combat more than twice a week\) gets its heavy leg sessions ON the class days/.test(prompt) && /never call heavy legs on a hard class day a clash/.test(prompt) && !/so the LIGHTER gym sessions fall on the class days/.test(prompt))
  const why = readFileSync('supabase/functions/_shared/app-decisions.ts', 'utf8')
  check('5d. the why-sheet has the ruling\'s line, anchored on the placement', /token: 'export function placeLegDaysForHardSport'/.test(why) && /heavy leg sessions go on your class days/.test(why))
}

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
