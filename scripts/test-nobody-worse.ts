// ---------------------------------------------------------------------------
// NOBODY COMES OUT WORSE THAN BEFORE THE WAVE (25 Dec 2026, plans-to-nine wave 1; the lead's bar). Two rounds of "right for
// this person on day one" were each right on average and each left some people a worse week than the live app: half the
// chest work, one two-set hinge, a 6 kg squat after a 20 kg one. An average cannot see a person. So: 211 invented people
// (nobody-worse/people.ts), most of them the kind the reviews found, each built with three seeds (ten for a few), held one by one against a
// FROZEN BASELINE measured once from the tree before the wave (nobody-worse/baseline.json; how: nobody-worse/measure.ts).
//
// ADDING OR CHANGING A PERSON: measure the baseline again from that tree (3b9f7d0a). Never re-measure it from a later one:
// a baseline that moves with the code can only agree with it.
// SOMEBODY WHO READS LOWER FOR A GOOD REASON goes on EXCEPTIONS with the reason, by name and by figure. An exception that
// is no longer needed fails too, so the list never outlives its reasons.
// ---------------------------------------------------------------------------
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { cpus, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PEOPLE } from './nobody-worse/people'
import { LIFTS, type Measure } from './nobody-worse/measure'
import { EXCEPTIONS } from './nobody-worse/exceptions'
import { volumeBand } from '../src/lib/weekly-volume'

const HERE = dirname(fileURLToPath(import.meta.url))
let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? `\n      ${Array.isArray(detail) ? detail.join('\n      ') : JSON.stringify(detail)}` : ''}`) }
}

export interface Fault { figure: string; was: number; now: number; said: string }
/** Lower by more than 15% and more than one and a half sets: the lead's tolerance. */
const lower = (was: number, now: number, least = 1.5, share = 0.15) => was - now > Math.max(least, was * share) + 0.05
const VOLUME = ['m_chest', 'm_back', 'm_quads', 'm_hams', 'h_shoulders', 'h_triceps', 'h_glutes', 'h_biceps', 'p_push', 'p_overhead', 'p_row', 'p_pulldown', 'p_hinge', 'p_legs']
const HINGE_FLOOR = 4

/**
 * A FALL FROM TOO MUCH IS NOT A LOSS (26 Dec 2026, wave 2; the lead's ruling, docs/plans/weekly-volume-owner.md 3.8): fewer sets for a
 * muscle that was over its weekly ceiling before (weekly-volume.ts) and still holds eight now, or ten where muscle is the
 * goal with the time for it. Never a list of people and never a moved baseline: whatever this still names is a real loss.
 */
const FED_BY: Record<string, string[]> = { m_chest: ['chest'], m_back: ['back'], m_quads: ['quads'], m_hams: ['hams'], h_shoulders: ['shoulders'], h_glutes: ['glutes'],
  p_push: ['chest'], p_overhead: ['shoulders'], p_row: ['back'], p_pulldown: ['back'], p_hinge: ['hams', 'glutes'], p_legs: ['quads', 'glutes'],
  loaded_push: ['chest'], loaded_overhead: ['shoulders'], loaded_row: ['back'], loaded_pulldown: ['back'], loaded_hinge: ['hams', 'glutes'], loaded_legs: ['quads', 'glutes'] }
const BIG = ['chest', 'back', 'quads', 'hams', 'glutes', 'shoulders']
type Limits = { ceiling: number; keep: number }
const hadTooMuch = (was: Measure, now: Measure, m: string, b: Limits) => (was[`h_${m}`] ?? 0) > b.ceiling && (now[`h_${m}`] ?? 0) >= b.keep
const excused = (f: Fault, was: Measure, now: Measure, b: Limits): boolean => {
  if (f.figure === 'sets') return f.was - f.now <= BIG.filter(m => hadTooMuch(was, now, m, b)).reduce((n, m) => n + Math.max(0, (was[`h_${m}`] ?? 0) - (now[`h_${m}`] ?? 0)), 0) + 0.05
  return (FED_BY[f.figure] ?? []).some(m => hadTooMuch(was, now, m, b))
}

export function compare(was: Measure, now: Measure, limits: Limits = { ceiling: Infinity, keep: 8 }): Fault[] {
  return faults(was, now).filter(f => !excused(f, was, now, limits))
}
function faults(was: Measure, now: Measure): Fault[] {
  const out: Fault[] = [], at = (m: Measure, k: string) => m[k] ?? 0
  const fault = (figure: string, a: number, b: number) => out.push({ figure, was: a, now: b, said: `${figure} ${a} > ${b}` })
  for (const k of VOLUME) if (lower(at(was, k), at(now, k))) fault(k, at(was, k), at(now, k))
  if (at(now, 'p_hinge') < Math.min(HINGE_FLOOR, at(was, 'p_hinge')) - 0.35 && !out.some(f => f.figure === 'p_hinge')) fault('p_hinge', at(was, 'p_hinge'), at(now, 'p_hinge'))
  if (lower(was.sets, now.sets, 3, 0.08)) fault('sets', was.sets, now.sets)
  // Sets with a weight in them, by movement (not counting a bar that is too heavy for her: measure.ts), the week's cardio minutes, and
  // no stand-in she cannot do yet herself (the third review, 25 Dec 2026).
  for (const p of LIFTS) if (lower(at(was, `l_${p}`), at(now, `L_${p}`))) fault(`loaded_${p}`, at(was, `l_${p}`), at(now, `L_${p}`))
  if (lower(was.cardio, now.cardio, 10, 0.2)) fault('cardio', was.cardio, now.cardio)
  if (at(now, 'held') > 0) fault('held', 0, at(now, 'held'))
  if (now.days < was.days - 0.3) fault('days', was.days, now.days)
  for (const p of LIFTS) { const k = `d_${p}`; if (at(was, k) - at(now, k) > 0.4 && at(now, k) < 2) fault(k, at(was, k), at(now, k)) }
  if (now.thinnest < was.thinnest - 0.9 && now.thinnest < 8) fault('thinnest', was.thinnest, now.thinnest)
  if (now.idle > 0) fault('idle', was.idle, now.idle)
  if (now.over > was.over) fault('over', was.over, now.over)
  for (const p of LIFTS) {
    // The last block's heaviest work, against what it was. A press or a row done with a bar the app itself says is too heavy
    // for her is not a weight to live up to (measure.ts); a squat or a hinge is.
    const before = at(was, `${p === 'legs' || p === 'hinge' ? 'b' : 'r'}4_${p}`), after = at(now, `b4_${p}`)
    if (before > 0 && after < before * 0.85) fault(`end_${p}`, before, after)
    // ...and the second block's, the first after the testing week (a squat with a bar that is too heavy for her is not missed yet).
    const b2 = at(was, `r2_${p}`), a2 = at(now, `b2_${p}`)
    if (b2 > 0 && a2 < b2 * 0.85) fault(`b2_${p}`, b2, a2)
  }
  if (now.fell > was.fell + 0.05) fault('fell', was.fell, now.fell)
  if (now.stuck > 0.3) fault('stuck', was.stuck, now.stuck)
  return out
}

const run = (part: number, parts: number, out: string) => new Promise<void>((done, fail) => {
  execFile(process.execPath, ['--import', 'tsx', join(HERE, 'nobody-worse/measure.ts')], { cwd: join(HERE, '..'), env: { ...process.env, NODE_ENV: 'production', TREE: join(HERE, '..'), PART: `${part}/${parts}`, OUT: out }, maxBuffer: 1 << 28 }, err => (err ? fail(err) : done()))
})

void (async () => {
  const baseline = JSON.parse(readFileSync(join(HERE, 'nobody-worse/baseline.json'), 'utf8')) as Record<string, Measure | null>
  const dir = mkdtempSync(join(tmpdir(), 'nobody-worse-')), parts = Math.max(1, Math.min(8, cpus().length)), now: Record<string, Measure | null> = {}
  try {
    await Promise.all(Array.from({ length: parts }, (_, i) => run(i, parts, join(dir, `${i}.json`))))
    for (let i = 0; i < parts; i++) Object.assign(now, JSON.parse(readFileSync(join(dir, `${i}.json`), 'utf8')))
  } finally { rmSync(dir, { recursive: true, force: true }) }

  console.log('\n1. The comparison itself')
  check(`every person has a baseline and a plan today (${PEOPLE.length})`, PEOPLE.length >= 200 && PEOPLE.every(p => p.id in baseline && now[p.id]), PEOPLE.filter(p => !(p.id in baseline) || !now[p.id]).map(p => p.id))
  // Only the seven-day people whose plans crashed before the wave have none.
  const none = PEOPLE.filter(p => !baseline[p.id]).map(p => p.id)
  check(`only seven-day people had no plan before the wave (${none.length})`, none.every(id => PEOPLE.find(p => p.id === id)!.profile.training_days.every((d: { available: boolean }) => d.available)), none)
  {
    // The detector fires on a person whose week really was cut, and stays quiet on the same week twice.
    const m = baseline['db-beg']!, said = compare({ ...m, cardio: 40 }, { ...m, p_row: m.p_row * 0.6, m_chest: m.m_chest * 0.5, p_hinge: 2, fell: 2, thinnest: 5, over: 3, idle: 1, stuck: 1, b4_legs: m.b4_legs / 2, b2_legs: m.b2_legs / 2, L_row: 0, cardio: 0, held: 1, days: m.days - 1, sets: m.sets * 0.8 }).map(f => f.figure)
    check('a week cut on purpose is caught on every figure, and the same week is not', ['p_row', 'm_chest', 'p_hinge', 'fell', 'thinnest', 'over', 'idle', 'stuck', 'end_legs', 'b2_legs', 'loaded_row', 'cardio', 'held', 'days', 'sets'].every(k => said.includes(k)) && compare(m, m).length === 0, said)
  }

  {
    const m = baseline['db-beg']!, b = { ceiling: 20, keep: 8 }, fat = { ...m, m_chest: 30, h_chest: 34, sets: 80 }
    const said = (now: Measure, was: Measure = fat) => compare(was, now, b).map(f => f.figure).filter(k => ['m_chest', 'sets', 'm_back'].includes(k)).join()
    check('sixteen chest sets where there were thirty-four is no loss, and nor is the week they came off', said({ ...fat, m_chest: 14, h_chest: 16, sets: 64 }) === '', said({ ...fat, m_chest: 14, h_chest: 16, sets: 64 }))
    check('...but seven is, and a muscle that was not over its ceiling is never excused', said({ ...fat, m_chest: 6, h_chest: 7 }).includes('m_chest') && said({ ...fat, m_back: 1, h_back: 1 }).includes('m_back') && said({ ...fat, m_chest: 9, h_chest: 10 }, { ...fat, h_chest: 19 }).includes('m_chest'))
    check('...and a week that lost more sets than the muscles had over is still named', said({ ...fat, m_chest: 14, h_chest: 16, sets: 55 }).includes('sets'))
  }

  console.log('\n2. Person by person')
  const worse: string[] = [], used = new Set<string>()
  let compared = 0
  for (const p of PEOPLE) {
    const was = baseline[p.id], is = now[p.id]
    if (!was || !is) continue
    compared++
    const band = volumeBand(p.profile, Math.round(is.days), new Set())
    const left = compare(was, is, { ceiling: band.ceiling, keep: band.keep }).filter(f => {
      // An exception covers a fall of up to half, and never a rise in days stuck, over time or idle.
      const e = EXCEPTIONS.find(x => x.who.includes(p.id) && x.figures.includes(f.figure) && f.now >= f.was / 2 && !(f.now > f.was))
      if (e) used.add(`${p.id}|${f.figure}`)
      return !e
    })
    if (left.length > 0) {
      const q = p.profile
      worse.push(`${p.id} (${q.gender} ${q.age}, ${q.weight_kg} kg, ${q.training_experience}, ${q.kit_statements?.[0]?.items ?? q.equipment_access}, ${q.fitness_goal}, ${q.session_duration_preference}, ${q.injuries.join('+') || 'no injury'}${q.health_conditions.length ? `, ${q.health_conditions}` : ''}): ${left.map(f => f.said).join('; ')}`)
    }
  }
  check(`nobody comes out worse than before the wave (${compared} people compared)`, compared > 200 && worse.length === 0, worse)

  console.log('\n3. The exceptions')
  for (const e of EXCEPTIONS) console.log(`  - ${e.who.length} ${e.who.length === 1 ? 'person' : 'people'} (${e.who.join(', ')}): ${e.why} [${e.figures.join(', ')}]`)
  // An exception nobody in it needs any more is out of date.
  const idle = EXCEPTIONS.flatMap(e => e.who.filter(w => !e.figures.some(f => used.has(`${w}|${f}`))))
  check(`every exception is still needed by the person it names (${new Set(EXCEPTIONS.flatMap(e => e.who)).size} people)`, idle.length === 0, idle)

  // THE TABLE, printed every run: the whole group, a week, before the wave and now.
  const mean = (m: Record<string, Measure | null>, k: string) => { const l = PEOPLE.filter(p => baseline[p.id] && now[p.id]); return (l.reduce((a, p) => a + (m[p.id]![k] ?? 0), 0) / l.length).toFixed(2) }
  console.log(`\n  a week, before > now: ${[['sets', 'sets'], ['m_chest', 'chest'], ['m_back', 'back'], ['h_shoulders', 'shoulders'], ['m_quads', 'quads'], ['m_hams', 'hamstrings'], ['h_glutes', 'glutes'], ['p_push', 'push'], ['p_overhead', 'overhead'], ['p_row', 'row'], ['p_pulldown', 'pulldown'], ['p_hinge', 'hinge'], ['p_legs', 'squat and lunge'], ['thinnest', 'thinnest day'], ['longest', 'longest day, minutes'], ['over', 'days over the time'], ['idle', 'days mostly of mobility'], ['cardio', 'cardio minutes'], ['stuck', 'days on one small weight'], ['fell', 'main lifts that fell back']].map(([k, n]) => `${n} ${mean(baseline, k)} > ${mean(now, k)}`).join('; ')}`)
  console.log(`\nnobody-worse: ${ran} checks ran, ${failures} failed`)
  process.exit(failures > 0 ? 1 : 0)
})()
