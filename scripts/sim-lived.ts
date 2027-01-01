// ---------------------------------------------------------------------------
// npm run sim:lived: twelve made-up people, 11 weeks each, on both plan sources and both habits (scripts/sim-lived/live.ts says what each
// does). It measures; it never fails. docs/plans/sim-lived.md says how to read it.
//   --seeds s1,s2      how many draws of plan and person (default s1)
//   --people FILE      another people file
//   --save FILE        keep the records
//   --compare FILE     an earlier --save: the same table beside it, and every card that is now heavier than it was
//   --trace 7 "Lift"   one person's lift, session by session
// ---------------------------------------------------------------------------
import { execFile } from 'node:child_process'
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'

const args = process.argv.slice(2)
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : args[i + 1] }
const root = fileURLToPath(new URL('..', import.meta.url)), people = resolve(opt('people') ?? join(root, 'scripts/sim-lived/people.json'))
const seeds = (opt('seeds') ?? 's1').split(','), SOURCES = ['blueprint', 'scored'], HABITS = ['honest', 'ticker']
type Rec = { week: number; date: string; day: string; lift: string; deload: boolean; calib: boolean; reps: string; sets: number; intensity: string; planKg: number | null; cardKg: number | null; rightKg: number | null; aheadKg: number | null; done: [number | string, number, number | null][]; ramp: string | null; note: string | null }
type Run = { seed: string; source: string; habit: string; idx: number; name: string; records: Rec[]; forecastMoves: { after: string; name: string; weekNumber: number; fromKg: number; toKg: number }[]; anchors: { week: number; lift: string; liftedKg: number; next: number | null }[]; fails: string[] }
const OFF = 0.10

async function live(): Promise<Run[]> {
  const out = mkdtempSync(join(tmpdir(), 'lived-'))
  try {
    await build({ entryPoints: [join(root, 'scripts/sim-lived/live.ts')], bundle: true, platform: 'node', format: 'esm', outfile: join(out, 'live.mjs'), tsconfig: join(root, 'tsconfig.json'), define: { 'import.meta.env': '{}' }, logLevel: 'error',
      banner: { js: "import { createRequire as __r } from 'node:module'; const require = __r(import.meta.url);" } })
    const jobs = seeds.flatMap(PLAN_SEED => SOURCES.flatMap(PLAN_SOURCE => HABITS.flatMap(HABIT => JSON.parse(readFileSync(people, 'utf8')).map((_: unknown, i: number) => ({ PLAN_SEED, PLAN_SOURCE, HABIT, PERSON: String(i) })))))
    await Promise.all([0, 1, 2, 3].map(async () => {
      for (let job = jobs.shift(); job; job = jobs.shift()) {
        const env = { ...process.env, TZ: 'UTC', NODE_ENV: 'production', OUT: out, PEOPLE: people, ...job }
        await new Promise<void>((ok, no) => execFile('node', [join(out, 'live.mjs')], { env }, (e, _o, err) => (e ? no(new Error(`${JSON.stringify(job)}\n${err}`)) : ok())))
      }
    }))
    return readdirSync(out).filter(f => f.endsWith('.json')).sort().map(f => ({ ...JSON.parse(readFileSync(join(out, f), 'utf8')), idx: Number(f.split('.').at(-2)) }))
  } finally { rmSync(out, { recursive: true, force: true }) }
}

const pct = (r: Rec) => r.cardKg! / r.rightKg! - 1
const counts = (r: Rec) => r.cardKg != null && r.rightKg != null && !r.deload
/** Per week: loaded lifts on a loading or testing card, how many over 10% heavy, how many over 10% light. */
function table(runs: Run[]): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const source of SOURCES) for (const habit of HABITS) {
    const rs = runs.filter(r => r.source === source && r.habit === habit).flatMap(r => r.records).filter(counts)
    out[`${source}, ${habit}`] = Array.from({ length: 11 }, (_, i) => i + 1).map(w => {
      const at = rs.filter(r => r.week === w)
      return at.length === 0 ? '' : `${at.filter(r => pct(r) > OFF).length}/${at.filter(r => pct(r) < -OFF).length}/${at.length}`
    })
    const ahead = rs.filter(r => !r.calib && r.aheadKg != null && r.aheadKg < r.cardKg! && r.done.length >= r.sets && r.done.every(d => d[1] >= Number(r.reps.match(/\d+/)?.[0] ?? 0) && Number(d[0]) >= r.cardKg! && (d[2] ?? 0) < 9.5))
    out[`${source}, ${habit}`].push(`${ahead.length}`)
  }
  return out
}
function print(now: Run[], was: Run[] | null) {
  console.log('\nOver 10% too heavy / over 10% too light / loaded lifts that week (deloads left out). Last column: sessions done in full at the card\'s weight, none Hard, whose next loading week is printed lighter.\n')
  const a = table(now), b = was ? table(was) : null
  console.log(['', ...Array.from({ length: 11 }, (_, i) => `w${i + 1}`), 'dips'].map((x, i) => x.padEnd(i ? 11 : 26)).join(''))
  for (const k of Object.keys(a)) {
    if (b) console.log([`${k} BEFORE`, ...b[k]].map((x, i) => x.padEnd(i ? 11 : 26)).join(''))
    console.log([b ? `${k} NOW` : k, ...a[k]].map((x, i) => x.padEnd(i ? 11 : 26)).join(''))
  }
  const away = (rs: Run[], f: (r: Rec) => boolean) => { const v = rs.flatMap(r => r.records).filter(r => counts(r) && r.week > 1 && f(r)).map(r => Math.abs(pct(r))); return `${(100 * v.reduce((x, y) => x + y, 0) / v.length).toFixed(1)}%` }
  for (const h of HABITS) console.log(`\n${h}: a card is on average ${was ? `${away(was.filter(r => r.habit === h), () => true)} then, ` : ''}${away(now.filter(r => r.habit === h), () => true)} from the right weight in weeks 2-11`)
  if (!was) return
  const old = new Map(was.flatMap(r => r.records.map(x => [`${r.seed}|${r.source}|${r.habit}|${r.idx}|${x.date}|${x.lift}`, x] as const)))
  const up: string[] = []
  let heavierAndHigh = 0, lighter = 0
  for (const r of now) for (const x of r.records) {
    const o = old.get(`${r.seed}|${r.source}|${r.habit}|${r.idx}|${x.date}|${x.lift}`)
    if (!o || o.cardKg == null || x.cardKg == null || o.cardKg === x.cardKg) continue
    if (x.cardKg < o.cardKg) { lighter++; continue }
    if (x.rightKg != null && counts(x) && pct(x) > OFF) heavierAndHigh++
    up.push(`${r.habit === 'ticker' ? 'ticker ' : ''}${r.source} ${r.name.split(' ')[0]} w${x.week} ${x.lift}: ${o.cardKg} -> ${x.cardKg} (right ${x.rightKg}) | ${x.note ?? ''}`)
  }
  console.log(`\n${lighter} cards lighter than before, ${up.length} heavier, ${heavierAndHigh} of those now over 10% too heavy:`)
  for (const l of up) console.log(`  ${l}`)
}

async function main() {
  const now = await live()
  const save = opt('save'), compare = opt('compare'), trace = args.indexOf('--trace')
  if (save) writeFileSync(save, JSON.stringify(now))
  if (trace >= 0) {
    for (const r of now.filter(r => r.idx === Number(args[trace + 1]) - 1)) for (const lift of args.slice(trace + 2).filter(a => !a.startsWith('--'))) {
      console.log(`\n== ${r.name} | ${r.seed} ${r.source} ${r.habit} | ${lift}`)
      for (const x of r.records) if (x.lift === lift) console.log(` w${x.week} ${x.day.slice(0, 3)} plan ${x.planKg} card ${x.cardKg} right ${x.rightKg} ahead ${x.aheadKg} | ${x.sets}x${x.reps} ${x.intensity.slice(0, 7)}${x.deload ? ' deload' : ''}${x.ramp ? ` ${x.ramp}` : ''} | did ${x.done.map(d => `${d[0]}x${d[1]}${d[2] != null ? `@${d[2]}` : ''}`).join(' ')} | ${x.note ?? ''}`)
      for (const a of r.anchors) if (a.lift === lift) console.log('   anchor', JSON.stringify(a))
      for (const a of r.forecastMoves) if (a.name === lift) console.log('   forecast', JSON.stringify(a))
    }
    return
  }
  print(now, compare ? JSON.parse(readFileSync(compare, 'utf8')) as Run[] : null)
}
void main()
