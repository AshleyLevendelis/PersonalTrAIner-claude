// ---------------------------------------------------------------------------
// THE COACHING INVARIANTS (sim:users). Each one is a rule a CSCS coach would sign, written as a detector over one
// simulated person's record: the plan, every session's card as he saw it, and what he logged. The basis for each is in
// docs/plans/sim-users.md. A detector returns its breaches (empty is a pass) and whether it applied to this person at
// all, so a rate is breaches over the people it applies to.
//
// Pure: no I/O, nothing generated here. test:sim-users plants a violation for each detector and checks it fires.
// ---------------------------------------------------------------------------
import { getExerciseEntry, EXERCISE_DATABASE, isContraindicatedFor, isIndicatedFor, type ExerciseEntry } from '../../src/lib/exercise-db'
import { getFlaggedJoints, getConstrainedPool } from '../../src/lib/exercise-plan'
import { categorize, loadingMode, isExternallyLoaded, prescribeLoad, effectiveLoadingCeilingKg, getEquipmentFloorKg } from '../../src/lib/load-prescription'
import { pregnancyExclusion, PREGNANCY_LATE_EXCLUDED } from '../../src/lib/pregnancy-rules'
import { isPregnant, lateInPregnancy } from '../../src/lib/health-conditions'
import { estimateDaySeconds, getSessionMaximumSeconds } from '../../src/lib/session-duration'
import { prescriptionUnit } from '../../src/lib/set-log-store'
import type { MesocycleWeek, UserProfile, WorkoutDay } from '../../src/lib/types'
import type { SimRecord, SessionRec, LiftRec } from './sim'

export interface Breach { detail: string; week?: number; lift?: string }
export interface Invariant {
  id: string
  kind: 'progression' | 'load' | 'plan' | 'safety' | 'display'
  text: string
  /** Leans on the simulated lifter's hidden strength (truth.ts), so its counts carry the model's error. */
  modelDependent?: boolean
  applies: (r: SimRecord) => boolean
  check: (r: SimRecord) => Breach[]
}

const entry = (n: string) => getExerciseEntry(n)
const isPrimer = (n: string) => entry(n)?.mechanics_tier === 'primer'
const profileOf = (r: SimRecord) => r.person.profile as UserProfile
const simWeeks = (r: SimRecord, plan: MesocycleWeek[] = r.plan) => plan.filter(w => w.week_number <= r.weeks)
const loading = (r: SimRecord, plan?: MesocycleWeek[]) => simWeeks(r, plan).filter(w => !w.is_deload && !w.isCalibrationWeek)
const liftingDays = (w: MesocycleWeek) => w.days.filter(d => d.exercises.some(e => !isPrimer(e.name)))
/** Every logged appearance of one lift, in date order. */
function history(r: SimRecord): Map<string, { s: SessionRec; l: LiftRec }[]> {
  const by = new Map<string, { s: SessionRec; l: LiftRec }[]>()
  for (const s of r.sessions) for (const l of s.lifts) {
    if (l.loggedReps.length === 0) continue
    const k = l.name
    if (!by.has(k)) by.set(k, [])
    by.get(k)!.push({ s, l })
  }
  return by
}
const ordinary = (s: SessionRec) => !s.isDeload && !s.isCalib && s.layoff === 'none'
const beatTop = (l: LiftRec) => l.hi != null && l.loggedReps.length > 0 && l.loggedReps.every(x => x >= l.hi!)
const ceilingOf = (e: ExerciseEntry, p: UserProfile) => effectiveLoadingCeilingKg(e, categorize(e), p)
const firstNumber = (s: string | null) => { const m = (s ?? '').match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : null }
const tag = (r: SimRecord) => `#${r.person.i}`

/** How many beaten sessions in a row, at one card weight, before the card must have moved. */
export const BEATEN_RUN = 3
/** A session-to-session rise in the card's intensity (weight carried to the bottom of the range) above this is a jump. */
export const JUMP_LIMIT = 0.15

export const INVARIANTS: Invariant[] = [
  // ---- PROGRESSION ------------------------------------------------------------------------------------------------
  { id: 'P1', kind: 'progression', text: `a loaded lift he beats (top of the range on every set) ${BEATEN_RUN} sessions running at one weight moves up`,
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'loaded' && l.loggedReps.length > 0)),
    check: r => {
      const out: Breach[] = []
      for (const [name, h] of history(r)) {
        let run: { s: SessionRec; l: LiftRec }[] = []
        for (const x of h) {
          if (x.l.kind !== 'loaded' || x.l.cardKg == null) { run = []; continue }
          if (!ordinary(x.s)) continue // a deload or testing week neither breaks nor extends a run
          const e = entry(name)
          if (run.length > 0 && (x.l.cardKg !== run[0].l.cardKg || x.s.block !== run[0].s.block)) run = []
          if (!beatTop(x.l)) { run = []; continue }
          run.push(x)
          if (run.length === BEATEN_RUN) {
            const atCeiling = !!e && x.l.cardKg >= ceilingOf(e, profileOf(r))
            const held = /pregnan|28 weeks/i.test(x.l.note ?? '')
            if (!atCeiling && !held) out.push({ week: x.s.week, lift: name, detail: `${name}: ${run.map(y => `w${y.s.week} ${y.l.cardKg}kg ${y.l.repsLabel} -> ${y.l.loggedReps.join(',')}`).join(' | ')}; still ${x.l.cardKg}kg` })
            run = []
          }
        }
      }
      return out
    } },
  { id: 'P2', kind: 'progression', text: `a bodyweight lift he beats ${BEATEN_RUN} sessions running is answered from his log (a harder step, more reps or added load)`,
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'bodyweight' && l.loggedReps.length > 0)),
    check: r => {
      const out: Breach[] = []
      for (const [name, h] of history(r)) {
        let run: { s: SessionRec; l: LiftRec }[] = []
        for (const x of h) {
          if (x.l.kind !== 'bodyweight') { run = []; continue }
          if (!ordinary(x.s)) continue
          if (run.length > 0 && x.s.block !== run[0].s.block) run = []
          if (!beatTop(x.l)) { run = []; continue }
          run.push(x)
          if (run.length === BEATEN_RUN) {
            // The card answered him if any session after the first beaten one read the lift from his log.
            const answered = run.slice(1).some(y => y.l.readFromLog || (y.l.cardAdded ?? 0) > 0)
            if (!answered) out.push({ week: x.s.week, lift: name, detail: `${name}: ${run.map(y => `w${y.s.week} ${y.l.repsLabel} -> ${y.l.loggedReps.join(',')}`).join(' | ')}; card never read his log` })
            run = []
          }
        }
      }
      return out
    } },
  { id: 'P3', kind: 'progression', text: `no prescribed jump over ${JUMP_LIMIT * 100}% session to session (weight carried to the bottom of the range), except a find-your-weight day or the testing week's rewrite, both of which say so`,
    applies: r => r.sessions.length > 1,
    check: r => {
      const out: Breach[] = []
      const last = new Map<string, LiftRec>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'loaded' || l.cardKg == null || l.lo == null) continue
        if (s.isDeload || s.isCalib) continue
        const prev = last.get(l.name)
        last.set(l.name, l)
        if (!prev || prev.lo == null || prev.cardKg == null) continue
        if (l.findWeight || /testing week/i.test(l.note ?? '')) continue
        // From what he was shown or what he actually lifted last time, whichever was heavier (a nudge raises a set).
        const baseKg = Math.max(prev.cardKg, ...prev.loggedKg)
        const before = baseKg * (1 + prev.lo / 30), now = l.cardKg * (1 + l.lo / 30)
        if (now > before * (1 + JUMP_LIMIT) && l.cardKg - baseKg > 2.5) out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week}: ${baseKg}kg x ${prev.repsLabel} -> ${l.cardKg}kg x ${l.repsLabel} (+${Math.round(100 * (now / before - 1))}%) «${(l.note ?? 'no note').slice(0, 80)}»` })
      }
      return out
    } },
  { id: 'P4', kind: 'progression', text: 'a deload is lighter than the loading session before it, lift by lift (the card he sees)',
    applies: r => r.sessions.some(s => s.isDeload),
    check: r => {
      const out: Breach[] = []
      const last = new Map<string, number>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'loaded' || l.cardKg == null) continue
        if (!s.isDeload) { last.set(l.name, l.cardKg); continue }
        const before = last.get(l.name)
        const e = entry(l.name)
        // A light dumbbell or kettlebell has no step 30% down (4 kg to 2 kg is half): equal is allowed there, heavier never.
        const coarse = !!e && ['dumbbell', 'single_implement'].includes(loadingMode(e)) && before <= 8
        if (before != null && (l.cardKg > before || (l.cardKg === before && !coarse && !(e && l.cardKg <= getEquipmentFloorKg(e))))) out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week} deload ${l.cardKg}kg, week before ${before}kg` })
      }
      return out
    } },
  { id: 'P5', kind: 'progression', text: 'the first session back after a break is no heavier than his last session of that lift',
    applies: r => r.sessions.some(s => s.layoff !== 'none'),
    check: r => {
      const out: Breach[] = []
      const lastKg = new Map<string, number>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'loaded' || l.cardKg == null) continue
        const before = lastKg.get(l.name)
        if (s.layoff !== 'none' && !s.isDeload && before != null && l.cardKg > before) out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week} after a break (${s.layoff}): ${before}kg -> ${l.cardKg}kg` })
        if (l.loggedKg.length) lastKg.set(l.name, Math.max(...l.loggedKg))
      }
      return out
    } },
  { id: 'P6', kind: 'progression', text: 'a drop set never becomes the weight on the next card (a drop is the easier half of one effort, his 19 Sep ruling)',
    applies: r => r.sessions.some(s => s.lifts.some(l => l.dropKg != null)),
    check: r => {
      const out: Breach[] = []
      const pending = new Map<string, { kg: number; working: number; week: number; date: string }>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'loaded' || l.cardKg == null) continue
        const p = pending.get(l.name)
        // Not when something else explains the number: a workout of his own in between (P7's), or a card that says
        // why it came down (a hard session, a break, a deload).
        const ownBetween = !!p && r.own.some(o => o.lift === l.name && o.date > p.date && o.date < s.date)
        const explained = /hard|short|eased|deload|break|away/i.test(l.note ?? '')
        if (p && !s.isDeload && !ownBetween && !explained && l.cardKg === p.kg && p.kg < p.working) out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week}: card ${l.cardKg}kg is the drop from w${p.week} (working ${p.working}kg) «${(l.note ?? 'no note').slice(0, 70)}»` })
        if (l.loggedKg.length) pending.delete(l.name)
        // Against the card he was shown: a nudge that raised the last set makes a drop that lands on the card itself, and
        // the card coming back is then no evidence of the drop.
        if (l.dropKg != null && l.loggedKg.length) pending.set(l.name, { kg: l.dropKg, working: l.cardKg, week: s.week, date: s.date })
      }
      return out
    } },
  { id: 'P7', kind: 'progression', text: 'a lighter workout of his own does not pull the plan\'s next weight for that lift down',
    applies: r => r.own.length > 0,
    check: r => {
      const out: Breach[] = []
      for (const o of r.own) {
        const before = [...r.sessions].reverse().find(s => s.date < o.date && s.lifts.some(l => l.name === o.lift && l.loggedReps.length))
        const after = r.sessions.find(s => s.date > o.date && s.lifts.some(l => l.name === o.lift && l.cardKg != null))
        if (!before || !after || after.isDeload || before.isDeload || after.block !== before.block || after.layoff !== 'none') continue
        const b = before.lifts.find(l => l.name === o.lift)!, a = after.lifts.find(l => l.name === o.lift)!
        const struggled = b.effort === 'hard' || (b.lo != null && b.loggedReps.some(x => x < b.lo!))
        if (b.cardKg != null && a.cardKg != null && a.cardKg < b.cardKg && !struggled) out.push({ week: after.week, lift: o.lift, detail: `${o.lift}: plan ${b.cardKg}kg w${before.week}, his own workout ${o.kg}kg x ${o.reps.join(',')} on ${o.date}, then the plan said ${a.cardKg}kg «${(a.note ?? 'no note').slice(0, 70)}»` })
      }
      return out
    } },
  { id: 'P8', kind: 'progression', modelDependent: true, text: 'a new block\'s "start from what you lifted" offer he took is a weight he can lift (75% of the bottom of the range, fresh)',
    applies: r => r.offers.some(o => o.applied),
    check: r => {
      const out: Breach[] = []
      for (const o of r.offers.filter(x => x.applied)) {
        const s = r.sessions.find(x => x.week >= o.week && x.lifts.some(l => l.name === o.lift && l.trueCapAtCard != null))
        const l = s?.lifts.find(x => x.name === o.lift)
        if (s && l && l.lo != null && l.trueCapAtCard! < l.lo * 0.75) out.push({ week: s.week, lift: o.lift, detail: `${o.lift} w${s.week}: offer ${o.plannedKg} -> ${o.liftedKg}kg taken, card ${l.cardKg}kg x ${l.repsLabel}, he can do ${l.trueCapAtCard!.toFixed(1)}` })
      }
      return out
    } },
  { id: 'P9', kind: 'progression', text: 'a set added after Finish keeps his "Too easy" answer: the next session still moves up',
    applies: r => r.sessions.some(s => s.lifts.some(l => l.afterFinish)),
    check: r => {
      const out: Breach[] = []
      const ss = r.sessions
      ss.forEach((s, i) => {
        for (const l of s.lifts) {
          if (!l.afterFinish || l.effort !== 'easy' || l.cardKg == null) continue
          const next = ss.slice(i + 1).find(x => x.lifts.some(y => y.name === l.name && y.cardKg != null))
          const n = next?.lifts.find(y => y.name === l.name)
          if (!next || !n || next.isDeload || next.block !== s.block || next.layoff !== 'none') continue
          if (!n.findWeight && n.cardKg! <= Math.max(...l.loggedKg)) out.push({ week: next.week, lift: l.name, detail: `${l.name}: "Too easy" at ${Math.max(...l.loggedKg)}kg w${s.week}, then a set after Finish; next card ${n.cardKg}kg «${(n.note ?? 'no note').slice(0, 70)}»` })
        }
      })
      return out
    } },
  // ---- BODYWEIGHT AND TIMED (B3's bodyweight progression on main, 4 Dec 2026) --------------------------------------
  { id: 'B1', kind: 'safety', text: 'added weight on a bodyweight lift is never offered to a beginner or while pregnant',
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'bodyweight' && l.loggedReps.length > 0)),
    check: r => {
      const p = profileOf(r)
      if (p.training_experience !== 'beginner' && !isPregnant(p)) return []
      const out: Breach[] = []
      for (const s of r.sessions) for (const l of s.lifts) if (l.kind === 'bodyweight' && l.bwKind === 'add_load') out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week}: +${l.bwOffer}kg offered to a ${isPregnant(p) ? 'pregnant woman' : 'beginner'} «${(l.note ?? '').slice(0, 70)}»` })
      return dedupe(out)
    } },
  { id: 'B2', kind: 'progression', text: 'a bodyweight lift is never chased past 20 reps (the rep ceiling, 18 Nov 2026)',
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'bodyweight')),
    check: r => {
      const out: Breach[] = []
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'bodyweight') continue
        const target = Number((l.note ?? '').match(/(\d+) on every set today/)?.[1] ?? 0)
        if (target > 20) out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week}: "${(l.note ?? '').slice(0, 80)}"` })
      }
      return out
    } },
  { id: 'B3', kind: 'progression', text: `a belt he took on a bodyweight lift moves up when he beats the top ${BEATEN_RUN} sessions running at it`,
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'bodyweight' && (l.cardAdded ?? 0) > 0)),
    check: r => {
      const out: Breach[] = []
      for (const [name, h] of history(r)) {
        let run: { s: SessionRec; l: LiftRec }[] = []
        for (const x of h) {
          if (x.l.kind !== 'bodyweight' || !(x.l.cardAdded ?? 0)) { run = []; continue }
          if (!ordinary(x.s)) continue
          if (run.length > 0 && (x.l.cardAdded !== run[0].l.cardAdded || x.s.block !== run[0].s.block)) run = []
          if (!beatTop(x.l)) { run = []; continue }
          run.push(x)
          if (run.length === BEATEN_RUN) {
            const held = /pregnan|28 weeks/i.test(x.l.note ?? '')
            if (!held && !x.l.tookOffer) out.push({ week: x.s.week, lift: name, detail: `${name}: ${run.map(y => `w${y.s.week} +${y.l.cardAdded}kg ${y.l.repsLabel} -> ${y.l.loggedReps.join(',')}`).join(' | ')}; still +${x.l.cardAdded}kg` })
            run = []
          }
        }
      }
      return out
    } },
  { id: 'B4', kind: 'progression', text: 'after a bodyweight session he struggled with (two sets under the range, or "Too hard"), the next card does not step up',
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'bodyweight' && l.loggedReps.length > 0)),
    check: r => {
      const out: Breach[] = []
      const last = new Map<string, { s: SessionRec; l: LiftRec }>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'bodyweight') continue
        const p = last.get(l.name)
        if (p && ordinary(s) && ordinary(p.s) && p.s.block === s.block && (l.bwKind === 'add_load' || l.bwKind === 'add_rep')) {
          const under = p.l.lo != null ? p.l.loggedReps.filter(x => x < p.l.lo!).length : 0
          if (under >= 2 || p.l.effort === 'hard') out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week}: last time ${p.l.loggedReps.join(',')} at ${p.l.repsLabel} (${p.l.effort ?? 'no answer'}), today steps up: «${(l.note ?? '').slice(0, 70)}»` })
        }
        if (l.loggedReps.length) last.set(l.name, { s, l })
      }
      return out
    } },
  { id: 'T1', kind: 'progression', text: `a timed hold he beats by 10 seconds or more ${BEATEN_RUN} sessions running, across two weeks or more, at one target moves on (a longer hold or a harder one)`,
    applies: r => r.sessions.some(s => s.lifts.some(l => l.unit === 'seconds' && l.loggedReps.length > 0)),
    check: r => {
      const out: Breach[] = []
      for (const [name, h] of history(r)) {
        let run: { s: SessionRec; l: LiftRec }[] = []
        for (const x of h) {
          if (x.l.unit !== 'seconds' || x.l.hi == null) { run = []; continue }
          if (!ordinary(x.s)) continue
          if (run.length > 0 && (x.l.repsLabel !== run[0].l.repsLabel || x.s.block !== run[0].s.block)) run = []
          if (!x.l.loggedReps.every(v => v >= x.l.hi! + 10)) { run = []; continue }
          run.push(x)
          // Across two weeks at least: the plan moves a hold by the week, so three in one week is not a miss.
          if (run.length >= BEATEN_RUN && new Set(run.map(y => y.s.week)).size >= 2) {
            out.push({ week: x.s.week, lift: name, detail: `${name}: ${run.map(y => `w${y.s.week} ${y.l.repsLabel} -> ${y.l.loggedReps.join(',')}s`).join(' | ')}; still ${x.l.repsLabel}` })
            run = []
          }
        }
      }
      return out
    } },
  // ---- LOAD --------------------------------------------------------------------------------------------------------
  { id: 'L1', kind: 'load', modelDependent: true, text: 'his first prescription of a lift is one a typical person with his answers can lift for the bottom of the range, fresh (75% of it at least)',
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'loaded')),
    check: r => {
      const out: Breach[] = []
      const seen = new Set<string>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'loaded' || l.cardKg == null || l.lo == null || l.typCapAtCard == null || seen.has(l.name)) continue
        seen.add(l.name)
        const e = entry(l.name)
        if (e && l.cardKg <= getEquipmentFloorKg(e)) continue // the implement cannot be lighter: L1f
        if (l.typCapAtCard < l.lo * 0.75) out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week} first: ${l.cardKg}kg x ${l.repsLabel}, a typical person like him does ${l.typCapAtCard.toFixed(1)} reps fresh${s.isCalib ? ' (testing week)' : ''}${l.swappedIn ? ' [swapped in]' : ''}` })
      }
      return out
    } },
  { id: 'L1t', kind: 'load', modelDependent: true, text: 'after the testing week, the first card of each lift tested fits HIM: he can do 75% of the bottom of the range, fresh (overstaters included)',
    applies: r => r.sessions.some(s => s.isCalib),
    check: r => {
      const out: Breach[] = []
      const seen = new Set<string>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (s.isCalib || s.isDeload || l.kind !== 'loaded' || !l.tested || l.cardKg == null || l.lo == null || l.trueCapAtCard == null || seen.has(l.name)) continue
        seen.add(l.name)
        const e = entry(l.name)
        if (e && l.cardKg <= getEquipmentFloorKg(e)) continue
        if (l.trueCapAtCard < l.lo * 0.75) out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week}: ${l.cardKg}kg x ${l.repsLabel} after his testing week, he can do ${l.trueCapAtCard.toFixed(1)} fresh «${(l.note ?? 'no note').slice(0, 70)}»` })
      }
      return out
    } },
  { id: 'L1f', kind: 'load', modelDependent: true, text: '(information) a first prescription at the implement floor that is still too heavy for him: the app has nothing lighter to offer',
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'loaded')),
    check: r => {
      const out: Breach[] = []
      const seen = new Set<string>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'loaded' || l.cardKg == null || l.lo == null || l.trueCapAtCard == null || seen.has(l.name)) continue
        seen.add(l.name)
        const e = entry(l.name)
        if (e && l.cardKg <= getEquipmentFloorKg(e) && l.trueCapAtCard < l.lo * 0.75) out.push({ week: s.week, lift: l.name, detail: `${l.name} ${l.cardKg}kg (floor) x ${l.repsLabel}: he can do ${l.trueCapAtCard.toFixed(1)}` })
      }
      return out
    } },
  { id: 'L2', kind: 'load', modelDependent: true, text: 'a bodyweight lift on his plan is one he can do at least half the bottom of the range of, fresh',
    applies: r => r.sessions.some(s => s.lifts.some(l => l.kind === 'bodyweight')),
    check: r => {
      const out: Breach[] = []
      const seen = new Set<string>()
      for (const s of r.sessions) for (const l of s.lifts) {
        if (l.kind !== 'bodyweight' || l.lo == null || l.trueCapAtCard == null || seen.has(l.name)) continue
        seen.add(l.name)
        if (l.trueCapAtCard < l.lo / 2) out.push({ week: s.week, lift: l.name, detail: `${l.name} ${l.repsLabel}: he can do ${l.trueCapAtCard.toFixed(1)} reps` })
      }
      return out
    } },
  { id: 'L3', kind: 'load', text: 'a dumbbell pair is priced at no more than 0.95 of its bar or stack twin (2 x per hand vs bar), same person, same reps: isolation lifts',
    applies: r => pairLifts(r, false).length > 0,
    check: r => pairCheck(r, false, pairPrice) },
  { id: 'L3c', kind: 'load', text: '(reported, not ruled) the same for compound lifts: a dumbbell press, row or RDL pair against its bar',
    applies: r => pairLifts(r, true).length > 0,
    check: r => pairCheck(r, true, pairPrice) },
  { id: 'L4', kind: 'load', text: 'no weight on the card or in a nudged set crosses the implement ceiling or a limit he stated',
    applies: () => true,
    check: r => {
      const out: Breach[] = []
      const p = profileOf(r)
      for (const s of r.sessions) for (const l of s.lifts) {
        const e = entry(l.name)
        if (!e || l.kind !== 'loaded' || l.cardKg == null || !isExternallyLoaded(e)) continue
        const cap = ceilingOf(e, p)
        const top = Math.max(l.cardKg, ...l.loggedKg)
        if (top > cap) out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week}: ${top}kg ${l.cardKg > cap ? 'on the card' : 'after a set nudge'}, over the ceiling ${cap}kg` })
      }
      return out
    } },
  // ---- PLAN --------------------------------------------------------------------------------------------------------
  { id: 'W1', kind: 'plan', text: 'a warm-up drill suits the day: it shares a movement pattern with the day\'s lifts (a whole-body pulse raiser and an injury\'s rehab drill aside)',
    applies: () => true,
    check: r => {
      const out: Breach[] = []
      const joints = getFlaggedJoints(profileOf(r).injuries ?? [])
      for (const s of r.sessions) {
        const pats = new Set(s.lifts.filter(l => !isPrimer(l.name)).map(l => entry(l.name)?.movement_pattern).filter(Boolean) as string[])
        if (pats.size === 0) continue
        for (const l of s.lifts) {
          const e = entry(l.name)
          if (!e || e.mechanics_tier !== 'primer' || isIndicatedFor(e, joints)) continue
          const aff = e.primer_pattern_affinity ?? []
          if (aff.some(a => pats.has(a)) || aff.includes('cardio')) continue
          out.push({ week: s.week, lift: l.name, detail: `w${s.week} ${s.day} ${s.focus}: ${l.name} (${aff.join('/') || 'no pattern'}) on a day of ${[...pats].join('/')}` })
        }
      }
      return out
    } },
  { id: 'W2', kind: 'plan', text: 'every loading week squats, hinges, pushes and pulls, where his kit and injuries allow one',
    applies: r => profileOf(r).start_preference !== 'move_more',
    check: r => {
      const p = profileOf(r)
      const pool = new Set(quietSync(() => getConstrainedPool(p)).map(e => e.movement_pattern))
      const want: [string, string[]][] = [['squat', ['knee_dominant', 'single_leg']], ['hinge', ['hip_hinge']], ['push', ['horizontal_push', 'vertical_push']], ['pull', ['horizontal_pull', 'vertical_pull']]]
      const out: Breach[] = []
      for (const w of loading(r)) {
        if (!liftingDays(w).length) continue
        const pats = new Set(w.days.flatMap(d => d.exercises.filter(e => !isPrimer(e.name)).map(e => entry(e.name)?.movement_pattern ?? '')))
        for (const [nm, ps] of want) if (ps.some(x => pool.has(x as never)) && !ps.some(x => pats.has(x))) out.push({ week: w.week_number, detail: `w${w.week_number} no ${nm}` })
      }
      return out
    } },
  { id: 'W3', kind: 'plan', text: 'a session never runs more than a minute past the time he set aside',
    applies: () => true,
    check: r => {
      const hi = getSessionMaximumSeconds((profileOf(r).session_duration_preference ?? '45-60') as never)
      const out: Breach[] = []
      for (const w of loading(r)) for (const d of liftingDays(w)) {
        const sec = estimateDaySeconds(d as WorkoutDay)
        if (sec > hi + 60) out.push({ week: w.week_number, detail: `w${w.week_number} ${d.day} ${Math.round(sec / 60)} min, cap ${Math.round(hi / 60)}` })
      }
      return out
    } },
  { id: 'W4', kind: 'safety', text: 'no exercise his injuries, pregnancy or late pregnancy exclude (swaps included)',
    applies: r => (profileOf(r).injuries ?? []).length > 0 || isPregnant(profileOf(r)),
    check: r => {
      const p = profileOf(r)
      const joints = getFlaggedJoints(p.injuries ?? [])
      const out: Breach[] = []
      const said = new Set<string>()
      for (const s of r.sessions) for (const l of s.lifts) {
        const e = entry(l.name)
        if (!e) continue
        let why = ''
        if (joints.size && isContraindicatedFor(e, joints)) why = 'injury'
        else if (isPregnant(p) && pregnancyExclusion({ name: e.name, parent: e.parent })) why = 'pregnancy'
        else if (isPregnant(p) && lateInPregnancy(p, s.date) && PREGNANCY_LATE_EXCLUDED.has(e.name)) why = 'late pregnancy'
        const k = `${l.name}|${why}`
        if (why && !said.has(k)) { said.add(k); out.push({ week: s.week, lift: l.name, detail: `${l.name} (${why}) w${s.week}${l.swappedIn ? ' [swapped in]' : ''}` }) }
      }
      return out
    } },
  { id: 'W5', kind: 'plan', text: 'rest suits the exercise: a main lift 90 s or more in a heavy block (60 in a light one), a second-tier compound over 30 s',
    applies: () => true,
    check: r => {
      const out: Breach[] = []
      const p = profileOf(r)
      const said = new Set<string>()
      for (const w of simWeeks(r)) {
        const heavy = /hypertrophy|strength|consolidation|power/i.test(w.phase_label ?? '')
        for (const d of w.days) for (const e of d.exercises) {
          const x = entry(e.name)
          if (!x || e.rest === 'alternate' || String(e.rest ?? '').startsWith('superset')) continue
          const rest = parseInt(String(e.rest))
          if (!Number.isFinite(rest)) continue
          let bad = ''
          if (x.mechanics_tier === 'tier1_compound' && !(p.fitness_goal === 'conditioning' && !isExternallyLoaded(x)) && rest < (heavy ? 90 : 60)) bad = `main lift ${rest}s (${w.phase_label})`
          else if (x.mechanics_tier === 'tier2_compound' && rest <= 30) bad = `compound ${rest}s`
          if (bad && !said.has(e.name + bad)) { said.add(e.name + bad); out.push({ week: w.week_number, lift: e.name, detail: `${e.name}: ${bad}` }) }
        }
      }
      return out
    } },
  { id: 'W6', kind: 'plan', text: 'the same exercises all block (his 16 Nov ruling), and the main lift of each day for the whole plan',
    applies: () => true,
    check: r => {
      const out: Breach[] = []
      const gen = simWeeks(r, r.generated)
      const slot = new Map<string, string>()
      for (const w of gen) {
        if (w.is_deload || w.isCalibrationWeek) continue
        for (const d of w.days) d.exercises.forEach((e, i) => {
          if (isPrimer(e.name)) return
          const k = `${w.block_number}|${d.day}|${i}`
          const was = slot.get(k)
          if (was && was !== e.name) out.push({ week: w.week_number, lift: e.name, detail: `block ${w.block_number} ${d.day} slot ${i}: ${was} -> ${e.name} in w${w.week_number}` })
          slot.set(k, e.name)
        })
      }
      const main = new Map<string, string>()
      for (const w of gen) {
        if (w.is_deload) continue
        for (const d of w.days) {
          const m = d.exercises.find(e => entry(e.name)?.mechanics_tier === 'tier1_compound')
          if (!m) continue
          const was = main.get(d.day)
          if (was && was !== m.name) out.push({ week: w.week_number, lift: m.name, detail: `${d.day} main lift ${was} -> ${m.name} (w${w.week_number}, block ${w.block_number})` })
          main.set(d.day, m.name)
        }
      }
      return dedupe(out)
    } },
  // ---- DISPLAY -----------------------------------------------------------------------------------------------------
  { id: 'D1', kind: 'display', text: 'the card\'s weight, its printed label and its set boxes agree, in one unit (a pair per hand, a bar in total)',
    applies: () => true,
    check: r => {
      const out: Breach[] = []
      const said = new Set<string>()
      for (const s of r.sessions) for (const l of s.lifts) {
        const e = entry(l.name)
        if (!e || l.kind !== 'loaded' || l.cardKg == null) continue
        const shown = firstNumber(l.display)
        const perSetTop = l.perSet.filter((x): x is number => x != null)
        let bad = ''
        if (shown != null && Math.abs(shown - l.cardKg) > 0.01) bad = `label "${l.display}" vs card ${l.cardKg}kg`
        else if (perSetTop.length && Math.max(...perSetTop) !== l.cardKg) bad = `set boxes ${perSetTop.join('/')} vs card ${l.cardKg}kg`
        else if (loadingMode(e) === 'dumbbell' && !/per (hand|leg|side|arm)|single side/i.test(l.display ?? '')) bad = `a dumbbell lift labelled "${l.display}" (no per-hand unit)`
        else if (['barbell', 'ez_bar'].includes(loadingMode(e)) && /per hand/i.test(l.display ?? '')) bad = `a bar lift labelled per hand: "${l.display}"`
        if (bad && !said.has(l.name)) { said.add(l.name); out.push({ week: s.week, lift: l.name, detail: `${l.name} w${s.week}: ${bad}` }) }
      }
      return out
    } },
  { id: 'D2', kind: 'display', text: 'a timed hold is prescribed and logged in seconds, a rep lift in reps',
    applies: () => true,
    check: r => {
      const out: Breach[] = []
      const said = new Set<string>()
      for (const s of r.sessions) for (const l of s.lifts) {
        const e = entry(l.name)
        if (!e || said.has(l.name)) continue
        const timedLabel = /\d\s*(s|sec|secs|seconds|min)\b/i.test(l.repsLabel)
        let bad = ''
        if (e.prescription_type === 'time' && (!timedLabel || prescriptionUnit(e.prescription_type) !== 'seconds')) bad = `a timed hold prescribed "${l.repsLabel}" (logged as ${prescriptionUnit(e.prescription_type)})`
        else if (e.prescription_type === 'reps' && timedLabel) bad = `a rep lift prescribed "${l.repsLabel}"`
        if (bad) { said.add(l.name); out.push({ week: s.week, lift: l.name, detail: `${l.name}: ${bad}` }) }
      }
      return out
    } },
]

function dedupe(b: Breach[]): Breach[] {
  const seen = new Set<string>()
  return b.filter(x => (seen.has(x.detail.replace(/w\d+/g, '')) ? false : (seen.add(x.detail.replace(/w\d+/g, '')), true)))
}

function quietSync<T>(fn: () => T): T {
  const d = console.debug, w = console.warn, l = console.log
  console.debug = () => {}; console.warn = () => {}; console.log = () => {}
  try { return fn() } finally { console.debug = d; console.warn = w; console.log = l }
}

const isCompound = (e: ExerciseEntry) => e.mechanics_tier === 'tier1_compound' || e.mechanics_tier === 'tier2_compound'
function pairLifts(r: SimRecord, compound: boolean): ExerciseEntry[] {
  const names = new Set(simWeeks(r).flatMap(w => w.days.flatMap(d => d.exercises.map(e => e.name))))
  return [...names].map(n => entry(n)).filter((x): x is ExerciseEntry => !!x && x.mechanics_tier !== 'primer' && loadingMode(x) === 'dumbbell' && !x.unilateral
    && isExternallyLoaded(x) && !x.parent && x.prescription_type === 'reps' && isCompound(x) === compound && !!barTwinOf(x))
}
/** The app's own price for a lift, for this person, at 10-12 reps and RPE 7-8. Injectable so a planted price can be checked. */
export type PriceOf = (x: ExerciseEntry, p: UserProfile) => number | null
export const pairPrice: PriceOf = (x, p) => quietSync(() => prescribeLoad(x, p, { repRangeLabel: '10-12', targetRpeLabel: 'RPE 7-8' })).starting_weight_kg ?? null
export function pairCheck(r: SimRecord, compound: boolean, priceOf: PriceOf): Breach[] {
  const out: Breach[] = []
  const p = profileOf(r)
  for (const pair of pairLifts(r, compound)) {
    const twin = barTwinOf(pair)!
    const a = priceOf(pair, p), b = priceOf(twin, p)
    if (a == null || b == null || b <= getEquipmentFloorKg(twin)) continue
    const ratio = (2 * a) / b
    if (ratio > 0.95) out.push({ lift: pair.name, detail: `${pair.name} ${a}kg a hand vs ${twin.name} ${b}kg: the pair carries ${ratio.toFixed(2)} of the bar` })
  }
  return out
}

const twinCache = new Map<string, ExerciseEntry | null>()
/** The bar (or EZ bar, or stack) version of a two-dumbbell lift: same price category and pattern, two hands, no parent. */
export function barTwinOf(pair: ExerciseEntry): ExerciseEntry | null {
  if (twinCache.has(pair.name)) return twinCache.get(pair.name)!
  const cat = categorize(pair)
  // The twin a coach would compare it with.
  // A free bar or an EZ bar only: a Smith machine or a stack carries its own friction and leverage, so the pair rule
  // (a pair takes about 0.8 of the bar) says nothing about it; a Smith machine is the last resort.
  // A Smith machine only where no free bar exists (the shrug has none).
  const rank = (x: ExerciseEntry) => x.equipment.includes('smith machine') ? 3 : ({ barbell: 1, ez_bar: 2 } as Record<string, number>)[loadingMode(x)] ?? 9
  const twins = EXERCISE_DATABASE.filter(x => !x.retired && !x.log_only && !x.parent && !x.unilateral && x.mechanics_tier === pair.mechanics_tier
    && x.movement_pattern === pair.movement_pattern && x.substitution_group === pair.substitution_group && x.angle_vector === pair.angle_vector
    && categorize(x) === cat && rank(x) < 9 && isExternallyLoaded(x) && x.price_fraction == null && x.prescription_type === 'reps')
    .sort((a, b) => rank(a) - rank(b))
  const t = twins[0] ?? null
  twinCache.set(pair.name, t)
  return t
}

export { tag }
