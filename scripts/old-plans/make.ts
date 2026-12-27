// FOUR LIGHT BEGINNERS' PLANS AS THE ENGINE BEFORE "PLANS TO NINE" MADE THEM (3b9f7d0a), for test:old-plan-rebuild. Run once, from
// that tree, and frozen: TREE=/path/to/that/checkout OUT=scripts/old-plans/plans.json npx tsx scripts/old-plans/make.ts
// Every row keeps what a rebuild reads of a saved plan (unpacked by the check). The people are invented (people.ts here).
import { writeFileSync } from 'node:fs'
import { buildPlan, treeAt } from '../nobody-worse/measure'
import { OLD_PEOPLE } from './people'
void (async () => {
  const t = await treeAt(process.env.TREE!), out: Record<string, unknown> = {}
  for (const p of OLD_PEOPLE) out[p.id] = buildPlan(t, p.profile, `old|${p.id}`).map((w: any) => ({ n: w.week_number, b: w.block_number, w: w.week_in_block, phase: w.phase_label, dl: w.is_deload, cal: w.isCalibrationWeek,
    days: w.days.map((d: any) => ({ day: d.day, focus: d.focus, x: d.exercises.map((e: any) => [e.name, e.sets, e.reps, e.rest, e.tier, e.movement_pattern, e.intensity, e.prescription_type, e.suggested_load_kg, e.superset_label ?? null]) })) }))
  writeFileSync(process.env.OUT!, JSON.stringify(out))
})()
