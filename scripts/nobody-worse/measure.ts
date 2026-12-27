// WHAT A WEEK ASKS OF ONE PERSON, as numbers: the measuring half of test:nobody-worse. Run on its own it measures a tree:
//   TREE=/path/to/a/checkout OUT=file.json [PART=0/4] npx tsx scripts/nobody-worse/measure.ts
// The frozen baseline (baseline.json) was measured this way ONCE, from the tree before "plans to nine" wave 1 (3b9f7d0a).
// Averages over the loading weeks and over the seeds; a lighter week is lighter on purpose and is not read.
import { writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PEOPLE, seedsFor } from './people'

export interface Measure {
  /** Direct sets a week by first muscle (m_), by movement (p_), and training days a week holding each movement (d_). */
  [k: string]: number
}
const MUSCLES: [string, RegExp][] = [['chest', /chest|pector/], ['shoulders', /front delt|anterior delt|lateral delt|shoulder/], ['back', /lat\b|lats|rhomb|trap|upper back|teres|rear delt/], ['triceps', /tricep/], ['biceps', /bicep|brachi/],
  ['quads', /quad/], ['hams', /hamstring/], ['glutes', /glute/], ['calves', /calves|gastro|soleus/], ['core', /core|obliq|abdom/]]
const PATTERN: Record<string, string> = { horizontal_push: 'push', vertical_push: 'overhead', horizontal_pull: 'row', vertical_pull: 'pulldown', hip_hinge: 'hinge', knee_dominant: 'legs', single_leg: 'legs', carry: 'carry' }
export const LIFTS = ['push', 'overhead', 'row', 'pulldown', 'hinge', 'legs']
const START = '2026-09-07T08:00:00.000Z'
const LONGEST: Record<string, number> = { '20-30': 30, '30-45': 45, '45-60': 60, '60-90': 90, '90+': 120 }
const midReps = (r: unknown) => { const m = /^(\d+)(?:-(\d+))?/.exec(String(r)); return m && !/s$|m$|min/.test(String(r)) ? (Number(m[1]) + Number(m[2] ?? m[1])) / 2 : null }

export interface Tree { plan: any; seed: any; duration: any; db: any; load: any }
export async function treeAt(root: string): Promise<Tree> {
  const at = (f: string) => import(join(root, 'src/lib', f + '.ts'))
  const [plan, seed, duration, db, load] = await Promise.all(['exercise-plan', 'seeded-random', 'session-duration', 'exercise-db', 'load-prescription'].map(at))
  return { plan, seed, duration, db, load }
}
export function buildPlan(t: Tree, profile: any, key: string): any[] { return buildBoth(t, profile, key).weeks }
/** The plan and the week it was built from (generation's own base week, before any slot is given the version he can do). */
export function buildBoth(t: Tree, profile: any, key: string): { base: any[]; weeks: any[] } {
  const w = console.warn, l = console.log
  console.warn = () => {}; console.log = () => {}
  t.plan.setRandomSource(t.seed.seededRngFromKey(key))
  try { const base = structuredClone(t.plan.generateExercisePlan(profile, []).plan); return { base, weeks: t.plan.generateMesocycle(profile, structuredClone(base), [], undefined, START) } } finally { t.plan.resetRandomSource(); console.warn = w; console.log = l }
}
/** One plan's figures. Null where the plan could not be built (the tree before the wave crashed on some seven-day weeks). */
export function measurePlan(t: Tree, profile: any, weeks: any[]): Measure {
  const out: Measure = {}, add = (k: string, v: number) => { out[k] = (out[k] ?? 0) + v }
  const loading = weeks.filter(w => !w.is_deload), n = loading.length || 1
  let thinnest = Infinity, longest = 0, over = 0, idle = 0
  /** Each training day's first loaded compound: its best worth, and its heaviest weight, block by block. */
  const lead = new Map<string, { worth: number[]; kg: number[]; name: string[]; pattern: string[]; bar: boolean[] }>()
  for (const [name] of MUSCLES) { out[`m_${name}`] = 0; out[`h_${name}`] = 0 }
  for (const p of [...LIFTS, 'carry']) { out[`p_${p}`] = 0; if (p !== 'carry') { out[`d_${p}`] = 0; out[`l_${p}`] = 0; out[`L_${p}`] = 0 } }
  out.cardio = 0
  for (const w of loading) {
    for (const d of w.days) {
      // Cardio minutes on offer a week, required or optional; optional mobility is not cardio.
      add('cardio', ((d.recommendedCardio && !/mobility/i.test(d.recommendedCardio.activity) ? d.recommendedCardio.duration : 0) + (d.plannedActivity?.duration ?? 0)) / n)
      const work = d.exercises.map((e: any) => ({ e, x: t.db.getExerciseEntry(e.name) })).filter(({ x }: any) => x && x.mechanics_tier !== 'primer' && x.mechanics_tier !== 'cardio')
      if (work.length === 0) continue
      let sets = 0
      const first = work.find(({ e, x }: any) => /_compound$/.test(x.mechanics_tier) && x.movement_pattern !== 'carry' && e.suggested_load_kg && midReps(e.reps))
      if (first) {
        const { e, x } = first, both = e.suggested_load_kg * (t.load.isPerSideLoad(x) ? 2 : 1), at = w.block_number - 1
        const l = lead.get(d.day) ?? { worth: [], kg: [], name: [], pattern: [], bar: [] }
        l.worth[at] = Math.max(l.worth[at] ?? 0, both * (1 + midReps(e.reps)! / 30)); l.kg[at] = Math.max(l.kg[at] ?? 0, both)
        // (A good morning is a light move that happens to use a bar, never the bar a movement had moved up to: 26 Dec 2026.)
        l.name[at] = e.name; l.pattern[at] = PATTERN[x.movement_pattern] ?? ''; l.bar[at] = e.name !== 'Good Mornings' && /^(barbell|ez_bar)$/.test(String(t.load.loadingMode(x)))
        lead.set(d.day, l)
      }
      const here = new Set<string>()
      for (const { e, x } of work) {
        sets += e.sets
        // Direct sets for the first muscle a move trains; half for the others it names as its own work.
        const muscles = [...new Set((x.primary_muscles ?? []).map((m: string) => MUSCLES.find(([, re]) => re.test(m.toLowerCase()))?.[0]).filter(Boolean))] as string[]
        muscles.forEach((m, i) => { if (i === 0) add(`m_${m}`, e.sets / n); add(`h_${m}`, e.sets * (i === 0 ? 1 : 0.5) / n) })
        const p = PATTERN[x.movement_pattern]
        if (!p) continue
        add(`p_${p}`, e.sets / n); here.add(p)
        // The lift's worth as a max, both hands counted, so two dumbbells and a bar compare.
        const reps = midReps(e.reps), kg = e.suggested_load_kg
        if (p !== 'carry' && reps && kg) {
          const max = kg * (t.load.isPerSideLoad(x) ? 2 : 1) * (1 + reps / 30), k = `b${w.block_number}_${p}`
          out[k] = Math.max(out[k] ?? 0, max)
          // ...and the exercise's own best in that block, so a weight is compared with the same exercise's weight (k4|Bench Press).
          const own = `k${w.block_number}_${p}|${e.name}`
          out[own] = Math.max(out[own] ?? 0, max)
          // ...and the heaviest that is not simply the empty bar over the app's own estimate for this person: nobody is worse
          // off for no longer pressing a bar the app says is too heavy for her (first-block.ts).
          const bare = /^(barbell|ez_bar)$/.test(String(t.load.loadingMode(x)))
            && t.load.prescribeLoad(x, profile, { targetRpeLabel: 'RPE 7', repRangeLabel: '8-12' }).hold === 'floor'
          // Sets with a weight in them: all of them (L_), and without a bar that is too heavy for her (l_), as r and b below.
          add(`L_${p}`, e.sets / n); if (!bare) add(`l_${p}`, e.sets / n)
          if (!bare) out[`r${w.block_number}_${p}`] = Math.max(out[`r${w.block_number}_${p}`] ?? 0, max)
        }
      }
      add('sets', sets / n); add('days', 1 / n)
      for (const p of here) if (p !== 'carry') add(`d_${p}`, 1 / n)
      thinnest = Math.min(thinnest, sets)
      // A day mostly of optional mobility: seven working sets or fewer beside a quarter of an hour or more of it.
      if (sets <= 7 && !['20-30', '30-45'].includes(profile.session_duration_preference) && (d.mobilityFiller?.duration ?? 0) >= 15) idle++
      const minutes = t.duration.estimateRequiredDaySeconds(d) / 60
      longest = Math.max(longest, minutes)
      if (minutes > LONGEST[profile.session_duration_preference] + 0.5) over++
    }
  }
  // Days whose main lift fell back in a later block (the same lift worth well under what it was, or a movement that had moved up
  // to the bar on a lighter implement again), and days that print one small weight for all sixteen weeks.
  let fell = 0, stuck = 0
  for (const l of lead.values()) {
    const back = (i: number, j: number) => l.worth[i] > 0 && l.worth[j] > 0 && ((l.name[i] === l.name[j] && l.worth[j] < l.worth[i] * 0.7)
      || (l.pattern[i] === l.pattern[j] && l.bar[i] && !l.bar[j] && l.worth[j] < l.worth[i] * 0.85))
    if ([1, 2, 3].some(j => [0, 1, 2].some(i => i < j && back(i, j)))) fell++
    if ([0, 1, 2, 3].every(i => l.name[i] === l.name[0] && l.kg[i] > 0 && l.kg[i] === l.kg[0]) && l.kg[0] <= 12) stuck++
  }
  return { ...out, fell, stuck, thinnest: Number.isFinite(thinnest) ? thinnest : 0, longest, over, idle }
}
/**
 * STAND-INS THAT ARE THEMSELVES HELD BACK (exercise-plan.ts heldBackNow): moves of the first week that generation's own week does
 * not hold on that day and that this person cannot do yet. A push-up version is judged by its own ladder (test:day-one-versions).
 */
export function heldStandIns(t: Tree, profile: any, base: any[], weeks: any[]): string[] {
  if (!t.plan.heldBackNow) return []
  const on = new Map(base.map((d: any) => [d.day, new Set(d.exercises.map((e: any) => e.name))]))
  return weeks[0].days.flatMap((d: any) => d.exercises.map((e: any) => e.name).filter((n: string) => { const x = t.db.getExerciseEntry(n)
    // (One end of a landmine or T-bar bar is on the floor: half the weight, the one stand-in for a bar row she may have.)
    return x && !/Push-Ups|Landmine Row|T-Bar Rows/.test(n) && !on.get(d.day)?.has(n) && t.plan.heldBackNow(x, { ...profile, plan_week: { block: 0, late: false } }) }))
}
export function measurePerson(t: Tree, id: string, profile: any, seeds: readonly string[] = seedsFor(id)): Measure | null {
  const all: Measure[] = []
  const held = new Set<string>()
  for (const s of seeds) { try { const { base, weeks } = buildBoth(t, profile, `nw|${id}|${s}`); all.push(measurePlan(t, profile, weeks)); for (const n of heldStandIns(t, profile, base, weeks)) held.add(n) } catch { /* no plan on this tree */ } }
  if (all.length === 0) return null
  const keys = new Set(all.flatMap(m => Object.keys(m))), mean: Measure = {}
  // (An exercise's own weight is averaged over the plans that hold it; everything else over all of them.)
  for (const k of keys) { const of = k.includes('|') ? all.filter(m => k in m) : all; mean[k] = Math.round(of.reduce((a, m) => a + (m[k] ?? 0), 0) / of.length * 10) / 10 }
  mean.plans = all.length
  if (held.size > 0) mean.held = held.size
  return mean
}

if (process.argv[1] === fileURLToPath(import.meta.url)) void (async () => {
  const root = process.env.TREE ?? join(dirname(fileURLToPath(import.meta.url)), '../..')
  const [part, parts] = (process.env.PART ?? '0/1').split('/').map(Number)
  const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null
  const t = await treeAt(root), out: Record<string, Measure | null> = {}
  PEOPLE.forEach((p, i) => { if (i % parts === part && (!only || only.has(p.id))) out[p.id] = measurePerson(t, p.id, p.profile, process.env.SEEDS ? process.env.SEEDS.split(',') : undefined) })
  writeFileSync(process.env.OUT!, JSON.stringify(out))
})()
