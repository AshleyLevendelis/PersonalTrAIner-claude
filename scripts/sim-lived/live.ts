// ---------------------------------------------------------------------------
// THE PLAN AS A PERSON LIVES IT (sim:lived; docs/plans/sim-lived.md). One process is one made-up person, one plan source and one habit:
// 11 weeks through the app's own card, next-set rules, testing week, block build-up and weeks-ahead forecast, against a strength the app
// never sees (sim-users/truth.ts). Env: PERSON (index), PLAN_SOURCE, HABIT, PEOPLE (json file), OUT (folder), PLAN_SEED, LIVED (weeks to write out to read).
//   honest: says how each probe and each lift felt, and stops a set with a rep left. ticker: never answers and never changes a weight; he
//   ticks every set (the app logs the top of the range), and types what he got only where he could not reach the bottom.
// ---------------------------------------------------------------------------
import { readFileSync, writeFileSync } from 'node:fs'
import { setSupabaseClient } from '../../src/lib/supabase'
import { FakeDb, installMemoryStorage } from '../sim-users/fake-db'
import { Lifter, WEEKLY_GAIN } from '../sim-users/truth'
import { generateMesocycle, generateExercisePlan, setRandomSource, resetRandomSource } from '../../src/lib/exercise-plan'
import { seededRngFromKey } from '../../src/lib/seeded-random'
import { getExerciseEntry, getExerciseId } from '../../src/lib/exercise-db'
import { isExternallyLoaded, loadUnitWords, probeNextKg, plateStepKg, loadingMode, roundToPlate, getEquipmentFloorKg } from '../../src/lib/load-prescription'
import { todaysCardWeights, liveRowExercise, isBodyweightRepLift } from '../../src/lib/todays-card-weights'
import { rampTodayOf } from '../../src/lib/ramp-today'
import { layoffStatus, easesWeights } from '../../src/lib/layoff'
import { getLastWorkingSessionDate } from '../../src/lib/set-log-store'
import { setNudgeFor, repRange } from '../../src/lib/set-nudge'
import { blankWeightFor, blankWorkingRepsFor, carriedWeightFor, tooMuchTodayKg } from '../../src/lib/set-row'
import { EFFORT_RPE, PROBE_RPE } from '../../src/lib/lift-effort'
import { planCalibrationAnchors } from '../../src/lib/calibration-anchor'
import { forecastFrom } from '../../src/lib/reforecast'
import { getExerciseHistory } from '../../src/lib/exercise-history'
import { lateInPregnancy } from '../../src/lib/health-conditions'
import { setDevClockOverride } from '../../src/lib/dev-clock'
import { dayLengthParts } from '../../src/lib/session-duration'
import { stepsTargetFor } from '../../src/lib/steps-target'
import { isRunDay, runForToday, walkRunOf, type LoggedRun } from '../../src/lib/running'

const SEED = process.env.PLAN_SEED || 's1', SOURCE = process.env.PLAN_SOURCE!, IDX = Number(process.env.PERSON), OUT = process.env.OUT!, TICKER = process.env.HABIT === 'ticker'
const START = '2026-09-07', CREATED = `${START}T08:00:00.000Z`, LAST = 11
for (const k of ['log', 'warn', 'info', 'debug', 'error'] as const) (console as any)[k] = () => {}
const RealDate = Date; let now = new RealDate(`${START}T12:00:00Z`).getTime()
globalThis.Date = class extends RealDate { constructor(...a: any[]) { if (a.length) super(...(a as [any])); else super(now) } static now() { return now } } as any
let rnd = [...`${SEED}|${IDX}`].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261 | 0)
Math.random = () => { rnd = (rnd + 0x6D2B79F5) | 0; let t = Math.imul(rnd ^ (rnd >>> 15), 1 | rnd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
const addDays = (d: string, n: number) => new RealDate(RealDate.parse(`${d}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** sim-users' strength model, unchanged; the weekly gain is applied by week number so a lift first met in week 5 has it too. */
let week = 1
class Lived extends Lifter {
  truth(e: any, typical = false): any {
    const t = super.truth(e, typical), f = Math.pow(1 + (WEEKLY_GAIN as any)[this.person.trueExperience], week - 1)
    return { ...(t.e1rmKg != null ? { e1rmKg: t.e1rmKg * f } : {}), ...(t.e1Bw != null ? { e1Bw: t.e1Bw * f } : {}) }
  }
}
const isWarmupMove = (e: any) => e.tier === 'tier_0_primer' || getExerciseEntry(e.name)?.mechanics_tier === 'primer'
const isCardioMove = (e: any) => getExerciseEntry(e.name)?.mechanics_tier === 'cardio' || (getExerciseEntry(e.name)?.movement_pattern as string) === 'cardio'
const rirOf = (label: any) => { const n = (String(label ?? '').match(/RPE\s*([\d.]+)(?:\s*[-–]\s*([\d.]+))?/i) ?? []).slice(1).filter(Boolean).map(Number); return n.length ? 10 - n.reduce((a, b) => a + b, 0) / n.length : 2 }
const r1 = (n: number) => Math.round(n * 10) / 10

// THE WEEK AS HE LIVED IT, TO READ (sim:lived --lived): one wording for both plan sources, so the text never says which made it. No session titles, no
// coach's words; effort is always "reps left", a rest always seconds, and the two kinds of warm-up are one line.
const LIVED = (process.env.LIVED ?? '').split(',').filter(Boolean).map(Number)
const leftOf = (label: any) => { const m = /RPE\s*([\d.]+)(?:\s*[-–]\s*([\d.]+))?(?:, last set (\d+))?/i.exec(String(label ?? '')); if (!m) return /^fast/i.test(String(label ?? '')) ? 'fast, stop when it slows' : ''
  const hi = 10 - Number(m[1]), lo = 10 - Number(m[2] ?? m[1]); return `${lo === hi ? lo : `${lo}-${hi}`} left${m[3] ? ` (last set ${10 - Number(m[3])})` : ''}` }
const restOf = (rest: any) => { const t = String(rest ?? ''), m = /(\d+)/.exec(t); return !m ? 'straight on to its pair' : `rest ${Number(m[1]) * (/min/.test(t) ? 60 : 1)} s` }
const cardioOf = (c: any, optional: boolean) => { const said = /— (\d+) rounds of (\d+)s \w+ \/ (\d+)s/.exec(String(c.activity)), n = c.rounds ?? c.format ?? (said ? { rounds: Number(said[1]), workSeconds: Number(said[2]), restSeconds: Number(said[3]) } : null); return `${optional ? 'optional, ' : ''}${String(c.activity).split(/ — | · /)[0].toLowerCase()}, ${c.duration} min${n?.workSeconds ? `, ${n.rounds} rounds of ${n.workSeconds} s with ${n.restSeconds} s easy` : ''}${c.targetRpe != null ? `, effort ${c.targetRpe} of 10` : ''}` }
const cardioLines = (d: any) => [d.plannedActivity && cardioOf(d.plannedActivity, false), d.recommendedCardio && cardioOf(d.recommendedCardio, !d.recommendedCardio.in_plan && (!!d.recommendedCardio.is_filler || d.recommendedCardio.timing === 'rest_day' || (!d.exercises.length && !d.is_scheduled))), d.mobilityFiller && cardioOf(d.mobilityFiller, true)].filter(Boolean).map(x => `  Cardio: ${x}`)
/** A run as the app shows it that day, held to his log (runForToday), by the name it has there; he runs it and logs it. */
const runs: LoggedRun[] = []
const runLine = (d: any, date: string) => { const a = d.plannedActivity, shown = runForToday(a, date, runs), w = walkRunOf(a.reason); runs.push({ date, minutes: shown.minutes, activity: a.activity }); return `  Cardio: ${String(d.focus).toLowerCase()}, ${shown.minutes} min${w ? `, ${w.rounds} rounds of ${w.run} running and ${w.walk} walking` : ''}, effort ${a.targetRpe} of 10` }
const weightOf = (e: any) => e.suggested_added_load_kg > 0 ? `bodyweight +${e.suggested_added_load_kg} kg` : e.suggested_assistance_kg > 0 ? `${e.suggested_assistance_kg} kg of help` : e.suggested_load_kg != null ? `${e.suggested_load_kg} kg${loadUnitWords(e.name)}` : getExerciseEntry(e.name)?.equipment.some((q: string) => /band/i.test(q)) ? said(e, 'band') : said(e, 'bodyweight')
/** What the card says where a weight would be, when it is more than the kit (a harder way of doing it). */
const said = (e: any, kit: string) => { const t = String(e.suggested_load ?? '').toLowerCase(); return t && !/^(band|bodyweight)$|feel|kg|^n\/a/.test(t) ? `${kit}, ${t}` : kit }
/** Nothing but a band: no number for it anywhere, so its reps are not evidence of anything. */
const bandOnly = (e: any) => e.suggested_load_kg == null && !!getExerciseEntry(e.name)?.equipment.some((q: string) => /band/i.test(q))
/** The build-up sets the card draws before a lift. */
const rampOf = (e: any) => { const s = (e.ramp_up?.sets ?? []).map((x: any) => x.load_percent > 0 && e.suggested_load_kg ? `${Math.round(e.suggested_load_kg * x.load_percent / 100 / 2.5) * 2.5} kg x ${x.reps}` : `${e.suggested_load_kg ? 'empty bar' : 'bodyweight'} x ${x.reps}`); return s.length ? ` | build-up first: ${s.join(', ')}` : '' }
const didOf = (logs: any[]) => logs.map(l => `${l.is_bodyweight ? (l.added_load_kg ? `+${l.added_load_kg} x ` : '') : `${l.weight_kg} x `}${l.reps_completed}${l.unit === 'seconds' ? ' s' : ''}`).join(', ')

async function main() {
  installMemoryStorage()
  const db = new FakeDb(); setSupabaseClient(db.client() as any)
  const p0 = JSON.parse(readFileSync(process.env.PEOPLE!, 'utf8'))[IDX]
  const pid = `person-${IDX + 1}`, name = p0.display_name
  const { key, ...given } = p0
  const profile: any = { dietary_preferences: [], macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', preferred_time: 'morning', workout_split_preference: 'ai_recommendation', injuries: [], health_conditions: [], concurrent_activities: [], ...given, id: pid, created_at: CREATED }
  const at = (d: string) => { now = RealDate.parse(`${d}T12:00:00Z`); setDevClockOverride(pid, d) }
  at(START)
  const exclusions: string[] = profile.disliked_exercises ?? []
  let plan: any[]
  setRandomSource(seededRngFromKey(`${SEED}|${IDX}`))
  try { plan = generateMesocycle(profile, structuredClone(generateExercisePlan(profile, exclusions).plan), exclusions, undefined, CREATED) } finally { resetRandomSource() }
  const lifter = new Lived({ profile, key: `lived|${SEED}|${key ?? name}`, trueExperience: profile.training_experience, strengthScale: 1 } as any)
  const rows = db.table('exercise_set_logs') as any[]
  const records: any[] = [], takenOffers: Record<string, number> = {}, fails: string[] = [], forecastMoves: any[] = [], anchors: any[] = []
  let minute = 0, totalSets = 0
  const lived: string[] = []

  const sweep = async (today: string, through: string) => {
    const r = await forecastFrom({ profileId: pid, profile, mesocycle: plan, planCreatedAt: CREATED, today, throughDate: through, now: new Date(),
      historyOf: n => getExerciseHistory(pid, getExerciseId(n), 60, { strict: true, localDates: true, progression: true }) })
    if (r.changedWeeks.length) { plan = r.next; for (const m of r.moves) forecastMoves.push({ after: through, ...m }) }
  }

  for (let w = 1; w <= LAST; w++) {
    week = w
    for (let k = 0; k < 7; k++) {
      const date = addDays(START, (w - 1) * 7 + k), dn = DAYS[k]
      const readable = LIVED.includes(w), onPlan = plan.find(x => x.week_number === w).days.find((d: any) => d.day === dn)
      if (readable && k === 0) lived.push(`WEEK ${w}${plan.find(x => x.week_number === w).is_deload ? ' (lighter week)' : ''}`)
      if (onPlan && !onPlan.exercises.length && isRunDay(onPlan)) { const line = runLine(onPlan, date); if (readable) lived.push(`${dn}: no lifting`, line); continue }
      if (!onPlan?.exercises.length) { if (readable && onPlan && cardioLines(onPlan).length) lived.push(`${dn}: no lifting`, ...cardioLines(onPlan)); continue }
      const drawn: { rowEx: any; logs: any[] }[] = []
      at(date)
      await sweep(date, addDays(date, -1))
      const wk = plan.find(x => x.week_number === w), day = wk.days.find((d: any) => d.day === dn)
      const layoff = layoffStatus(await getLastWorkingSessionDate(pid, date), date)
      const card = await todaysCardWeights({ profileId: pid, today: date, liveWeek: w, workout: day, liveWeekPlan: wk.days, mesocycle: plan, planCreatedAt: CREATED, currentWeek: wk, profile, layoff })
      const ramp = rampTodayOf(card.rampEased, true, profile, true)
      const late = lateInPregnancy(profile, date)
      const loads = { ...card.loads }, picked: Record<string, number> = {}
      // The card's "Go up X or Y today?": he taps the bigger if he has a rep in reserve with it at the top of the range, else the smaller.
      for (const ex of day.exercises) {
        const ask = card.notes[ex.name]?.easyAsk, entry = getExerciseEntry(ex.name), range = repRange(ex.reps)
        if (TICKER || !ask || !entry || !range || easesWeights(layoff)) continue
        loads[ex.name] = picked[ex.name] = lifter.capacity(entry, ask.largeKg, null) >= range[1] + 1 ? ask.largeKg : ask.smallKg
      }
      const daySets: any[] = []
      for (const ex of day.exercises) {
        const entry = getExerciseEntry(ex.name), note = card.notes[ex.name]
        // The added-weight offer on a bodyweight lift: taken when he can do the bottom of the range with it.
        const offer = note?.bodyweight?.kind === 'add_load' ? note.bodyweight.offerKg : undefined
        if (!TICKER && offer != null && entry && lifter.capacity(entry, null, offer) >= (repRange(ex.reps)?.[0] ?? 5)) takenOffers[ex.name] = offer
        const { rowEx } = liveRowExercise(ex, { progressedLoads: loads, progressedAddedLoads: { ...card.added, ...(takenOffers[ex.name] != null ? { [ex.name]: takenOffers[ex.name] } : {}) }, layoff, profile, notes: card.notes, ramp })
        if (!entry || isCardioMove(rowEx)) { drawn.push({ rowEx, logs: [] }); continue }
        const nums = (String(rowEx.reps).match(/\d+/g) ?? []).map(Number)
        const lo = nums[0] ?? 8, hi = nums.length > 1 ? nums[1] : lo
        const timed = entry.prescription_type === 'time' || entry.prescription_type === 'distance' || /\d\s*(s|sec|secs|min|m)\b/.test(String(rowEx.reps))
        const external = rowEx.suggested_load_kg != null
        const added = rowEx.suggested_added_load_kg ?? null
        const assist = rowEx.suggested_assistance_kg ?? null
        const deload = !!wk.is_deload, calib = !!wk.isCalibrationWeek
        const finding = calib || (!easesWeights(layoff) && !!note?.findWeight) || rowEx.calibration_ramp === 'block'
        const probe = finding && external && isExternallyLoaded(entry) && !timed && !isWarmupMove(rowEx)
        const askEffort = (ex.suggested_load_kg != null || isBodyweightRepLift(ex)) && !deload && !calib
        const noHeavier = late || !!note?.staleEased || !!note?.holding
        const perSet = rowEx.per_set_load?.map((s: any) => s.load_kg)
        const logs: any[] = []
        // (The harder way: two seconds still takes about a tenth of the weight off him.)
        const paused = /still for 2 seconds/.test(note?.note ?? '') ? 1.1 : 0
        let last = 0
        for (let s = 1; s <= (rowEx.sets ?? 0); s++) {
          let kg: number | null = external ? rowEx.suggested_load_kg! : null
          if (external && probe && logs.length && !TICKER) {
            const prev = logs[logs.length - 1], left = last - prev.reps_completed
            const feel = left >= 4.5 ? 'easy' : left >= 2.5 ? 'right' : 'hard'
            prev.rpe = PROBE_RPE[feel]
            kg = probeNextKg(prev.weight_kg, feel, entry, profile, { reps: prev.reps_completed, range: repRange(rowEx.reps) }, noHeavier, tooMuchTodayKg(logs, prev.weight_kg, lo))
          } else if (external) {
            const blank = blankWeightFor({ carry: carriedWeightFor(s, logs, perSet), planKg: perSet?.[s - 1] ?? rowEx.suggested_load_kg ?? null, lastTimeKg: null, fallback: '' })
            const nudge = blank.source === 'carried' && isExternallyLoaded(entry) ? setNudgeFor({ setNumber: s, loggedWorkingSets: logs, prescribedReps: rowEx.reps, perSetLoadKg: perSet, entry, profile, enabled: askEffort && !easesWeights(layoff) && entry.prescription_type !== 'time', noUp: noHeavier, sessionStartKg: perSet?.[0] ?? rowEx.suggested_load_kg ?? null }) : null
            kg = nudge?.kg ?? Number(blank.text)
          }
          let reps = hi
          const band = !external && entry.equipment.some((q: string) => /band/i.test(q))
          if (!timed && !band && !isWarmupMove(rowEx)) {
            const addedKg = assist != null ? -assist : added
            let cap = lifter.capacity(entry, paused && kg ? kg * paused : kg, addedKg, s - 1)
            // Only where he cannot reach the bottom on a build-up-to weight, or cannot lift it once: he takes the heaviest step he can.
            if (external && kg! > 0 && isExternallyLoaded(entry) && (cap < 1 || (rowEx.calibration_ramp && s === 1 && cap < lo))) {
              const step = plateStepKg(loadingMode(entry)), was = kg!
              while (kg! - step >= getEquipmentFloorKg(entry) && lifter.capacity(entry, kg, addedKg, s - 1) < hi + 2) kg = Math.round((kg! - step) * 100) / 100
              if (kg !== was) fails.push(`w${w} ${ex.name}: card ${was} kg too heavy, lifted ${kg}`)
              cap = lifter.capacity(entry, kg, addedKg, s - 1)
            }
            last = cap
            reps = Math.min(hi, Math.floor(cap) - 1)
            if (reps < lo) reps = Math.min(lo, Math.floor(cap))
            // (He ticks: what is saved is the number in the box, set-row.ts; a later set copies the one before.)
            if (TICKER && cap >= lo) {
              const before = rows.filter(r => r.exercise_name === ex.name && r.date < date && !(plan.find(x => x.week_number === r.week_number)?.is_deload)), on = before.at(-1)?.date, ghost = before.find(r => r.date === on && r.set_number === s)
              reps = Math.max(lo, Number(blankWorkingRepsFor({ setNumber: s, blank: { text: String(kg ?? ''), source: s > 1 ? 'carried' : 'plan', fromSet: s > 1 ? s - 1 : undefined } as any, nudged: false, loggedWorkingSets: logs, lastTimeReps: ghost?.reps_completed ?? null, lastTimeKg: ghost?.weight_kg ?? null, prescribedReps: String(rowEx.reps), hold: noHeavier })))
            }
            if (reps < 1) { fails.push(`w${w} ${ex.name}: 0 reps at ${kg ?? 'bodyweight'}`); continue }
          } else { last = hi + 3 } // timed holds, bands and warm-up moves: as prescribed, nothing to model
          logs.push({ session_id: `${pid}|${date}`, user_id: pid, date, exercise_name: ex.name, exercise_id: getExerciseId(ex.name), week_number: w, day: dn, set_number: s,
            weight_kg: kg ?? 0, reps_completed: reps, rpe: null, is_bodyweight: kg == null, is_warmup: false, drop_index: 0, added_load_kg: added, unit: timed && !/m\b/.test(String(rowEx.reps)) ? 'seconds' : 'reps',
            completed_at: `${date}T18:${String(minute++ % 60).padStart(2, '0')}:00Z` })
        }
        drawn.push({ rowEx: paused ? { ...rowEx, paused } : rowEx, logs })
        const final = logs[logs.length - 1]
        if (!TICKER && final && askEffort && !timed && !isWarmupMove(rowEx) && !(rowEx.suggested_load_kg == null && entry.equipment.some((q: string) => /band/i.test(q)))) {
          const left = last - final.reps_completed
          final.rpe = EFFORT_RPE[final.reps_completed < lo || left <= 0.5 ? 'hard' : left >= 4 ? 'easy' : 'right']
        }
        if (logs.length && !(db.table('workout_sessions') as any[]).some(x => x.date === date)) (db.table('workout_sessions') as any[]).push({ id: `${pid}|${date}`, profile_id: pid, user_id: pid, date, week_number: w, day_name: dn, day: dn, is_completed: true, started_at: `${date}T18:00:00Z`, completed_at: `${date}T19:00:00Z` })
        daySets.push(...logs); rows.push(...logs); totalSets += logs.length
        // the record
        const t = lifter.truth(entry)
        const right = external && t.e1rmKg != null ? t.e1rmKg / (1 + (hi + rirOf(rowEx.intensity)) / 30) : null
        records.push({ week: w, date, day: dn, lift: ex.name, tier: ex.tier ?? null, pattern: entry.movement_pattern, deload, calib, reps: rowEx.reps, sets: rowEx.sets, intensity: rowEx.intensity,
          planKg: ex.suggested_load_kg ?? null, cardKg: rowEx.suggested_load_kg ?? null, added, assist, rightKg: right == null ? null : r1(right), e1rmKg: t.e1rmKg != null ? r1(t.e1rmKg) : null,
          done: logs.map(l => [l.is_bodyweight ? (l.added_load_kg ? `bw+${l.added_load_kg}` : 'bw') : l.weight_kg, l.reps_completed, l.rpe]), ramp: rowEx.calibration_ramp ?? null, note: note?.note ?? null, held: !!note?.held, aheadKg: null, picked: picked[ex.name] ?? null })
      }
      if (readable) {
        const warm = [...(day.warmup?.general?.length ? ['a few easy minutes'] : []), ...(day.warmup?.mobility ?? []).map((i: any) => i.name)].concat(drawn.filter(x => isWarmupMove(x.rowEx)).map(x => x.rowEx.name))
        lived.push(`${dn}: about ${dayLengthParts(day).workMinutes} min`, `  Warm-up: ${warm.join(', ').toLowerCase()}`)
        drawn.filter(x => !isWarmupMove(x.rowEx)).forEach(({ rowEx: e, logs }, i) => lived.push(`  ${i + 1}. ${e.name}${e.superset_label ? ` [pair ${e.superset_label[0]}]` : ''} | ${e.sets} x ${e.reps} | ${[leftOf(e.intensity), restOf(e.rest)].filter(Boolean).join(', ')} | card: ${weightOf(e)}${e.paused ? ', each rep held still for 2 seconds' : ''}${rampOf(e)} | did: ${bandOnly(e) ? 'as written (a band: the app does not know its pull, and nothing here measures it)' : didOf(logs) || 'as written'}`))
        lived.push(...cardioLines(day))
      }
      // FINISH: the testing week / block build-up re-anchor, then the weeks-ahead forecast with today counted.
      const r = planCalibrationAnchors(plan, profile, w, dn, daySets.filter(s => !isWarmupMove({ name: s.exercise_name })), { liftEased: ramp.liftEased, adaptationsKnown: true })
      if (r.changedWeeks.length) { plan = r.next; for (const a of r.applied) anchors.push({ week: w, lift: a.exerciseName, liftedKg: a.liftedKg, next: (a as any).nextWeek?.kg ?? null }) }
      await sweep(date, date)
      // What the week view now says of the same row in the next loading week of this block, to hold against what he just did.
      const after = plan.find(x => x.week_number > w && x.block_number === wk.block_number && !x.is_deload)?.days.find((d: any) => d.day === dn)
      for (const r of records) if (r.date === date) r.aheadKg = after?.exercises.find((e: any) => e.name === r.lift)?.suggested_load_kg ?? null
    }
    if (LIVED.includes(w)) lived.push(`Steps: ${stepsTargetFor(profile).toLocaleString('en-GB')} a day`, '')
  }
  writeFileSync(`${OUT}/${SEED}.${SOURCE}.${process.env.HABIT}.${IDX}.json`, JSON.stringify({ name, level: profile.training_experience, seed: SEED, source: SOURCE, habit: process.env.HABIT, totalSets, records, forecastMoves, anchors, fails, ...(lived.length ? { lived } : {}) }))
}
main().then(() => process.exit(0), e => { process.stderr.write(`${IDX} ${SOURCE}: ${e?.stack ?? e}\n`); process.exit(1) })
