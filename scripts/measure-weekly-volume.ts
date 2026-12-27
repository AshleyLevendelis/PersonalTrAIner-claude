// EACH MUSCLE'S WEEK, MEASURED (wave 2): the same seeded, invented people on any tree, counted with THIS tree's ledger.
//   TREE=/path/to/checkout PART=0/4 OUT=file.json npx tsx scripts/measure-weekly-volume.ts     (measures)
//   npx tsx scripts/measure-weekly-volume.ts a.json,b.json [after.json,...]                     (adds the parts up, side by side)
import { readFileSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { treeAt, buildPlan } from './nobody-worse/measure'
import { volumePerson } from './weekly-volume/people'
import { BIG_MUSCLES, weekLedger, volumeBand, directMuscles, liftingDayCount } from '../src/lib/weekly-volume'
import { effectiveRecoveryCapacity } from '../src/lib/concurrent-activity'
import { getExerciseEntry } from '../src/lib/exercise-db'

const PEOPLE = 640
const PUSH = ['horizontal_push', 'vertical_push'], PULL = ['horizontal_pull', 'vertical_pull']
const setsOf = (days: any[], ps: string[]) => days.reduce((n, d) => n + d.exercises.reduce((a: number, e: any) => { const x = getExerciseEntry(e.name); return a + (x && x.mechanics_tier !== 'primer' && ps.includes(x.movement_pattern) ? e.sets : 0) }, 0), 0)

async function run(): Promise<void> {
  const t = await treeAt(process.env.TREE ?? join(dirname(fileURLToPath(import.meta.url)), '..')), [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number)
  const out: any[] = [], from = Date.now()
  let spent = 0
  for (let k = part; k < PEOPLE; k += parts) {
    const p = volumePerson(k)
    try {
      const t0 = Date.now(), weeks = buildPlan(t, p.profile, `vol|${k}`); spent += Date.now() - t0
      const loading = weeks.filter((w: any) => !w.is_deload), pool = t.plan.getConstrainedPool(p.profile, [], { block: 3 })
      const cap = t.plan.sessionSetCap(p.profile, p.profile.training_experience) ?? Infinity, max = t.duration.getSessionMaximumSeconds(p.profile.session_duration_preference), min = t.duration.getSessionMinimumSeconds(p.profile.session_duration_preference)
      const band = volumeBand(p.profile, liftingDayCount(loading[1].days), directMuscles(pool))
      const row: any = { k, low: effectiveRecoveryCapacity(p.profile) === 'low', len: p.profile.session_duration_preference, days: liftingDayCount(loading[1].days), level: p.profile.training_experience, inj: (p.profile.injuries ?? []).length, floor: Math.max(...Object.values(band.floor)), w: [] }
      for (const w of loading) {
        const l = weekLedger(w.days), ds = w.days.filter((d: any) => d.exercises.length > 0), secs = ds.map((d: any) => t.duration.estimateRequiredDaySeconds(d))
        const sl = setsOf(w.days, ['single_leg']) / 2, q = setsOf(w.days, ['knee_dominant', 'isolation_quad']) + sl, h = setsOf(w.days, ['hip_hinge', 'isolation_hamstring']) + sl, pu = setsOf(w.days, PUSH), pl = setsOf(w.days, PULL)
        row.w.push({ n: w.week_number, l: BIG_MUSCLES.map(m => l[m]), under: BIG_MUSCLES.filter(m => l[m] < band.floor[m]), over: BIG_MUSCLES.filter(m => l[m] > band.ceiling), worst: Math.max(...BIG_MUSCLES.map(m => l[m] - band.ceiling)),
          sets: ds.reduce((n: number, d: any) => n + t.plan.beginnerWorkingSets(d), 0), mins: secs.reduce((a: number, b: number) => a + b, 0) / 60, late: secs.filter((s: number) => s > max + 1).length, capped: ds.filter((d: any) => t.plan.beginnerWorkingSets(d) > cap).length, thin: secs.filter((s: number) => s < min).length, nd: ds.length,
          band: pu && pl && (pu > pl || pl > pu * 1.5) ? 1 : 0, push15: pl && pu > pl * 1.5 ? 1 : 0, thigh: q + h >= 8 && (q > h * 2.5 || h > q * 2.5) ? 1 : 0,
          lost: [['knee_dominant', 'single_leg'], ['hip_hinge'], PUSH, PULL].filter(ps => setsOf(w.days, ps) === 0).length })
      }
      out.push(row)
    } catch (e: any) { out.push({ k, failed: String(e.message).slice(0, 80) }) }
  }
  writeFileSync(process.env.OUT!, JSON.stringify({ rows: out, ms: spent }))
  console.log('people', out.length, 'failed', out.filter(r => r.failed).length, 'ms a plan', Math.round(spent / out.length), 'took', Math.round((Date.now() - from) / 1000))
}
function report(files: string): Record<string, string> {
  const parts = files.split(',').map(f => JSON.parse(readFileSync(f, 'utf8'))), R = parts.flatMap(p => p.rows).filter((r: any) => !r.failed), W = R.flatMap((r: any) => r.w)
  const pc = (n: number, d: number) => (100 * n / d).toFixed(1) + '%', mean = (f: (w: any) => number) => (W.reduce((n, w) => n + f(w), 0) / W.length).toFixed(1), at = (r: any, n: number) => r.w.find((w: any) => w.n === n)
  const healthy = R.filter((r: any) => !r.low && r.inj === 0 && r.days >= 3)
  return { people: String(R.length), 'under floor, any loading week': pc(R.filter((r: any) => r.w.some((w: any) => w.under.length)).length, R.length), 'under floor, week 3': pc(R.filter((r: any) => at(r, 3).under.length).length, R.length), 'under 4 (or his 8), healthy 3+ days, week 3': pc(healthy.filter((r: any) => at(r, 3).under.length).length, healthy.length),
    'over ceiling, week 3': pc(R.filter((r: any) => at(r, 3).over.length).length, R.length), 'over by more than 2, week 3': pc(R.filter((r: any) => at(r, 3).worst > 2).length, R.length), 'under, muscle-weeks': pc(W.reduce((n, w) => n + w.under.length, 0), W.length * 6), 'over, muscle-weeks': pc(W.reduce((n, w) => n + w.over.length, 0), W.length * 6),
    'sets a week': mean(w => w.sets), 'required minutes a week': mean(w => w.mins), 'days over the time': String(W.reduce((n, w) => n + w.late, 0)), 'days over the set cap': String(W.reduce((n, w) => n + w.capped, 0)), 'days under his minimum before optional': pc(W.reduce((n, w) => n + w.thin, 0), W.reduce((n, w) => n + w.nd, 0)),
    'push:pull outside 1 to 1.5, weeks': String(W.reduce((n, w) => n + w.band, 0)), 'pushing over 1.5x pulling, weeks': String(W.reduce((n, w) => n + w.push15, 0)), 'thigh past 2.5x, weeks': String(W.reduce((n, w) => n + w.thigh, 0)), 'patterns missing, week-patterns': String(W.reduce((n, w) => n + w.lost, 0)),
    'low recovery, sets a week': (() => { const L = R.filter((r: any) => r.low).flatMap((r: any) => r.w); return (L.reduce((n: number, w: any) => n + w.sets, 0) / L.length).toFixed(1) })(), 'ms a plan': String(Math.round(parts.reduce((n, p) => n + p.ms, 0) / R.length)),
    'who is under, week 3': BIG_MUSCLES.map(m => m + ' ' + R.filter((r: any) => at(r, 3).under.includes(m)).length).join(' '), 'who is over, week 3': BIG_MUSCLES.map(m => m + ' ' + R.filter((r: any) => at(r, 3).over.includes(m)).length).join(' ') }
}
const files = process.argv.slice(2)
if (files.length === 0) void run()
else {
  const cols = files.map(report)
  for (const k of Object.keys(cols[0])) console.log(k.padEnd(48), cols.map(c => c[k]).join('  ->  '))
  if (files.length === 2) { // who grew, on low recovery
    const read = (f: string) => new Map(f.split(',').flatMap(x => JSON.parse(readFileSync(x, 'utf8')).rows).filter((r: any) => !r.failed).map((r: any) => [r.k, r]))
    const a = read(files[0]), b = read(files[1]); const mean = (r: any) => r.w.reduce((n: number, w: any) => n + w.sets, 0) / r.w.length
    const grew = [...b.values()].filter((r: any) => r.low && a.has(r.k) && mean(r) > mean(a.get(r.k)) + 0.5)
    console.log('low-recovery people whose week grew'.padEnd(48), grew.length, grew.slice(0, 12).map((r: any) => `${r.k}:${mean(a.get(r.k)).toFixed(0)}>${mean(r).toFixed(0)}`).join(' '))
  }
}
