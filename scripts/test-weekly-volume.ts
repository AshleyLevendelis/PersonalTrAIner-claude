// EACH MUSCLE'S WEEK HAS ONE OWNER (wave 2, 26 Dec 2026; docs/plans/weekly-volume-owner.md): the ledger, the band, the
// block's owner on constructed days that bind, and seeded people the measure found at both ends. Invented people only.
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BIG_MUSCLES, directMuscles, liftingDayCount, muscleShare, volumeBand, volumeExcess, volumeGaps, weekLedger, type VolumeBand } from '../src/lib/weekly-volume'
import { settleBlockVolume, type VolumeRules } from '../src/lib/block-volume'
import { EXERCISE_DATABASE, getExerciseEntry, getVolumeRole } from '../src/lib/exercise-db'
import { compare } from './nobody-worse/compare'
import { describeEditImpact } from '../src/lib/session-balance-cost'
import { scorePlan } from '../src/lib/quality-score'
import { beginnerWorkingSets, settleRebuiltVolume, getConstrainedPool, getRoleSetCeiling, getRoleSetFloor, getSplitForDays, sessionSetCap, legDayHolds } from '../src/lib/exercise-plan'
import { estimateRequiredDaySeconds, getSessionMaximumSeconds } from '../src/lib/session-duration'
import { effectiveRecoveryCapacity } from '../src/lib/concurrent-activity'
import { recountWeekSetsHeld } from '../src/lib/late-pregnancy-hold'
import { treeAt, buildPlan } from './nobody-worse/measure'
import { volumePerson } from './weekly-volume/people'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name} ${detail === undefined ? '' : JSON.stringify(detail).slice(0, 400)}`) } }
const E = (n: string) => getExerciseEntry(n)!, near = (a: number, b: number) => Math.abs(a - b) < 1e-9

const row = (name: string, sets: number, o: any = {}) => ({ name, sets, reps: '10-12', rest: '60s', substitution: '', tier: getVolumeRole(E(name)) === 'main' ? 'tier_1_primary' : 'tier_2_secondary', ...o })
const day = (d: string, rows: any[], focus = 'Full Body Power') => ({ day: d, focus, exercises: rows })
const block = (make: () => any[], n = 3) => [...Array(n)].map((_, i) => ({ week_number: i + 1, block_number: 1, week_in_block: i + 1, is_deload: false, days: make() })) as any[]
const allReach = directMuscles(EXERCISE_DATABASE as any)
const band = (o: Partial<VolumeBand> = {}): VolumeBand => ({ ...volumeBand({ fitness_goal: 'fat_loss', session_duration_preference: '45-60', training_experience: 'intermediate', recovery_capacity: 'high' } as any, 3, allReach), ...o })
const rules = (o: Partial<VolumeRules> = {}): VolumeRules => ({ band: band(), maxSeconds: 3600, setCap: Infinity, neverGrow: false, neverAdd: false, threes: true, required: new Set(), roleOf: (ex, x) => (ex.in_main_place ? 'main' : getVolumeRole(x)!), roleFloor: getRoleSetFloor, roleCeiling: r => getRoleSetCeiling(r, false), workingSets: beginnerWorkingSets, dayKeepsItsWork: () => true, ...o })
const setsOf = (w: any, d: string, name: string): number => w.days.find((x: any) => x.day === d)?.exercises.find((e: any) => e.name === name)?.sets ?? 0
const only = (floor: number, m: string) => Object.fromEntries(BIG_MUSCLES.map(x => [x, x === m ? floor : 0])) as VolumeBand['floor']

void (async () => {
  console.log('\n1. The one count')
  const l = weekLedger([day('Mon', [row('Barbell Bench Press', 4), row('Band Pull-Aparts', 2, { tier: 'tier_0_primer' }), row('Jump Rope', 5), row('Romanian Deadlifts', 3)])] as any)
  check('the first muscle counts a set and the others half', near(l.chest, 4) && near(l.triceps, 2) && near(l.shoulders, 2) && near(l.hamstrings, 3) && near(l.glutes, 1.5), l)
  check('warm-up drills, cardio rounds and jump blocks count nothing', near(l.quads, 0) && near(l.calves, 0) && near(weekLedger([day('Mon', [row('Barbell Squats', 3, { jump_block: true })])] as any).quads, 0), l)
  check('every deadlift is a hamstring set whatever bar is in the hands', ['Deadlifts', 'Sumo Deadlift', 'Kettlebell Deadlift', 'Suitcase Deadlift', 'Trap Bar Deadlift', 'Kettlebell Swing (Heavy)'].every(n => muscleShare(E(n)).hamstrings === 1))
  check('a squat is no hamstring set, a carry no back set, a woodchop no shoulder set, a shrug half a back set', !muscleShare(E('Barbell Squats')).hamstrings && muscleShare(E("Farmer's Walk")).back === 0.5 && !muscleShare(E('Cable Woodchops')).shoulders && muscleShare(E('Shrugs')).back === 0.5)
  check('a row or a pulldown is no shoulder set, a press is half of one', !muscleShare(E('Dumbbell Rows')).shoulders && !muscleShare(E('Lat Pulldown')).shoulders && muscleShare(E('Barbell Bench Press')).shoulders === 0.5)
  check('one exercise gives at most one muscle a full set', EXERCISE_DATABASE.every(e => Object.values(muscleShare(e)).filter(v => v === 1).length <= 1))

  console.log('\n2. The band')
  const b = (o: any, days = 4) => volumeBand({ fitness_goal: 'hypertrophy', session_duration_preference: '60-90', training_experience: 'intermediate', recovery_capacity: 'high', ...o }, days, allReach)
  check('ceilings: 20, 16 for a novice, 14 for a beginner, a level not known read as novice', b({}).ceiling === 20 && b({ training_experience: 'advanced' }).ceiling === 20 && b({ training_experience: 'novice' }).ceiling === 16 && b({ training_experience: 'beginner' }).ceiling === 14 && b({ training_experience: undefined }).ceiling === 16)
  check('three quarters of it on low recovery, and the floor back to four', b({ recovery_capacity: 'low' }).ceiling === 15 && b({ recovery_capacity: 'low', training_experience: 'beginner' }).ceiling === 10 && b({ recovery_capacity: 'low' }).floor.chest === 4)
  check('floor eight for muscle with four days of an hour, else four', b({}).floor.back === 8 && b({}, 3).floor.back === 4 && b({ session_duration_preference: '45-60' }).floor.back === 4 && b({ fitness_goal: 'fat_loss' }).floor.back === 4)
  check('aims of six and ten, and no floor for a muscle nothing he may do trains', b({}).aim === 10 && b({ fitness_goal: 'fat_loss' }).aim === 6 && volumeBand(volumePerson(0).profile, 4, new Set(['back'])).floor.chest === 0)

  console.log('\n3. The owner, on days that bind')
  {
    const W = block(() => [day('Mon', [row('Barbell Bench Press', 5), row('Dumbbell Bench Press', 4), row('Cable Flyes', 3), row('Dumbbell Rows', 4), row('Lat Pulldown', 4)]), day('Thu', [row('Overhead Press', 4), row('Incline Dumbbell Press', 4), row('Pec Deck Machine', 3), row('Chest Press Machine', 4), row('Seated Cable Row', 4), row('Barbell Rows', 4)])])
    const before = weekLedger(W[0].days).chest, out = settleBlockVolume(W, rules({ band: band({ ceiling: 14, floor: only(0, 'x') }) }))
    check(`a chest at ${before} comes under a ceiling of 14, in every week, and the main lift keeps its sets`, W.every(w => weekLedger(w.days).chest <= 14) && setsOf(W[0], 'Mon', 'Barbell Bench Press') === 5 && out.moves.length > 0, { after: weekLedger(W[0].days).chest, m: out.moves })
    check('...by taking a whole exercise (both flyes) before thinning five of them to two', out.moves.some(m => m.startsWith('dropped')) && W[0].days.flatMap((d: any) => d.exercises).filter((e: any) => e.sets === 2).length <= 3 && W[0].days.flatMap((d: any) => d.exercises).length === 9, W[0].days.map((d: any) => d.exercises.map((e: any) => e.name + e.sets)))
    check('...the sets the same in all three weeks, and never pushing past pulling where it was not', W.every(w => JSON.stringify(w.days.map((d: any) => d.exercises.map((e: any) => [e.name, e.sets]))) === JSON.stringify(W[0].days.map((d: any) => d.exercises.map((e: any) => [e.name, e.sets])))))
  }
  const lean = () => [day('Mon', [row('Barbell Squats', 4), row('Dumbbell Bench Press', 3), row('Dumbbell Rows', 3), row('Seated Leg Curl', 2), row('Plank', 3)])]
  const ham = { band: band({ floor: only(3, 'hamstrings'), aim: 0 }) }
  { const W = block(lean), out = settleBlockVolume(W, rules(ham)); check('a muscle under its floor gets its set', W.every(w => setsOf(w, 'Mon', 'Seated Leg Curl') === 3) && out.short.length === 0, out) }
  { const W = block(lean), cap = beginnerWorkingSets(W[0].days[0]); settleBlockVolume(W, rules({ ...ham, setCap: cap })); check('...at the session set cap it moves from another muscle instead', setsOf(W[0], 'Mon', 'Seated Leg Curl') === 3 && beginnerWorkingSets(W[0].days[0]) === cap, W[0].days[0].exercises.map((e: any) => e.sets)) }
  { const W = block(lean), at = estimateRequiredDaySeconds(W[0].days[0]) + 5; settleBlockVolume(W, rules({ ...ham, maxSeconds: at })); check('...and never past the last second of the time he has', estimateRequiredDaySeconds(W[0].days[0]) <= at) }
  { const W = block(lean); W[2].days[0].exercises[1].reps = '30-35'; const at = Math.max(...W.map(w => estimateRequiredDaySeconds(w.days[0]))) + 5, week1 = estimateRequiredDaySeconds(W[0].days[0]); settleBlockVolume(W, rules({ ...ham, maxSeconds: at }))
    check('a set that fits week 1 and not week 3 is not added', week1 + 90 < at && W.every(w => estimateRequiredDaySeconds(w.days[0]) <= at) && new Set(W.map(w => beginnerWorkingSets(w.days[0]))).size === 1, W.map(w => beginnerWorkingSets(w.days[0]))) }
  { const W = block(lean), start = beginnerWorkingSets(W[0].days[0]); settleBlockVolume(W, rules({ ...ham, neverGrow: true })); check('low recovery only moves sets', beginnerWorkingSets(W[0].days[0]) === start && setsOf(W[0], 'Mon', 'Seated Leg Curl') === 3, W[0].days[0].exercises.map((e: any) => e.sets)) }
  { const W = block(lean); settleBlockVolume(W, rules({ ...ham, neverAdd: true })); check('from 28 weeks pregnant nothing is added', setsOf(W[0], 'Mon', 'Seated Leg Curl') === 2) }
  { const W = block(lean); settleBlockVolume(W, rules({ ...ham, leaveAlone: new Set(['Seated Leg Curl']) })); check('a lift he swapped away is never topped up', setsOf(W[0], 'Mon', 'Seated Leg Curl') === 2) }
  { const W = block(() => { const d = lean(); d[0].exercises[3].calibration_ramp = 'first'; return d }); settleBlockVolume(W, rules(ham)); check('a row with a build-up test keeps its sets', setsOf(W[0], 'Mon', 'Seated Leg Curl') === 2) }
  { const W = block(() => [day('Mon', [row('Barbell Bench Press', 3), row('Lat Pulldown', 3), row('Dumbbell Shoulder Press', 2)])]); settleBlockVolume(W, rules({ band: band({ floor: only(12, 'shoulders'), aim: 0 }) })); check('pushing never passes pulling to feed a muscle, nor an accessory its main lift', setsOf(W[0], 'Mon', 'Dumbbell Shoulder Press') === 2, W[0].days[0].exercises.map((e: any) => e.sets)) }
  { // chest over, triceps no matter; shoulders inside their band at nine, half of them from the presses.
    const W = block(() => [day('Mon', [row('Barbell Bench Press', 5), row('Dumbbell Bench Press', 4), row('Chest Press Machine', 4), row('Dumbbell Rows', 5), row('Lat Pulldown', 5), row('Seated Cable Row', 4), row('Lateral Raises', 2)])]); const s0 = weekLedger(W[0].days).shoulders
    settleBlockVolume(W, rules({ band: band({ ceiling: 6, keep: 8, floor: only(0, 'x') }), maxSeconds: 1e9 })); check(`a muscle at ${s0} is never cut under eight to pay for another one's cut`, weekLedger(W[0].days).shoulders >= 8, weekLedger(W[0].days).shoulders) }
  { const W = [...block(() => [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Bench Press', 4), row('Cable Flyes', 3), row('Dumbbell Rows', 4), row('Lat Pulldown', 4), row('Seated Cable Row', 4)])]), { week_number: 4, is_deload: true, days: [day('Mon', [row('Barbell Bench Press', 2), row('Dumbbell Bench Press', 4), row('Cable Flyes', 3), row('Dumbbell Rows', 4)])] } as any]
    settleBlockVolume(W, rules({ band: band({ ceiling: 8, floor: only(0, 'x') }) })); check('the lighter week never holds more of an exercise than the loading weeks, nor one they lost', W[3].days[0].exercises.every((e: any) => setsOf(W[0], 'Mon', e.name) >= e.sets) && W[3].days[0].exercises.length < 4, W[3].days[0].exercises.map((e: any) => [e.name, e.sets, setsOf(W[0], 'Mon', e.name)])) }
  { const W = block(() => [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Bench Press', 4), row('Cable Flyes', 3), row('Dumbbell Rows', 4), row('Lat Pulldown', 4), row('Seated Cable Row', 4)])]); settleBlockVolume(W, rules({ setsOnly: true, band: band({ ceiling: 6, floor: only(0, 'x') }) })); check('an edit road moves sets and never takes an exercise', W[0].days[0].exercises.length === 6) }
  { const W = block(() => [day('Mon', [row('Barbell Squats', 4), row('Plank', 4), row('Dead Bug', 4), row('Cable Woodchops', 4), row('Dumbbell Rows', 3), row('Lat Pulldown', 3)]), day('Thu', [row('Deadlifts', 4), row('Side Plank', 4), row('Reverse Crunch', 4), row('Dumbbell Bench Press', 3), row('Dumbbell Rows', 3)])]), was = weekLedger(W[0].days).core
    settleBlockVolume(W, rules({ band: band({ ceiling: 14, floor: only(0, 'x') }) })); check(`trunk work at ${was} comes under the same ceiling`, was > 14 && weekLedger(W[0].days).core <= 14, weekLedger(W[0].days).core) }
  { const W = block(() => [day('Mon', [row('Barbell Squats', 4), row('Dumbbell Bench Press', 3), row('Dumbbell Rows', 4), row('Seated Leg Curl', 3), row('Calf Raises', 3)])]), was = beginnerWorkingSets(W[0].days[0]); settleBlockVolume(W, rules({ neverGrow: true, takeOff: 3, band: band({ floor: only(0, 'x'), aim: 0, keep: 0 }) }))
    check('a low-recovery week gives back the sets put into it, off the small work first', beginnerWorkingSets(W[0].days[0]) === was - 3 && setsOf(W[0], 'Mon', 'Barbell Squats') === 4 && setsOf(W[0], 'Mon', 'Calf Raises') === 2, W[0].days[0].exercises.map((e: any) => e.sets)) }
  { const W = block(() => [day('Mon', [row('Barbell Squats', 4), row('Dumbbell Bench Press', 2), row('Incline Dumbbell Press', 2), row('Dumbbell Rows', 2), row('Seated Cable Row', 2), row('Leg Extensions', 2), row('Leg Press', 2), row('Seated Leg Curl', 2), row('Romanian Deadlifts', 2)])]), n = W[0].days[0].exercises.length, was = beginnerWorkingSets(W[0].days[0]); settleBlockVolume(W, rules({ setCap: was, band: band({ floor: only(0, 'x'), aim: 0, keep: 0 }) }))
    check('a day of pairs becomes fewer exercises at three, for the same sets', W[0].days[0].exercises.length < n && beginnerWorkingSets(W[0].days[0]) === was && W[0].days[0].exercises.some((e: any) => e.sets === 3), W[0].days[0].exercises.map((e: any) => e.name + e.sets)) }
  const none = { floor: only(0, 'x'), aim: 0, keep: 0 }, has = (W: any, d: string, n: string) => W[0].days.find((x: any) => x.day === d).exercises.some((e: any) => e.name === n)
  { const W = block(() => [day('Mon', [row('Barbell Squats', 2), row('Dumbbell Bench Press', 2), row('Dumbbell Rows', 3)])]); settleBlockVolume(W, rules({ setCap: 8, band: band(none) })); check('a day\'s main lift reaches three sets before an accessory does', setsOf(W[0], 'Mon', 'Barbell Squats') === 3 && setsOf(W[0], 'Mon', 'Dumbbell Bench Press') === 2, W[0].days[0].exercises.map((e: any) => e.sets)) }
  { const W = block(() => [day('Mon', [row('Barbell Squats', 2), row('Dumbbell Bench Press', 2)])]); settleBlockVolume(W, rules({ threes: false, band: band(none) })); check('...and the shortest session keeps its pairs', setsOf(W[0], 'Mon', 'Barbell Squats') === 2) }
  { // Shoulders a set and a half over, half of them from presses; nothing of their own can give. Chest is inside its band.
    const W = block(() => [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Bench Press', 4), row('Chest Press Machine', 4), row('Overhead Press', 4), row('Lateral Raises', 3), row('Dumbbell Rows', 4), row('Lat Pulldown', 4), row('Seated Cable Row', 4), row('Barbell Rows', 4)])]), was = weekLedger(W[0].days)
    settleBlockVolume(W, rules({ threes: false, maxSeconds: 1e9, band: band({ ceiling: 12, floor: only(0, 'x'), keep: 8 }) })); const now = weekLedger(W[0].days)
    check(`a muscle over its ceiling is paid for by its own exercises: chest ${was.chest} beside shoulders ${was.shoulders}`, was.shoulders > 12 && was.chest === 12 && now.chest >= 10, now) }
  { const W = block(() => [day('Mon', [row('Barbell Squats', 3), row('Dumbbell Bench Press', 2), row('Dumbbell Rows', 2), row('Romanian Deadlifts', 2), row('Seated Leg Curl', 2), row('Dumbbell Curls', 2), row('Calf Raises', 2)])]), was = beginnerWorkingSets(W[0].days[0]); settleBlockVolume(W, rules({ setCap: was, band: band(none), keeps: x => x.name === 'Calf Raises' }))
    check('the week\'s only hinge is never the pair that goes, nor work an injury put there', has(W, 'Mon', 'Romanian Deadlifts') && has(W, 'Mon', 'Calf Raises') && W[0].days[0].exercises.length < 7, W[0].days[0].exercises.map((e: any) => e.name + e.sets)) }
  { const make = (light: number, heavy: number) => block(() => [day('Mon', [row('Barbell Squats', 4), row('Dumbbell Hip Thrust', 2, { suggested_load_kg: heavy }), row('Romanian Deadlifts', 2, { suggested_load_kg: light }), row('Dumbbell Bench Press', 2), row('Dumbbell Rows', 2), row('Seated Leg Curl', 3)]), day('Thu', [row('Deadlifts', 4, { suggested_load_kg: 10 }), row('Kettlebell Deadlift', 3, { suggested_load_kg: 10 }), row('Dumbbell Bench Press', 3), row('Dumbbell Rows', 3)])])
    const W = make(20, 60), cap = beginnerWorkingSets(W[0].days[0]); settleBlockVolume(W, rules({ setCap: cap, band: band(none) })); check('a movement\'s heaviest work of the week never goes', has(W, 'Mon', 'Dumbbell Hip Thrust'), W[0].days[0].exercises.map((e: any) => e.name + e.sets)) }
  { const W = block(() => [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Shoulder Press', 3), row('Dumbbell Rows', 3), row('Lat Pulldown', 3)])]); settleBlockVolume(W, rules({ band: band({ ...none, aim: 0 }) })); const t = (re: RegExp) => W[0].days[0].exercises.filter((e: any) => re.test(E(e.name).movement_pattern)).reduce((n: number, e: any) => n + e.sets, 0); check('pushing past pulling comes back level', t(/_push$/) <= t(/_pull$/), [t(/_push$/), t(/_pull$/)]) }
  { const make = () => block(() => [day('Mon', [row('Barbell Squats', 4), row('Dumbbell Rows', 3), row('Dumbbell Bench Press', 3)])]), A = make(), B = make(), C = make(), at = estimateRequiredDaySeconds(A[0].days[0]); settleBlockVolume(A, rules({ band: band(none), minSeconds: at + 60 })); settleBlockVolume(B, rules({ band: band(none), minSeconds: at - 60 })); settleBlockVolume(C, rules({ band: band(none), minSeconds: at + 60, neverGrow: true }))
    const n = (W: any) => beginnerWorkingSets(W[0].days[0]); check('a day short of his time takes a fourth set; a day that is not, or low recovery, takes none', n(A) > 10 && n(B) === 10 && n(C) === 10, [n(A), n(B), n(C)]) }
  { const h = new Map([['sets|week', 50], ['sets|week0', 50], ['sets|week1', 44]]); recountWeekSetsHeld(h, [48, 44, 50], [45, 40, 46]); check('what a pregnant week is held to is what the settled weeks ship with', h.get('sets|week') === 46 && h.get('sets|week0') === 46 && h.get('sets|week1') === 40, [...h]) }

  console.log('\n4. Two days')
  check('two days are both full body for a fighter, a bodybuilder and a conditioning goal, unless he chose the split', (['combat', 'bodybuilding', 'hybrid'] as const).every(s => getSplitForDays(2, 'conditioning', 'ai_recommendation', s).every(f => f === 'Full Body Power')) && getSplitForDays(2, 'hypertrophy', 'bro_split', 'bodybuilding')[0] === 'Chest & Triceps')

  console.log('\n5. Seeded people, both ends')
  const t = await treeAt(join(dirname(fileURLToPath(import.meta.url)), '..'))
  const read = (k: number) => { const p = volumePerson(k).profile, weeks = buildPlan(t, p, `vol|${k}`), loading = weeks.filter((w: any) => !w.is_deload), v = volumeBand(p, liftingDayCount(loading[1].days), directMuscles(getConstrainedPool(p, [], { block: 3 })))
    return { p, weeks, loading, v, gaps: volumeGaps(weeks, v), over: volumeExcess(weeks, v), worst: Math.max(...loading.flatMap((w: any) => BIG_MUSCLES.map(m => weekLedger(w.days)[m]))) } }
  // The measure's worst before this build, as it counted them then: quads 39.5, chest 31, back 44.5, chest 38.5, glutes 32.5.
  for (const [k, was] of [[500, 39.5], [270, 44.5], [383, 44.5], [300, 38.5], [583, 32.5]] as const) { const r = read(k); check(`#${k}: no big muscle far past the ceiling (was ${was}, ceiling ${r.v.ceiling}, now ${r.worst})`, r.worst <= r.v.ceiling + 4, r.over.slice(0, 3)) }
  { const r = read(603); check('#603, a beginner on three short days: nothing under two sets a muscle and no day over its cap', r.loading.every((w: any) => w.days.every((d: any) => beginnerWorkingSets(d) <= 18)) && r.gaps.every(g => g.sets >= 2), r.gaps.slice(0, 3)) }
  let legless = 0, crowded = 0; const who = new Set<string>(); let flagged = 0, arms = 0, calves = 0
  let late = 0, capped = 0, uneven = 0, under = 0, over = 0, thin = 0
  const N = 48
  for (let k = 3; k < 640; k += 13) { const r = read(k); if (r.gaps.length) under++; if (r.over.length) over++
    const max = getSessionMaximumSeconds(r.p.session_duration_preference), cap = sessionSetCap(r.p, r.p.training_experience) ?? Infinity
    for (const w of r.loading) for (const d of w.days) { if (d.exercises.length === 0) continue; if (estimateRequiredDaySeconds(d) > max + 1) late++; if (beginnerWorkingSets(d) > cap) capped++; if (beginnerWorkingSets(d) < 4 && d.exercises.some((e: any) => getVolumeRole(E(e.name)) === 'main')) thin++ }
    for (const w of r.loading) for (const d of w.days) { const xs = d.exercises.filter((e: any) => e.tier !== 'tier_0_primer').map((e: any) => E(e.name)).filter(Boolean); if (xs.length && !legDayHolds(d.focus, xs)) { legless++; who.add(`${k} ${d.focus}: ${xs.map((x: any) => x.name)}`) }
      const g: Record<string, number> = {}; for (const x of xs) if (x.mechanics_tier === 'tier3_isolation' && x.movement_pattern !== 'core') g[x.substitution_group] = (g[x.substitution_group] ?? 0) + 1; if (Object.values(g).some(n => n > 2)) { crowded++; who.add(`${k} ${d.focus}: ${xs.map((x: any) => x.name)}`) } if (d.exercises.some((e: any) => 'spare_work' in e || 'week_over' in e)) flagged++ }
    if (effectiveRecoveryCapacity(r.p) !== 'low' && ['45-60', '60-90', '90+'].includes(r.p.session_duration_preference)) { arms++; if (weekLedger(r.loading[1].days).calves > 0) calves++ }
    for (let i = 0; i < r.loading.length; i += 3) { const s = r.loading.slice(i, i + 3).map((w: any) => w.days.map((d: any) => d.exercises.filter((e: any) => !e.jump_block && e.tier !== 'tier_0_primer' && getVolumeRole(E(e.name)) !== 'conditioning').map((e: any) => e.name).join()).join('|')); if (new Set(s).size > 1) uneven++ } }
  check(`no day past the time chosen or the session's set cap (${N}+ people)`, late <= 1 && capped === 0 && thin === 0, { late, capped, thin })
  check('the same exercises in a block\'s three loading weeks', uneven <= 1, uneven)
  check(`few people are left under a floor (${under}) or over a ceiling (${over}), where a third and two fifths were`, under <= 14 && over <= 10, { under, over })
  check('a day named for legs holds a squat and a second leg movement', legless === 0, [...who])
  check('no day holds three exercises for one small area', crowded === 0, [...who])
  check('nothing generation kept for itself is left on the plan', flagged === 0, flagged)
  check(`spare time reaches the calves (${calves} of ${arms} people with 45 minutes or more, not on low recovery)`, calves >= arms / 2, { calves, arms })
  { const lows = [...Array(120).keys()].map(volumePerson).filter(p => effectiveRecoveryCapacity(p.profile) === 'low').length; check('the sample holds low-recovery people', lows >= 15, lows) }

  console.log('\n6. Held in the code')
  const plan = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../src/lib/exercise-plan.ts'), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')
  const at = plan.indexOf('settleWeeksVolume(mine'), end = plan.indexOf('return weeks', at)
  check('nothing after the owner adds a set', at > 0 && end > at && !/sets \+= |sets\+\+|enforceWeeklyPatternBalance\(/.test(plan.slice(at, end)))

  console.log('\n7. The aim, the merge, and the roads that change a plan (27 Dec 2026)')
  { const W = block(() => [day('Mon', [row('Romanian Deadlifts', 4), row('Dumbbell Floor Press', 2, { suggested_load_kg: 20 }), row('Incline Push-Ups', 2), row('Dumbbell Rows', 4), row('Barbell Squats', 4)])])
    settleBlockVolume(W, rules({ band: band({ ...none, aim: 0 }) })); check('two pairs of one press are the loaded one at four', setsOf(W[0], 'Mon', 'Dumbbell Floor Press') === 4 && !has(W, 'Mon', 'Incline Push-Ups'), W[0].days[0].exercises.map((e: any) => e.name + e.sets)) }
  { const make = () => block(() => [day('Mon', [row('Barbell Squats', 4), row('Dumbbell Shoulder Press', 3), row('Dumbbell Rows', 3)]), day('Thu', [row('Barbell Bench Press', 4), row('Lat Pulldown', 4), row('Dumbbell Rows', 3)])]), b = band({ floor: only(3, 'shoulders'), aim: 6 })
    const W = make(); settleBlockVolume(W, rules({ band: b, maxSeconds: 1e9 })); const L = make(); settleBlockVolume(L, rules({ band: b, maxSeconds: 1e9, neverGrow: true }))
    check('a muscle under its aim takes a set from the clock, and never on low recovery', setsOf(W[0], 'Mon', 'Dumbbell Shoulder Press') === 4 && setsOf(L[0], 'Mon', 'Dumbbell Shoulder Press') === 3, [setsOf(W[0], 'Mon', 'Dumbbell Shoulder Press'), setsOf(L[0], 'Mon', 'Dumbbell Shoulder Press')])
    const H = make(); for (const w of H) w.days[0].exercises[1].sets_by_person = true; settleBlockVolume(H, rules({ band: b, maxSeconds: 1e9 })); check('sets he chose himself are left as they are', H.every(w => setsOf(w, 'Mon', 'Dumbbell Shoulder Press') === 3)) }
  { const over = () => block(() => [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Bench Press', 4), row('Chest Press Machine', 4), row('Pec Deck Machine', 4), row('Cable Crossover', 4), row('Dumbbell Rows', 4), row('Lat Pulldown', 4)]), day('Thu', [row('Incline Barbell Bench Press', 4), row('Dumbbell Bench Press', 4), row('Barbell Rows', 4), row('Lat Pulldown', 4)])]) as any[]
    const who = { ...volumePerson(3).profile, injuries: [], training_experience: 'intermediate', recovery_capacity: 'high', concurrent_activities: [], health_conditions: [], pregnant: false, equipment_access: 'full_gym', start_preference: 'train', session_duration_preference: '90+' }
    const was = over(), sum = weekLedger(was[0].days).chest, out = settleRebuiltVolume(was, who as any, [], { fromWeek: 2, mayWrite: (_n, d) => d === 'Mon' })
    check(`a rebuilt block ends inside the band, sets only (chest ${sum} > ${weekLedger(out[1].days).chest})`, sum > 20 && weekLedger(out[1].days).chest < sum && out[1].days[0].exercises.length === was[1].days[0].exercises.length)
    check('...and a week behind him and a day it may not write come back as the very objects they were', out[0] === was[0] && out[1].days[1] === was[1].days[1])
    const b4 = { ...was[0], days: [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Rows', 4), row('Lat Pulldown', 2)])] }, after = { ...b4, days: [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Rows', 3)])] }
    check('the card says when an edit takes a muscle under four sets', describeEditImpact(b4 as any, { ...b4, days: [day('Mon', [row('Barbell Bench Press', 3), row('Dumbbell Rows', 4)])] } as any, 'Mon').cost === 'That takes your chest to 3 sets this week. The plan aims for 4 or more.' && describeEditImpact(b4 as any, b4 as any, 'Mon').cost === null, [describeEditImpact(b4 as any, after as any, 'Mon').cost, describeEditImpact(b4 as any, { ...b4, days: [day('Mon', [row('Barbell Bench Press', 3), row('Dumbbell Rows', 4)])] } as any, 'Mon').cost])
    const score = (d: any[]) => scorePlan(who as any, block(() => d) as any, 'v', { skipComparisons: true }).dimensions.selection
    const hi = score(over()[0].days), lo = score([day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Rows', 4)])]), says = (r: any, k: string) => r.deductions.some((x: any) => x.rule === k)
    check('the scorer names a muscle over its ceiling and one under its floor, with a rate', says(hi, 'muscle_over_ceiling') && says(lo, 'muscle_under_floor') && !says(lo, 'muscle_over_ceiling') && hi.volume!.over === 3 && lo.volume!.muscleWeeks === 18, [hi.volume, lo.volume])
    check('...and never blames low recovery for a small week', !says(scorePlan({ ...who, recovery_capacity: 'low' } as any, block(() => [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Rows', 4)])]) as any, 'v', { skipComparisons: true }).dimensions.selection, 'muscle_under_floor')) }
  { const W = block(() => [day('Mon', [row('Barbell Bench Press', 4), row('Dumbbell Rows', 3), row('Lat Pulldown', 3)]), day('Thu', [row('Barbell Squats', 4), row('Dumbbell Shoulder Press', 2), row('Romanian Deadlifts', 4)])])
    settleBlockVolume(W, rules({ band: band({ ...none, aim: 0 }), maxSeconds: 1e9, minSeconds: 1e8 })); const l = weekLedger(W[0].days); check('spare time never takes the back past one and a half times the chest', l.back <= l.chest * 1.5, l) }
  { const W = block(() => [day('Mon', [row('Barbell Squats', 3), row('Dumbbell Rows', 2), row('Dumbbell Bench Press', 2)]), day('Thu', [row('Romanian Deadlifts', 3), row('Dumbbell Rows', 3), row('Dumbbell Bench Press', 3), row('Leg Press', 3)])]), was = W[0].days.map(beginnerWorkingSets)
    settleBlockVolume(W, rules({ band: band({ ...none, aim: 0, keep: 0 }), neverGrow: true, maxSeconds: 1e9 })); const now = W[0].days.map(beginnerWorkingSets); check('on low recovery a seven-set day takes its eighth from a fuller one, and the week stays its size', was[0] === 7 && now[0] === 8 && now[0] + now[1] === was[0] + was[1], [was, now]) }
  { const W = block(() => [day('Mon', [row('Barbell Bench Press', 3), row('Dumbbell Rows', 4), row('Lat Pulldown', 4)])]); settleBlockVolume(W, rules({ band: band({ floor: only(3, 'chest'), aim: 6 }), maxSeconds: 1e9 })); check('a main lift short of the aim goes up one set at a time, to four', setsOf(W[0], 'Mon', 'Barbell Bench Press') === 4, setsOf(W[0], 'Mon', 'Barbell Bench Press')) }

  console.log('\n8. What test:nobody-worse reads as a loss (the lead\'s readings, 26 Dec 2026)')
  { const m = { sets: 60, cardio: 0, days: 4, thinnest: 14, h_chest: 8, h_back: 10, h_quads: 10, h_hams: 6, h_glutes: 9, h_shoulders: 8, h_triceps: 10, h_biceps: 9, m_back: 10, m_quads: 10, p_row: 6, b4_legs: 100, r4_legs: 100, 'k4_legs|Barbell Squats': 100, over: 0, idle: 0, fell: 0, stuck: 0 } as any
    const lim = { ceiling: 20, keep: 8, floor: 4, aim: 6 }, said = (now: any, o: any = {}) => compare(m, { ...m, ...now }, { ...lim, ...o }).map(f => f.figure).join()
    check('an arms-only fall is no loss while each arm muscle holds three', said({ h_triceps: 5 }) === '' && said({ h_triceps: 2.9 }) === 'h_triceps', [said({ h_triceps: 5 }), said({ h_triceps: 2.9 })])
    check('...and is one where the back fell too', said({ h_triceps: 5, m_back: 6, h_back: 6 }).includes('h_triceps') && said({ h_triceps: 5, m_back: 6, h_back: 6 }).includes('m_back'))
    check('a new lift at its own estimate is no loss; the same lift lighter is, and so is a heavy lift gone with nothing new', said({ b4_legs: 60, 'k4_legs|Leg Press': 60 }) === '', said({ b4_legs: 60, 'k4_legs|Leg Press': 60 }))
    check('...the same lift lighter is named beside a new one', said({ b4_legs: 60, 'k4_legs|Barbell Squats': 60, 'k4_legs|Leg Press': 60 }) === 'end_legs' && said({ b4_legs: 60, 'k4_legs|Barbell Squats': 60 }) === 'end_legs')
    check('...and a heavy lift gone, leaving only a lighter one he already had, is a loss', compare({ ...m, 'k4_legs|Leg Press': 60 }, { ...m, b4_legs: 60, 'k4_legs|Barbell Squats': 0, 'k4_legs|Leg Press': 60 }, lim).map(f => f.figure).join() === 'end_legs' && compare({ ...m, 'k4_legs|Leg Press': 60 }, Object.fromEntries(Object.entries({ ...m, b4_legs: 60, 'k4_legs|Leg Press': 60 }).filter(([k]) => k !== 'k4_legs|Barbell Squats')) as any, lim).map(f => f.figure).join() === 'end_legs')
    check('a low-recovery week may be smaller while every big muscle is fed, and not where one is short', said({ sets: 48 }, { low: true }) === '' && said({ sets: 48 }) === 'sets' && said({ sets: 48, h_hams: 3 }, { low: true }) === 'sets', [said({ sets: 48 }, { low: true }), said({ sets: 48 }), said({ sets: 48, h_hams: 3 }, { low: true })]) }

  console.log('\n9. The roads that call it, and what the owner may not take (27 Dec 2026, second part)')
  { const W = block(() => [day('Mon', [row('Chest Press Machine', 4), row('Neutral-Grip Dumbbell Press', 4), row('Cable Flyes', 4), row('Lat Pulldown', 4), row('Dumbbell Rows', 4)])])
    settleBlockVolume(W, rules({ band: band({ ceiling: 5, keep: 0, floor: only(0, 'x') }) })); check('the lift the card draws as the main one keeps its sets on a day with none of the top rank', setsOf(W[0], 'Mon', 'Chest Press Machine') === 4 && weekLedger(W[0].days).chest < 12, W[0].days[0].exercises.map((e: any) => e.name + e.sets)) }
  { const make = () => block(() => [day('Mon', [row('Dumbbell Bench Press', 4), row('Neutral-Grip Dumbbell Press', 2), row('Dumbbell Rows', 4)]), day('Thu', [row('Goblet Squats', 3), row('Dumbbell Squeeze Press', 2), row('Dumbbell Shoulder Press', 2), row('Lat Pulldown', 4), row('Dumbbell Hip Thrust', 3)])])
    const W = make(), cap = Math.max(...W[0].days.map(beginnerWorkingSets)); settleBlockVolume(W, rules({ setCap: cap, band: band({ ...none, aim: 0 }) }))
    check('the only overhead press of two days is not left at two beside eight sets to the front', setsOf(W[0], 'Thu', 'Dumbbell Shoulder Press') >= 3, W[0].days.map((d: any) => d.exercises.map((e: any) => e.name + e.sets))) }
  { const { PEOPLE } = await import('./nobody-worse/people'), at = (id: string) => { const p = PEOPLE.find(x => x.id === id)!.profile; return buildPlan(t, p, `nw|${id}|a`).filter((w: any) => !w.is_deload) as any[] }
    const has1 = (d: any, m: string) => d.exercises.some((e: any) => (muscleShare(E(e.name)) as any)[m] === 1), of = (d: any, p: string) => d.exercises.some((e: any) => E(e.name).movement_pattern === p && E(e.name).mechanics_tier !== 'primer')
    check('a Back & Biceps day keeps a curl when a short muscle wants its place', at('d347').every(w => w.days.filter((d: any) => /Biceps/.test(d.focus)).length > 0 && w.days.filter((d: any) => /Biceps/.test(d.focus)).every((d: any) => has1(d, 'biceps'))))
    check('two full-body days both row', at('r53').every(w => w.days.filter((d: any) => of(d, 'horizontal_pull')).length === 2))
    const quads = at('d175').map(w => weekLedger(w.days).quads); check('a low-recovery week never halves the legs to feed the rest', quads.every(n => n >= 8), quads)
    const cardio = at('d354').map(w => w.days.filter((d: any) => d.exercises.length > 0).reduce((n: number, d: any) => n + (d.recommendedCardio?.duration ?? 0), 0)); check('full body twice keeps cardio minutes for someone whose spare time is cardio, inside the length chosen', cardio.filter(n => n < 5).length <= 1 && at('d354').every(w => w.days.every((d: any) => estimateRequiredDaySeconds(d) <= 3600)), cardio) }
  { const [rebuild, update, adapt, exec] = await Promise.all([import('../src/lib/plan-invalidation'), import('../src/lib/plan-update'), import('../src/lib/plan-adaptations'), import('../src/lib/pending-action-executor')])
    const AT = '2026-09-07T00:00:00.000Z', today = '2026-10-12', context = async () => adapt.untrainedPlanContext({ planCreatedAt: AT, today, moves: [] } as any) as any
    const quiet = async (f: () => any): Promise<any> => { const w = console.warn, l = console.log; console.warn = console.log = () => {}; try { return await f() } finally { console.warn = w; console.log = l } }
    const p = volumePerson(1).profile, m = await quiet(() => { t.plan.setRandomSource(t.seed.seededRngFromKey('rb|1')); try { return t.plan.generateMesocycle(p, t.plan.generateExercisePlan(structuredClone(p), []).plan, [], undefined, AT) } finally { t.plan.resetRandomSource() } }) as any[]
    const old = m.map(w => ({ ...w, days: w.days.map((d: any) => ({ ...d, engine_version: 8 })) })), outside = (weeks: any[], q: any) => { const L = weeks.filter(w => w.week_number >= 6 && !w.is_deload), b = volumeBand(q, liftingDayCount(L[0].days), directMuscles(getConstrainedPool(q, []))); return volumeGaps(L, b).length + volumeExcess(L, b).length }
    const q = { ...p, session_duration_preference: p.session_duration_preference === '60-90' ? '45-60' : '60-90' }
    const r = await quiet(async () => rebuild.rebuildFromCurrentWeek(q, [], structuredClone(old), 6, await context(), { seedKey: 'a', ...rebuild.rebuildKeepFor(q, { field: 'session_duration_preference', previous: p } as any) } as any))
    check('a new session length ends inside the band with his own lifts back on (21 muscle-weeks outside without it)', r.ok && outside(r.mesocycle, q) <= 6, r.ok ? outside(r.mesocycle, q) : r.error)
    let shown: any = null; const live = { profile: p, exclusions: [], mesocycle: old, liveWeek: 6, today, planCreatedAt: AT, paused: false, memory: { landing: null }, loadContext: context, save: async () => {}, show: (x: any) => { shown = x } } as any
    await quiet(async () => { const o: any = await update.makePlanUpdateController(live).plan(); if (o.kind === 'offer') await update.makePlanUpdateController(live).confirm(o.seedKey) })
    check('and so does the plan update (16 without it)', !!shown && outside(shown, p) <= 4, shown && outside(shown, p))
    const w6 = m.find(w => w.week_number === 6), d6 = w6.days.find((d: any) => d.exercises.length > 3), run = async (direction: string) => (await quiet(() => exec.executeVolumeChange({ ...p, id: undefined }, m, { weekNumbers: [6], dayName: d6.day, direction, scope: 'ongoing' } as any))) as any
    const less = await run('lighter'), rows = less?.mesocycle?.find((w: any) => w.week_number === 6)?.days.find((d: any) => d.day === d6.day)?.exercises ?? [], moved = rows.filter((e: any) => e.sets !== d6.exercises.find((o: any) => o.name === e.name)?.sets)
    check('sets he asked the coach to change are marked as his, and the rest are not', moved.length > 0 && moved.every((e: any) => e.sets_by_person) && rows.some((e: any) => !e.sets_by_person), rows.map((e: any) => [e.name, e.sets, !!e.sets_by_person, d6.exercises.find((o: any) => o.name === e.name)?.sets])) }
  console.log(`\nweekly-volume: ${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
})()
