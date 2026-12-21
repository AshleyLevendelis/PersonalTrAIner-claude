// ---------------------------------------------------------------------------
// HEAVY ON CLASS DAYS, MEASURED (Builder S1, 20 Dec 2026; his ruling "Heavy on class days").
//
// The quality grid holds no other sport (every profile has concurrent_activities: []), so it cannot see this change at
// all. This sweeps a sample of the grid (every 97th combination: 97 shares no factor with the grid's dimensions) across
// eight shapes of a week with a sport in it, seven HARD (the plan's own activityCountsAsLoad) and one easy control, and
// reads each loading week through hard-days.ts, the reader the plan and the scorer use:
//   - hard days a week (hard sport days + heavy leg days + the app's hard sessions);
//   - back-to-back hard pairs (the week read round, Sunday to Monday);
//   - a heavy leg day the day before or the day after a hard class (never the same day);
//   - a heavy leg day ON a hard class day (what the ruling now wants).
// The easy control's plans are fingerprinted: the ruling is for hard classes only, so they must not move.
//
//   npx tsx scripts/measure-class-day-heavy.ts [--json out.json]
// ---------------------------------------------------------------------------
import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { generateMesocycle, setRandomSource, resetRandomSource } from '../src/lib/exercise-plan'
import { seededRngFromKey } from '../src/lib/seeded-random'
import { hardDaysOf, hardDayFaults, hardSportDays, isHeavyLegDay, dayIndex } from '../src/lib/hard-days'
import { buildProfile, comboKey, generateAllCombinations } from './quality-grid'
import type { ConcurrentActivity, UserProfile } from '../src/lib/types'

const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MT = (days: string[], intensity = 0.8): ConcurrentActivity => ({ name: 'Muay Thai', intensity, days, movement_demands: ['striking', 'knee_dominant', 'conditioning'], timeOfDay: 'evening' })
export const SHAPES: { key: string; lift: string[]; sport: ConcurrentActivity[]; hard: boolean }[] = [
  { key: 'A Mon Tue Thu Fri / MT Tue Thu', lift: ['Monday', 'Tuesday', 'Thursday', 'Friday'], sport: [MT(['Tuesday', 'Thursday'])], hard: true },
  { key: 'B Mon Wed Fri / MT Tue Thu', lift: ['Monday', 'Wednesday', 'Friday'], sport: [MT(['Tuesday', 'Thursday'])], hard: true },
  { key: 'C Mon-Fri / MT Tue Thu', lift: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'], sport: [MT(['Tuesday', 'Thursday'])], hard: true },
  { key: 'D Mon Tue Thu Sat / MT Tue Thu Sat', lift: ['Monday', 'Tuesday', 'Thursday', 'Saturday'], sport: [MT(['Tuesday', 'Thursday', 'Saturday'], 0.6)], hard: true },
  { key: 'E Mon Wed Fri Sat / football Sat', lift: ['Monday', 'Wednesday', 'Friday', 'Saturday'], sport: [{ name: 'Football', intensity: 0.8, days: ['Saturday'], movement_demands: ['running', 'knee_dominant', 'conditioning'] }], hard: true },
  { key: 'F Mon-Sat / BJJ Mon Wed', lift: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], sport: [{ name: 'Jiu Jitsu', intensity: 0.8, days: ['Monday', 'Wednesday'], movement_demands: ['grappling', 'conditioning'] }], hard: true },
  { key: 'G Tue Thu Sat / MT Tue Thu', lift: ['Tuesday', 'Thursday', 'Saturday'], sport: [MT(['Tuesday', 'Thursday'])], hard: true },
  { key: 'H Mon-Thu / easy yoga Tue Thu (control)', lift: ['Monday', 'Tuesday', 'Wednesday', 'Thursday'], sport: [{ name: 'Yoga', intensity: 0.3, days: ['Tuesday', 'Thursday'], movement_demands: [] }], hard: false },
]

export function profileFor(base: UserProfile, shape: typeof SHAPES[number]): UserProfile {
  return { ...base, training_days: WEEK.map(day => ({ day, available: shape.lift.includes(day) })), concurrent_activities: shape.sport }
}

const quiet = <T>(f: () => T): T => { const l = console.log, w = console.warn; console.log = () => {}; console.warn = () => {}; try { return f() } finally { console.log = l; console.warn = w } }

export interface WeekRead { hard: number; over: boolean; backToBack: number; legNextToClass: number; legOnClass: number }
export function readWeek(days: Parameters<typeof hardDaysOf>[0], sport: ConcurrentActivity[], isDeload: boolean): WeekRead {
  const hard = hardDaysOf(days, sport, isDeload)
  const f = hardDayFaults(hard)
  const cls = hardSportDays(sport)
  let next = 0, on = 0
  for (const d of days) {
    const i = dayIndex(d.day)
    if (i < 0 || !isHeavyLegDay(d, isDeload)) continue
    if (cls.has(i)) on++
    else if (cls.has((i + 1) % 7) || cls.has((i + 6) % 7)) next++
  }
  return { hard: hard.size, over: f.over, backToBack: f.backToBack.length, legNextToClass: next, legOnClass: on }
}

function main() {
  const jsonAt = process.argv.indexOf('--json')
  const combos = generateAllCombinations().filter((_, i) => i % 97 === 0)
  const out: Record<string, { plans: number; weeks: number; hard: number; over: number; b2b: number; b2bWeeks: number; legNext: number; legOn: number }> = {}
  const control = createHash('sha256')
  const t0 = Date.now()
  for (const shape of SHAPES) {
    const agg = { plans: 0, weeks: 0, hard: 0, over: 0, b2b: 0, b2bWeeks: 0, legNext: 0, legOn: 0 }
    for (const c of combos) {
      const p = profileFor(buildProfile(c), shape)
      const meso = quiet(() => { setRandomSource(seededRngFromKey(`classday|${shape.key}|${comboKey(c)}`)); try { return generateMesocycle(p) } finally { resetRandomSource() } })
      agg.plans++
      if (!shape.hard) control.update(JSON.stringify(meso.map(w => w.days.map(d => [d.day, d.focus, d.exercises.map(e => e.name)]))))
      for (const w of meso) {
        if (w.is_deload || !w.days.some(d => d.exercises.length > 0)) continue
        const r = readWeek(w.days, shape.sport, false)
        agg.weeks++; agg.hard += r.hard; agg.over += r.over ? 1 : 0; agg.b2b += r.backToBack; agg.b2bWeeks += r.backToBack > 0 ? 1 : 0
        agg.legNext += r.legNextToClass; agg.legOn += r.legOnClass
      }
    }
    out[shape.key] = agg
    const pc = (n: number) => `${(100 * n / Math.max(1, agg.weeks)).toFixed(1)}%`
    console.log(`${shape.key.padEnd(42)} plans ${agg.plans}  weeks ${agg.weeks}  hard/wk ${(agg.hard / agg.weeks).toFixed(2)}  >3 ${pc(agg.over)}  b2b pairs/wk ${(agg.b2b / agg.weeks).toFixed(2)} (weeks with one ${pc(agg.b2bWeeks)})  heavy legs next to a class ${agg.legNext} (${(agg.legNext / agg.weeks).toFixed(2)}/wk)  on a class day ${agg.legOn}`)
  }
  const fp = control.digest('hex').slice(0, 16)
  console.log(`easy-class control fingerprint ${fp}`)
  console.log(`${combos.length} grid combinations x ${SHAPES.length} shapes in ${Math.round((Date.now() - t0) / 1000)}s`)
  if (jsonAt > 0) writeFileSync(process.argv[jsonAt + 1], JSON.stringify({ out, control: fp }, null, 1))
}
if (process.argv[1]?.endsWith('measure-class-day-heavy.ts')) main()
