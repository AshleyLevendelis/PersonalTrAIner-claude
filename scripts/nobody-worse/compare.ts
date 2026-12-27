// WHAT COUNTS AS WORSE, for test:nobody-worse: one person's figures before the wave against theirs now.
import { LIFTS, type Measure } from './measure'
import { volumeBand } from '../../src/lib/weekly-volume'
import { effectiveRecoveryCapacity } from '../../src/lib/concurrent-activity'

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
export type Limits = { ceiling: number; keep: number; floor?: number; aim?: number; low?: boolean }
const hadTooMuch = (was: Measure, now: Measure, m: string, b: Limits) => (was[`h_${m}`] ?? 0) > b.ceiling && (now[`h_${m}`] ?? 0) >= b.keep
/**
 * ...NOR IS WORK MOVED TO A MUSCLE THAT HAD ALMOST NONE: a muscle that keeps its aim (six sets, ten for the muscle goal) gave a set
 * or an exercise to one that was under its floor and now reaches it. Nine sets of quads beside two of hamstrings is the worse week.
 */
const fedAnother = (was: Measure, now: Measure, m: string, b: Limits) => (now[`h_${m}`] ?? 0) >= (b.aim ?? Infinity)
  && BIG.some(o => o !== m && (was[`h_${o}`] ?? 0) < (b.floor ?? 0) && (now[`h_${o}`] ?? 0) >= (b.floor ?? 0))
/** How many falls each reading excused, printed by the gate on every run: a rule that starts excusing many more is seen. */
export const EXCUSED = { 'a muscle that was over its ceiling': 0, 'work moved to a muscle under its floor': 0, 'the sets that came off above a ceiling': 0,
  'arms, the big muscles kept': 0, 'a new lift at its own estimate': 0, 'a low-recovery week smaller, every big muscle fed': 0 }
/** The three readings of 26 Dec 2026 (the lead's, CSCS). THE ARMS are fed at half by every press and pull: a fall is no loss while nothing bigger fell and each arm muscle holds three. */
const ARMS = ['h_triceps', 'h_biceps'], ARMS_KEEP = 3
/** THE SAME LIFT printed lighter is a loss; a newly picked one opening at its own estimate is not. A heavy lift gone with nothing new in its place still is. */
const newLift = (f: Fault, was: Measure, now: Measure): boolean => {
  const m = /^(end|b2)_(.+)$/.exec(f.figure)
  if (!m) return false
  const at = `k${m[1] === 'end' ? 4 : 2}_${m[2]}|`, held = Object.keys(now).filter(k => k.startsWith(at))
  return held.some(k => !(k in was)) && held.every(k => !(k in was) || now[k] >= was[k] * 0.85)
}
/**
 * A LOW-RECOVERY WEEK is held under three quarters of the high-recovery one, so it may be smaller while no big muscle is both under
 * its floor and lower than it was; the set that came off a muscle is part of that same fall while the muscle still holds its aim.
 */
const fedAnyway = (was: Measure, now: Measure, b: Limits) => !!b.low && BIG.every(m => (now[`h_${m}`] ?? 0) >= Math.min(b.floor ?? 0, was[`h_${m}`] ?? 0) - 0.05)
const excused = (f: Fault, was: Measure, now: Measure, b: Limits): boolean => {
  if (newLift(f, was, now)) { EXCUSED['a new lift at its own estimate']++; return true }
  if (f.figure === 'sets' && fedAnyway(was, now, b)) { EXCUSED['a low-recovery week smaller, every big muscle fed']++; return true }
  // (Trunk work has the same ceiling and no floor, so what came off above it counts here too.)
  if (f.figure === 'sets') { const ok = f.was - f.now <= [...BIG, 'core'].filter(m => m === 'core' ? (was.h_core ?? 0) > b.ceiling : hadTooMuch(was, now, m, b)).reduce((n, m) => n + Math.max(0, (was[`h_${m}`] ?? 0) - (now[`h_${m}`] ?? 0)), 0) + 0.05; if (ok) EXCUSED['the sets that came off above a ceiling']++; return ok }
  const fed = FED_BY[f.figure] ?? []
  if (!/^loaded|overhead|hinge/.test(f.figure) && fed.length > 0 && f.now > 0 && fedAnyway(was, now, b) && fed.every(m => (now[`h_${m}`] ?? 0) >= (b.aim ?? Infinity))) { EXCUSED['a low-recovery week smaller, every big muscle fed']++; return true }
  if (fed.some(m => hadTooMuch(was, now, m, b))) { EXCUSED['a muscle that was over its ceiling']++; return true }
  if (!/^loaded|overhead/.test(f.figure) && f.now > 0 && fed.some(m => fedAnother(was, now, m, b))) { EXCUSED['work moved to a muscle under its floor']++; return true }
  return false
}

export function compare(was: Measure, now: Measure, limits: Limits = { ceiling: Infinity, keep: 8 }): Fault[] {
  const left = faults(was, now).filter(f => !excused(f, was, now, limits)), arms = left.filter(f => ARMS.includes(f.figure))
  if (arms.length === 0 || left.some(f => VOLUME.includes(f.figure) && !arms.includes(f)) || arms.some(f => f.now < ARMS_KEEP)) return left
  EXCUSED['arms, the big muscles kept'] += arms.length
  return left.filter(f => !arms.includes(f))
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
/** The ceiling this person is held to, and the sets a muscle cut from over it must still keep. */
export const limitsFor = (profile: any, now: Measure): Limits => { const b = volumeBand(profile, Math.round(now.days), new Set()); return { ceiling: b.ceiling, keep: b.keep, floor: b.keep === 10 ? 8 : 4, aim: b.aim, low: effectiveRecoveryCapacity(profile) === 'low' } }
