import { getExerciseEntry, type ExerciseEntry, type MuscleGroup, type VolumeRole } from './exercise-db'
import { isPerSideLoad } from './load-prescription'
import { dayAnchorExercise, warmupAsDrawn } from './session-derive'
import { estimateRequiredDaySeconds } from './session-duration'
import { BIG_MUSCLES, isLegWork, legSets, muscleShare, spareWorkFits, weekLedger, type BigMuscle, type Ledger, type VolumeBand } from './weekly-volume'
import { clearOrphanedSupersetLabels } from './superset-labels'
import type { Exercise, MesocycleWeek, WorkoutDay } from './types'

// ---------------------------------------------------------------------------
// THE OWNER OF EACH MUSCLE'S WEEK (wave 2, 26 Dec 2026; the lead's CSCS design, docs/plans/weekly-volume-owner.md 3.2 B).
//
// Every other pass decides sets by day, slot or movement pattern, and nothing added up a muscle's week: a third of people
// had a big muscle under four sets and a quarter one over twenty, sometimes both in one week. This runs once a block, last,
// on the block's loading weeks together, and a move is made only if it holds in all of them, so sets stay flat and week 3's
// longer reps are paid for. Work moves from the muscles over their band to the ones under it; nothing here touches a rest,
// a weight, a rep or a main lift.
// ---------------------------------------------------------------------------

/** What the generator knows and this file must not guess (passed in, so the two files do not import each other). */
export interface VolumeRules {
  band: VolumeBand
  /** The top of the session length he chose, in seconds, and the most working sets a session may hold. */
  maxSeconds: number
  setCap: number
  /** Low recovery only moves sets: its week never grows. */
  neverGrow: boolean
  /** ...and gives these up first: what work put in for a short muscle left it over the size its recovery allows. */
  takeOff?: number
  /** Past the shortest session: rows left at two come up to three where there is room. */
  threes?: boolean
  /** The bottom of the session length he chose: a day under it takes more sets, inside every limit, before it takes optional work. */
  minSeconds?: number
  /** From 28 weeks pregnant the work holds: sets may come down, never go up. */
  neverAdd: boolean
  /** Names a later trim may not take: required patterns, rehab, trunk twice a week. */
  required: ReadonlySet<string>
  /** Lifts he swapped away or chose the sets of: never topped up. */
  leaveAlone?: ReadonlySet<string>
  /** Days that are not this road's to change (trained, or a day he ordered). */
  mayWrite?: (week: MesocycleWeek, day: WorkoutDay) => boolean
  /** An edit road moves sets only: no exercise leaves. */
  setsOnly?: boolean
  /** Work his injuries put there (a sore back's bracing; a rehab drill is in `required`): never the one to go. */
  keeps?: (entry: ExerciseEntry) => boolean
  roleOf: (ex: Exercise, entry: ExerciseEntry) => VolumeRole
  roleFloor: (role: VolumeRole) => number
  roleCeiling: (role: VolumeRole) => number
  /** Where the day's own list puts this work, most important first; work it does not name goes before any it does. */
  namedAt?: (day: WorkoutDay, entry: ExerciseEntry) => number
  /** The most sets an exercise may hold on its day, where the day is not about it. */
  mostSets?: (day: WorkoutDay, ex: Exercise) => number
  workingSets: (day: WorkoutDay) => number
  /** True where the day would still be what its name says without this exercise. */
  dayKeepsItsWork: (day: WorkoutDay, without: Exercise) => boolean
}

interface Slot { day: string; name: string; entry: ExerciseEntry; role: VolumeRole; share: Partial<Record<MuscleGroup, number>>; rows: Exercise[]; ramp: boolean; paired: boolean }

const PUSH = ['horizontal_push', 'vertical_push'], PULL = ['horizontal_pull', 'vertical_pull']

export interface VolumeSettlement { changed: Set<string>; moves: string[]; short: BigMuscle[] }

/** Settles one block's weeks in place. `weeks` are the block's weeks in order; its lighter week follows the loading ones. */
export function settleBlockVolume(weeks: readonly MesocycleWeek[], rules: VolumeRules): VolumeSettlement {
  const loading = weeks.filter(w => !w.is_deload && w.days.some(d => d.exercises.length > 0))
  const out: VolumeSettlement = { changed: new Set(), moves: [], short: [] }
  if (loading.length === 0) return out
  const { band } = rules
  const writable = (w: MesocycleWeek, d: WorkoutDay) => !rules.mayWrite || rules.mayWrite(w, d)
  const dayIn = (w: MesocycleWeek, name: string) => w.days.find(d => d.day === name && d.exercises.length > 0)
  // A slot is an exercise on a day that every loading week holds. A jump block or a row in one week only is not one.
  let slots: Slot[] = []
  for (const d of loading[0].days) for (const ex of d.exercises) {
    const entry = getExerciseEntry(ex.name)
    if (!entry || ex.jump_block || ex.tier === 'tier_0_primer' || typeof ex.sets !== 'number') continue
    const share = muscleShare(entry)
    if (Object.keys(share).length === 0 || slots.some(s => s.day === d.day && s.name === ex.name)) continue
    const homes = loading.map(w => dayIn(w, d.day)), rows = homes.map(h => h?.exercises.find(e => e.name === ex.name))
    if (rows.some(r => !r) || homes.some((h, i) => !writable(loading[i], h!))) continue
    slots.push({ day: d.day, name: ex.name, entry, role: rules.roleOf(ex, entry), share, rows: rows as Exercise[], ramp: rows.some(r => !!r!.calibration_ramp), paired: rows.some(r => !!r!.superset_label) })
  }
  if (slots.length === 0) return out
  const days = (name: string) => loading.map(w => dayIn(w, name)!)
  const ledgers: Ledger[] = loading.map(w => weekLedger(w.days))
  const start = loading.map(w => w.days.reduce((n, d) => n + rules.workingSets(d), 0)), total = [...start]
  const patternSets = (w: MesocycleWeek) => { const t: Record<string, number> = {}
    for (const d of w.days) for (const e of d.exercises) { const x = getExerciseEntry(e.name); if (x && x.mechanics_tier !== 'primer' && e.tier !== 'tier_0_primer') t[x.movement_pattern] = (t[x.movement_pattern] ?? 0) + (e.sets ?? 0) }
    return t }
  const patterns = loading.map(patternSets)
  const sum = (t: Record<string, number>, ps: string[]) => ps.reduce((n, p) => n + (t[p] ?? 0), 0)
  /** How far each week is outside push:pull 1 to 1.5, how far one side of the thigh is past 2.5 times the other, and the back past one and a half times the chest. */
  const outOf = () => patterns.map((t, w) => {
    const a = sum(t, PUSH), b = sum(t, PULL), one = (t.single_leg ?? 0) / 2, q = sum(t, ['knee_dominant', 'isolation_quad']) + one, h = sum(t, ['hip_hinge', 'isolation_hamstring']) + one
    return [!a || !b ? 0 : a > b ? a - b : Math.max(0, b - a * 1.5), q + h < 8 ? 0 : Math.max(0, q - 2.5 * h, h - 2.5 * q), ledgers[w].chest > 0 ? Math.max(0, ledgers[w].back - 1.5 * ledgers[w].chest) : 0] })
  /** Days far under the week's biggest, or more than three sets over its middle one: the shape the passes before this made even. */
  const uneven = () => loading.reduce((n, w) => { const s = w.days.filter(d => d.exercises.length > 0 && d.focus !== 'Conditioning & Core').map(d => rules.workingSets(d)).sort((x, y) => x - y)
    if (s.length < 2) return n
    const top = s[s.length - 1], mid = s[Math.floor((s.length - 1) / 2)]
    return n + s.filter(x => x < top * 0.6).length + (s.length >= 3 ? s.filter(x => x > mid + 3).length : 0) }, 0)
  const put = (s: Slot, by: number) => {
    for (const r of s.rows) r.sets += by
    for (const l of ledgers) for (const m in s.share) l[m as MuscleGroup] += by * s.share[m as MuscleGroup]!
    for (const t of patterns) t[s.entry.movement_pattern] = (t[s.entry.movement_pattern] ?? 0) + by
    for (let i = 0; i < total.length; i++) total[i] += by
  }
  const most = (m: MuscleGroup) => Math.max(...ledgers.map(l => l[m])), least = (m: BigMuscle) => Math.min(...ledgers.map(l => l[m]))
  const mainMost = (day: string) => { const sets = days(day).map(d => Math.max(0, ...d.exercises.filter(e => { const x = getExerciseEntry(e.name); return !!x && rules.roleOf(e, x) === 'main' }).map(e => e.sets))); return Math.min(...sets.map(n => n || Infinity)) }
  // (On a day with no lift of the top rank, the one the card draws as the main lift: a beginner's chest press had paid for his pulling.)
  const firstMain = new Set(loading[0].days.map(d => { const e = d.exercises.find(o => { const x = getExerciseEntry(o.name); return !!x && rules.roleOf(o, x) === 'main' }) ?? dayAnchorExercise(d.exercises); return `${d.day}|${e?.name}` }))
  /** An exercise whose sets are his: swapped away, or set by him. */
  const his = (name: string) => !!rules.leaveAlone?.has(name) || slots.some(o => o.name === name && o.rows.some(r => r.sets_by_person))
  const isFirstMain = (s: Slot) => firstMain.has(`${s.day}|${s.name}`)
  const room = (s: Slot) => s.role !== 'main' && s.role !== 'conditioning' && !s.ramp && !his(s.name)
    && s.rows.every(r => r.sets < rules.roleCeiling(s.role)) && s.rows.every((r, i) => !rules.mostSets || r.sets < rules.mostSets(days(s.day)[i], r)) && s.rows.every(r => r.sets < mainMost(s.day))
  const inside = (day: string) => days(day).every(d => rules.workingSets(d) <= rules.setCap && estimateRequiredDaySeconds(d) <= rules.maxSeconds)
  /** The lowest a set may be cut to: a day's main lift never; a day's second one to three, and never under an accessory of its day. */
  const canGive = (s: Slot) => {
    if (s.role === 'conditioning' || s.ramp || his(s.name) || isFirstMain(s)) return false
    if (s.role === 'main' && days(s.day).some(d => d.exercises.some(e => { const x = getExerciseEntry(e.name); return !!x && x.mechanics_tier !== 'primer' && !['main', 'conditioning'].includes(rules.roleOf(e, x)) && e.sets >= s.rows[0].sets }))) return false
    return s.rows.every(r => r.sets > rules.roleFloor(s.role))
  }
  const worse = (a: number[][], b: number[][]) => a.some((w, i) => w.some((v, j) => v > b[i][j] + 1e-9))
  const read = () => ledgers.map(l => BIG_MUSCLES.map(m => l[m]))
  /** Tries a change; undone unless the whole week stays as balanced as it was and `ok` agrees. */
  let settledShape = uneven(), settledBalance = outOf()
  /** From step 4 on a set is there to fill a day: it never makes that day the week's big one (spareWorkFits). A day's own main lift is not filling. */
  let filling = false
  const piles = (s: [Slot, number][]) => filling && [...new Set(s.map(([t]) => t.day))].some(name => { const on = s.filter(([t]) => t.day === name)
    if (on.reduce((n, [, by]) => n + by, 0) <= 0 || on.every(([t, by]) => by < 0 || isFirstMain(t))) return false
    return days(name).some((d, w) => !spareWorkFits({ sets: rules.workingSets(d), legs: legSets(d) }, loading[w].days.filter(x => x.exercises.length > 0 && x.focus !== 'Conditioning & Core').map(rules.workingSets), on.some(([t, by]) => by > 0 && isLegWork(t.entry)))) })
  const attempt = (s: [Slot, number][], ok: (before: number[][]) => boolean, balanced = () => () => !worse(outOf(), settledBalance), anyShape = false): boolean => {
    const before = read(), still = balanced()
    for (const [t, by] of s) put(t, by)
    if (still() && ok(before) && !piles(s) && s.every(([t, by]) => by < 0 || inside(t.day)) && (anyShape || uneven() <= settledShape)) { settledShape = uneven(); settledBalance = outOf(); for (const [t, by] of s) { out.changed.add(t.day); out.moves.push(`${by > 0 ? '+' : ''}${by} ${t.name} (${t.day})`) } return true }
    for (const [t, by] of s) put(t, -by)
    return false
  }
  /** The week's heaviest work for a movement is never the one to go: dropping it left a lighter version carrying the pattern to the end of the plan. */
  const heaviest = (s: Slot) => { if (rules.keeps?.(s.entry)) return true; const at = (o: Slot) => Math.max(...o.rows.map(r => (r.suggested_load_kg ?? 0) * (isPerSideLoad(o.entry) ? 2 : 1) * (1 + (parseInt(r.reps) || 0) / 30))), mine = at(s)
    return mine > 0 && (s.entry.mechanics_tier !== 'tier3_isolation' || [...PUSH, ...PULL].includes(s.entry.movement_pattern)) && slots.every(o => o === s || planeOf(o) !== planeOf(s) || at(o) < mine) }
  /** Work with a weight in it comes before the floor version for a spare set, and after it for a cut. */
  const loaded = (s: Slot) => (s.rows.some(r => r.suggested_load_kg) ? 1 : 0)
  /** A raise or a fly gives its set before a press does. */
  const small = (s: Slot) => (s.entry.mechanics_tier === 'tier3_isolation' ? 1 : 0)
  const planeOf = (s: Slot) => (s.entry.movement_pattern === 'single_leg' ? 'knee_dominant' : s.entry.movement_pattern)
  /**
   * Takes an exercise off its day in every week, its sets shared out as `gives` says; undone unless `ok` agrees. Its build-up sets go
   * with it, and a partner it leaves alone is a row of its own.
   */
  const leave = (s: Slot, gives: [Slot, number][], ok: (before: number[][]) => boolean, balanced?: () => () => boolean): boolean => {
    const ds = days(s.day), was = ds.map(d => ({ exercises: d.exercises, warmup: d.warmup })), sets = s.rows[0].sets
    if (s.rows.some(r => r.sets !== sets)) return false
    const alone = ds.flatMap((d, i) => { const label = s.rows[i].superset_label?.[0], rest = label ? d.exercises.filter(e => e !== s.rows[i] && e.superset_label?.[0] === label) : []; return rest.length === 1 ? rest : [] }).map(e => ({ e, label: e.superset_label, rest: e.rest }))
    ds.forEach((d, i) => { d.exercises = d.exercises.filter(e => e !== s.rows[i]); d.warmup = warmupAsDrawn(d.warmup, new Map([[s.name, 0]])) ?? d.warmup })
    for (const { e } of alone) { e.superset_label = undefined; if (e.rest === 'alternate') e.rest = '60s' }
    if (attempt([[s, -sets], ...gives], ok, balanced)) {
      for (const r of s.rows) r.sets = sets
      for (const o of slots) if (o.rows.some(r => alone.some(a => a.e === r))) o.paired = false
      out.moves.push(`dropped ${s.name} (${s.day})`)
      return true
    }
    ds.forEach((d, i) => { d.exercises = was[i].exercises; d.warmup = was[i].warmup })
    for (const a of alone) { a.e.superset_label = a.label; a.e.rest = a.rest }
    return false
  }
  /** A muscle inside its band never pays for another one's cut (one person's chest had gone from eight sets to four). */
  const first = read()
  /** ...nor loses more than a set and a half, or a seventh of its week, to a neighbour's cut while anything else can give. */
  // (Less what the days' main lifts took past four sets: those were given on the accessories' account, so the accessories may pay.)
  const onAccount = BIG_MUSCLES.map(m => slots.filter(isFirstMain).reduce((n, s) => n + (s.share[m] ?? 0) * Math.max(0, s.rows[0].sets - 4), 0))
  const near = (w: number, i: number) => (first[w][i] > band.ceiling ? band.keep : Math.max(band.keep, first[w][i] - onAccount[i] - Math.max(1.5, first[w][i] * 0.15)))
  const bystanders = (keep: (m: BigMuscle, w: number) => number) => (before: number[][]) => ledgers.every((l, w) => BIG_MUSCLES.every((m, i) => l[m] >= Math.min(before[w][i], keep(m, w))))
  const daySets = (s: Slot) => Math.min(...days(s.day).map(d => rules.workingSets(d)))
  const dayOf = (s: Slot, m: MuscleGroup) => slots.filter(o => o.day === s.day).reduce((n, o) => n + (o.share[m] ?? 0) * o.rows[0].sets, 0)

  /**
   * A DAY'S COMPOUNDS REACH THREE BEFORE ITS ISOLATION WORK DOES (27 Dec 2026, the lead's CSCS ruling: an Upper Pull day had both its pulls
   * at two beside curls and raises at three): the set comes off a small exercise of the day, else off the same muscle's work on
   * a bigger day (a small exercise at three, a compound at four), never work his injuries put there, inside the ceiling and the cap as ever. True where one moved.
   */
  const compoundsFirst = (day: string): boolean => {
    const here = slots.filter(s => s.day === day), directly = (s: Slot) => (Object.keys(s.share) as MuscleGroup[]).find(m => s.share[m] === 1)
    const free = (s: Slot) => canGive(s) && !rules.keeps?.(s.entry) && !rules.required.has(s.name)
    const small3 = here.filter(s => small(s) === 1 && s.rows[0].sets >= 3 && free(s))
    if (!here.some(s => small(s) === 1 && s.rows[0].sets >= 3)) return false
    const was = ledgers.map(l => l.core)
    const kept = (before: number[][]) => ledgers.every((l, w) => l.core <= Math.max(band.ceiling, was[w]) && BIG_MUSCLES.every((x, i) => l[x] <= Math.max(band.ceiling, before[w][i]))) && bystanders((x, w) => Math.max(band.floor[x], near(w, BIG_MUSCLES.indexOf(x))))(before)
    return here.filter(s => /compound/.test(s.entry.mechanics_tier) && s.entry.movement_pattern !== 'carry' && s.role !== 'conditioning' && !s.ramp && !his(s.name) && s.rows.every(r => r.sets === 2) && (s.role === 'main' || mainMost(day) > 2))
      .sort((a, b) => loaded(b) - loaded(a))
      .some(s => [...small3].sort((a, b) => b.rows[0].sets - a.rows[0].sets).concat(slots.filter(o => { const m = directly(s); return o.day !== day && daySets(o) > daySets(s) && free(o) && !!m && (small(o) === 1 ? (o.share[m] ?? 0) > 0 && o.rows[0].sets >= 3 : o.share[m] === 1 && o.rows[0].sets >= 4) })).some(o => attempt([[s, 1], [o, -1]], kept)))
  }

  // 1. OVER THE CEILING. Where the muscle is over by a whole exercise and its day holds two others for it, that exercise goes
  // first: fewer exercises at three sets, never five at two (his 10 Dec "fewer exercises with 3+ sets"; a 90-minute chest day
  // had come out with five presses and flyes at two sets each). Else a set off its accessories, the day that trains it most
  // first; else a whole accessory where the day keeps one other, four exercises and ten sets.
  // (The second time round a muscle past its ceiling matters more than days of one size: a back at twenty-one sets had stayed because
  // the week's lighter day would have been four sets under the middle one.)
  for (const strict of [true, false]) {
  /** (Chest and overhead presses pay for the pulling's cut in turn, one at four sets before one at three.) */
  const paid = (p: Slot) => { const i = BIG_MUSCLES.findIndex(x => p.share[x] === 1); return i < 0 ? 0 : first[0][i] - ledgers[0][BIG_MUSCLES[i]] }
  const stuck = new Set<MuscleGroup>(), ownTrunk = (s: Slot) => days(s.day)[0].focus === 'Conditioning & Core'
  for (let guard = 0; guard < 150; guard++) {
    const m = ([...BIG_MUSCLES, 'core'] as MuscleGroup[]).filter(x => !stuck.has(x) && most(x) > band.ceiling).sort((a, b) => most(b) - most(a))[0]
    if (!m) break
    const mine = slots.filter(s => (s.share[m] ?? 0) > 0)
      .sort((a, b) => b.share[m]! - a.share[m]! || (a.role === 'main' ? 1 : 0) - (b.role === 'main' ? 1 : 0) || (m === 'core' ? (a.entry.movement_pattern === 'core' ? 0 : 1) - (b.entry.movement_pattern === 'core' ? 0 : 1) || (ownTrunk(a) ? 1 : 0) - (ownTrunk(b) ? 1 : 0) : 0) || small(b) - small(a) || loaded(a) - loaded(b) || dayOf(b, m) - dayOf(a, m) || b.rows[0].sets - a.rows[0].sets || slots.indexOf(b) - slots.indexOf(a))
    // The second time round a muscle may give up more, but only its own exercises pay: twelve chest sets had gone to nine because
    // the shoulders they half train were one set over.
    const neighbours = bystanders((x, w) => near(w, BIG_MUSCLES.indexOf(x))), kept = strict ? neighbours : bystanders((x, w) => (x === m ? band.keep : near(w, BIG_MUSCLES.indexOf(x))))
    const drop = (others: number, wholeOver: boolean) => rules.setsOnly ? undefined : mine.find(s => {
      if (s.share[m] !== 1 || s.role === 'main' || s.role === 'conditioning' || s.ramp || s.paired || rules.required.has(s.name) || heaviest(s)) return false
      const ds = days(s.day)
      if (mine.filter(o => o !== s && o.day === s.day && o.share[m] === 1).length < others) return false
      if (wholeOver && most(m) - s.rows[0].sets < band.ceiling - 1) return false
      if (ds.some((d, i) => slots.filter(o => o.day === s.day).length <= 4 || rules.workingSets(d) - s.rows[i].sets < 10 || !rules.dayKeepsItsWork(d, s.rows[i]))) return false
      return leave(s, [], kept)
    })
    let gone = drop(2, true)
    if (!gone) {
      // (A trunk day's own sets are beside its conditioning rounds, so eight of them are a day's work.)
      const spareSets = (s: Slot) => daySets(s) > (m === 'core' && ownTrunk(s) ? 6 : 10)
      if (mine.some(s => canGive(s) && spareSets(s) && attempt([[s, -1]], kept, undefined, !strict))) continue
      gone = drop(1, false)
      // A pull the week's pushing needs beside it goes with a press set: a back at 34 sets had stayed because pushing was level with it.
      if (!gone && mine.some(s => PULL.includes(s.entry.movement_pattern) && canGive(s) && daySets(s) > 10
        && slots.filter(p => PUSH.includes(p.entry.movement_pattern) && p.role !== 'main' && canGive(p) && daySets(p) > 10).sort((a, b) => (a.rows[0].sets > 3 ? 0 : 1) - (b.rows[0].sets > 3 ? 0 : 1) || paid(a) - paid(b)).some(p => attempt([[s, -1], [p, -1]], neighbours, undefined, !strict)))) continue
    }
    if (gone) slots = slots.filter(s => s !== gone)
    else stuck.add(m)
  }
  }

  // LOW RECOVERY'S WEEK COMES BACK TO ITS SIZE: trunk, arm and calf sets first, then the muscle with the most, never under a floor.
  const top = start.map(n => n - (rules.takeOff ?? 0))
  if (rules.takeOff) for (let guard = 0; guard < 40 && total.some((n, w) => n > top[w]); guard++) {
    const fed = (s: Slot) => Math.max(0, ...BIG_MUSCLES.filter(m => s.share[m] === 1).map(most))
    const room = bystanders(x => Math.max(band.floor[x], band.aim)), least4 = bystanders(x => band.floor[x])
    const from = slots.filter(s => canGive(s) && daySets(s) > 8).sort((a, b) => fed(a) - fed(b) > 0 && fed(b) === 0 ? 1 : fed(a) === 0 && fed(b) > 0 ? -1 : fed(b) - fed(a) || b.rows[0].sets - a.rows[0].sets)
    // (Small pulling work goes with a set of the lightest press, so an overhead press never pays while a rear-delt fly stays.)
    const light = from.filter(p => PUSH.includes(p.entry.movement_pattern)).sort((a, b) => loaded(a) - loaded(b) || b.rows[0].sets - a.rows[0].sets)
    if (total.every((n, w) => n > top[w] + 1) && from.some(s => fed(s) === 0 && PULL.includes(s.entry.movement_pattern) && light.some(p => attempt([[s, -1], [p, -1]], room)))) continue
    if (!from.some(s => attempt([[s, -1]], room)) && !from.some(s => attempt([[s, -1]], least4))) break
  }
  if (rules.takeOff) for (let w = 0; w < start.length; w++) start[w] = Math.min(start[w], total[w])

  if (!rules.neverAdd) {
    // 2. UNDER THE FLOOR: a set on the exercise that trains it most directly; else one moved from a muscle past its aim.
    const lift = (m: BigMuscle, need: number, mayMove: boolean): boolean => {
      const better = (before: number[][]) => ledgers.every((l, w) => l[m] > before[w][BIG_MUSCLES.indexOf(m)] && BIG_MUSCLES.every((x, i) => l[x] <= band.ceiling || l[x] <= before[w][i]))
        && bystanders(x => Math.max(band.floor[x], band.aim))(before) && (!rules.neverGrow || total.every((n, w) => n <= start[w]))
      // (A day's main lift may be the muscle's only work: a bench at three sets takes its fourth.)
      const fourth = (s: Slot) => s.role === 'main' && s.share[m] === 1 && !s.ramp && !his(s.name) && s.rows.every(r => r.sets < 4) && !slots.some(o => o !== s && o.share[m] === 1)
      const takers = slots.filter(s => (s.share[m] ?? 0) >= need && (room(s) || fourth(s))).sort((a, b) => b.share[m]! - a.share[m]! || loaded(b) - loaded(a) || daySets(a) - daySets(b) || a.rows[0].sets - b.rows[0].sets)
      // A chest or shoulder under its floor may press past the pulling, to one and a half times it and no more: two chest sets
      // a week beside a level push and pull is the worse week (the old four-chest floor allowed the same).
      const press = !mayMove || (m !== 'chest' && m !== 'shoulders') ? undefined : () => { const was = outOf(); return () => outOf().every((v, i) => v[1] <= was[i][1]) && patterns.every(t => sum(t, PUSH) <= sum(t, PULL) * 1.5) }
      for (const s of takers) {
        if (attempt([[s, 1]], better) || (press && attempt([[s, 1]], better, press))) return true
        if (!mayMove) continue
        const givers = slots.filter(g => g !== s && g.role !== 'main' && canGive(g) && !g.share[m] && (g.day === s.day || (rules.neverGrow && daySets(g) > 8))).sort((a, b) => (a.day === s.day ? 0 : 1) - (b.day === s.day ? 0 : 1) || b.rows[0].sets - a.rows[0].sets)
        if (givers.some(g => attempt([[s, 1], [g, -1]], better) || (press && attempt([[s, 1], [g, -1]], better, press)))) return true
      }
      return false
    }
    for (const m of [...BIG_MUSCLES].sort((a, b) => least(a) - least(b))) for (let guard = 0; guard < 12 && least(m) < band.floor[m]; guard++) if (!lift(m, 0.5, true)) break
    // 3. WHAT THE CEILING FREED GOES FIRST TO A MUSCLE UNDER ITS AIM, on exercises already there, never past where the week began.
    const spare = () => total.every((n, w) => n < start[w])
    const done = new Set<BigMuscle>()
    for (let guard = 0; guard < 40 && spare(); guard++) {
      const m = BIG_MUSCLES.filter(x => !done.has(x) && band.floor[x] > 0 && least(x) < band.aim).sort((a, b) => least(a) - least(b))[0]
      if (!m) break
      if (!lift(m, 1, false)) done.add(m)
    }
  }

  // 4. AN EXERCISE WORTH DOING IS WORTH THREE SETS (his 10 Dec "fewer exercises with 3+ sets"; a 90-minute beginner day had come out as
  // nine exercises at two). Past the shortest session, a day's main lift comes up to three first, then each accessory still at
  // two, where the clock, the set cap and every ceiling allow. Where they do not, an exercise goes and its sets are shared out.
  const twoDays = new Set(slots.filter(s => s.role !== 'conditioning').map(s => s.day)).size <= 2
  const direct = (m: MuscleGroup | undefined) => slots.filter(o => !!m && o.share[m] === 1).reduce((n, o) => n + o.rows[0].sets, 0), directFirst = Object.fromEntries(BIG_MUSCLES.map(m => [m, direct(m)])) as Record<string, number>
  filling = true
  if (rules.threes && !rules.neverAdd) for (const day of new Set(slots.map(s => s.day))) for (let guard = 0; guard < 12; guard++) {
    const here = slots.filter(s => s.day === day), ds = days(day)
    const own = (s: Slot) => Math.max(0, ...(Object.keys(s.share) as MuscleGroup[]).filter(m => s.share[m] === 1).map(most))
    // (The day's main lift, or the compound that opens a day without one.)
    const lead = here.find(s => s.role === 'main') ?? here.find(s => /compound/.test(s.entry.mechanics_tier) && s.entry.movement_pattern !== 'carry')
    const pair = (s: Slot) => s.role !== 'conditioning' && !s.ramp && !his(s.name) && s.rows.every(r => r.sets === 2)
    // (Then the week's only press, pull, squat or hinge of its kind.)
    const only = (s: Slot) => [...PUSH, ...PULL, 'knee_dominant', 'hip_hinge'].includes(planeOf(s)) && !slots.some(o => o !== s && planeOf(o) === planeOf(s))
    const first3 = (s: Slot) => (s === lead ? 0 : s.role === 'main' ? 1 : only(s) ? 2 : 3)
    // (...and a compound before the day's isolation work, but for a muscle still under its floor, and never one whose own muscle is full.)
    const later = (s: Slot) => (small(s) === 1 || BIG_MUSCLES.some(m => s.share[m] === 1 && most(m) >= band.ceiling) ? 1 : 0)
    const fedYet = (s: Slot) => (BIG_MUSCLES.some(m => s.share[m] === 1 && least(m) < band.floor[m]) ? 0 : 1)
    const twos = here.filter(pair).sort((a, b) => first3(a) - first3(b) || fedYet(a) - fedYet(b) || later(a) - later(b) || loaded(b) - loaded(a) || own(a) - own(b))
    if (twos.length === 0) break
    const coreWas = ledgers.map(l => l.core)
    const under = (before: number[][]) => ledgers.every((l, w) => l.core <= Math.max(band.ceiling, coreWas[w]) && BIG_MUSCLES.every((x, i) => l[x] <= Math.max(band.ceiling, before[w][i])))
    const directly = (s: Slot) => (Object.keys(s.share) as MuscleGroup[]).find(m => s.share[m] === 1)
    const grows4 = (s: Slot) => s.role === 'main' || mainMost(s.day) >= 4
    const grows = (s: Slot) => s.role === 'main' || s.rows[0].sets < mainMost(s.day)
    if (!rules.neverGrow && twos.some(s => grows(s) && attempt([[s, 1]], under))) continue
    if (compoundsFirst(day)) continue
    // (...and so does the week's only squat, hinge, press or pull, from another exercise of its day.)
    if (twos.filter(s => s === lead || only(s)).some(short => here.filter(s => s !== short && !only(s) && s.rows[0].sets > 2 && canGive(s)).sort((a, b) => b.rows[0].sets - a.rows[0].sets || own(b) - own(a))
      .some(s => attempt([[short, 1], [s, -1]], before => under(before) && bystanders((x, w) => Math.max(band.floor[x], short === lead ? band.aim : near(w, BIG_MUSCLES.indexOf(x))))(before)
        && (short === lead || (Object.keys(s.share) as MuscleGroup[]).every(m => s.share[m] !== 1 || !(m in directFirst) || direct(m) >= directFirst[m] - Math.max(1.5, directFirst[m] * 0.15))))))) continue
    // THE WEEK'S ONLY OVERHEAD PRESS IS NEVER LEFT AT TWO beside three times as much pressing to the front: one of those presses, on its
    // day and at two sets itself, makes way and gives it both.
    const over = twos.find(s => s.entry.movement_pattern === 'vertical_push' && only(s)), front = patterns.every(t => (t.horizontal_push ?? 0) >= 8)
    const way = over && front && twoDays && !rules.setsOnly ? twos.find(s => s !== over && s.entry.movement_pattern === 'horizontal_push' && s.role !== 'main' && !s.paired && !rules.keeps?.(s.entry) && !isFirstMain(s) && leave(s, [[over, 2]], before => under(before) && bystanders(x => Math.max(band.floor[x], band.aim))(before))) : undefined
    if (way) { slots = slots.filter(s => s !== way); continue }
    if (rules.setsOnly || twos.length < 2 || here.length <= (rules.neverGrow ? 3 : 4)) break
    // Two sets of one press beside two of another are one exercise at four: the one with a weight in it, else the first.
    const merged = [...twos].reverse().find(s => s.role !== 'main' && !s.paired && s.entry.mechanics_tier === 'tier2_compound' && !rules.keeps?.(s.entry)
      && twos.some(o => o !== s && (loaded(o) > loaded(s) || (loaded(o) === loaded(s) && here.indexOf(o) < here.indexOf(s))) && !loaded(s) && grows4(o) && o.entry.movement_pattern === s.entry.movement_pattern && directly(o) === directly(s) && leave(s, [[o, 2]], under)))
    if (merged) { slots = slots.filter(s => s !== merged); continue }
    const daysOf = (ps: string[], without?: Slot) => new Set(slots.filter(o => o !== without && ps.includes(o.entry.movement_pattern)).map(o => o.day)).size
    const at = (s: Slot) => rules.namedAt?.(ds[0], s.entry) ?? 0
    // (What went in only because there was time to spare is the first to go, before anything the day was built from.)
    const extra = (s: Slot) => (s.rows.every(r => r.spare_work) ? 1 : 0)
    const goes = (loose: boolean) => [...here].sort((a, b) => extra(b) - extra(a) || at(b) - at(a) || a.rows[0].sets - b.rows[0].sets || (a.entry.mechanics_tier === 'tier3_isolation' ? 0 : 1) - (b.entry.mechanics_tier === 'tier3_isolation' ? 0 : 1) || loaded(a) - loaded(b) || own(b) - own(a) || slots.indexOf(b) - slots.indexOf(a)).find(s => {
      const p = s.entry.movement_pattern, sets = s.rows[0].sets, twin = here.some(o => o !== s && o.entry.movement_pattern === p), mine = (Object.keys(s.share) as MuscleGroup[]).find(m => s.share[m] === 1)
      if (s.role === 'main' || s.role === 'conditioning' || s.ramp || (s.paired && !loose) || his(s.name) || sets > 3 || heaviest(s)) return false
      if (p === 'carry' && (!loose || daysOf([p], s) < 1)) return false
      if (rules.required.has(s.name) && !(loose && twin && s.entry.mechanics_tier === 'tier2_compound')) return false
      if (mine && !slots.some(o => o !== s && o.share[mine] === 1)) return false
      const group = [PUSH, PULL, ['knee_dominant', 'single_leg'], ['hip_hinge'], ['core']].find(g => g.includes(p))
      // (A row or a pulldown never loses its second day: that is half of what a two-day week has for the back.)
      if (group && daysOf([p], s) < (loose && twos.length >= 5 && twoDays && !PULL.includes(p) ? 1 : Math.min(2, daysOf([p])))) return false
      if (group && daysOf(group, s) < Math.min(2, daysOf(group))) return false
      if (ds.some((d, i) => !rules.dayKeepsItsWork(d, s.rows[i]))) return false
      // (Its muscle's pair on another day may take one too, so the muscle keeps its week.)
      const takers = [...twos, ...slots.filter(o => o.day !== day && !!mine && o.share[mine] === 1 && pair(o))].filter(o => o !== s && grows(o)).slice(0, 8).sort((a, b) => (mine ? (b.share[mine] ?? 0) - (a.share[mine] ?? 0) : 0) || first3(a) - first3(b) || loaded(b) - loaded(a))
      // (A day still mostly of pairs may cost a muscle a set and a half on the way, never its floor.)
      const kept = bystanders((x, w) => { const was = first[w][BIG_MUSCLES.indexOf(x)]; return loose ? Math.max(band.floor[x], twos.length >= 4 && !oneDay ? 0 : Math.min(was, band.aim), was - Math.max(1.5, was * 0.15)) : Math.max(band.floor[x], near(w, BIG_MUSCLES.indexOf(x))) })
      const sets3 = sets === 3 ? takers.flatMap((a, i) => takers.slice(i + 1).flatMap((b, j) => takers.slice(i + j + 2).map(c => [a, b, c]))) : []
      // (Nor the week's last four hinging sets, whatever a leg curl gives the hamstrings.)
      const hinge = Math.min(4, ...patterns.map(t => t.hip_hinge ?? 0))
      const had = daySets(s), oneDay = !!group && daysOf([p], s) < 2
      const shared = [...sets3, ...takers.flatMap((a, i) => takers.slice(i + 1).map(b => [a, b])), ...(sets === 2 ? takers.map(a => [a]) : [])]
      return shared.some(to => leave(s, to.map(t => [t, 1] as [Slot, number]), before => kept(before) && under(before) && daySets(s) >= Math.min(8, had) && patterns.every(t => (t.hip_hinge ?? 0) >= hinge)
        // (Nor the muscle's own exercises more than that either: a triceps set that half trains the chest is no chest press.)
        && (!mine || !(mine in directFirst) || direct(mine) - s.rows[0].sets >= directFirst[mine] - Math.max(1.5, directFirst[mine] * 0.15))))
    })
    const gone = goes(false) ?? (twos.length >= 3 ? goes(true) : undefined)
    if (!gone) break
    slots = slots.filter(s => s !== gone)
  }

  // SEVEN SETS IS NO SESSION: such a day takes a set, from the clock or, on low recovery, from a day with ten or more, the same muscle's first.
  if (rules.threes && !rules.neverAdd) for (const day of new Set(slots.map(s => s.day))) for (let guard = 0; guard < 3; guard++) {
    const here = slots.filter(s => s.day === day && s.role !== 'conditioning' && !s.ramp && !his(s.name) && s.rows.every(r => r.sets < 3 && (s.role === 'main' || r.sets < mainMost(day)))).sort((a, b) => loaded(b) - loaded(a) || small(a) - small(b))
    if (here.length === 0 || Math.min(...days(day).map(d => rules.workingSets(d))) >= 8) break
    const fine = (before: number[][]) => ledgers.every((l, w) => BIG_MUSCLES.every((x, i) => l[x] <= Math.max(band.ceiling, before[w][i]))) && bystanders((x, w) => Math.max(band.floor[x], near(w, BIG_MUSCLES.indexOf(x))))(before)
    if (!rules.neverGrow && here.some(s => attempt([[s, 1]], fine))) continue
    const gives = slots.filter(g => g.day !== day && canGive(g) && daySets(g) >= 10), same = (a: Slot, b: Slot) => ((Object.keys(a.share) as MuscleGroup[]).some(m => a.share[m] === 1 && b.share[m] === 1) ? 0 : 1)
    if (!here.some(s => [...gives].sort((a, b) => same(a, s) - same(b, s) || daySets(b) - daySets(a) || b.rows[0].sets - a.rows[0].sets).some(g => attempt([[s, 1], [g, -1]], fine)))) break
  }

  // A MUSCLE STILL UNDER ITS AIM TAKES A SET FROM THE CLOCK, before spare time goes anywhere else; a press as long as its day's main lift takes
  // that lift up with it, and a press that would pass the week's pulling brings a pull or two with it. The week's hinging
  // reaches four the same way, or takes a leg curl's set. Never on low recovery.
  if (rules.threes && !rules.neverGrow && !rules.neverAdd) {
    const calm = (before: number[][]) => ledgers.every((l, w) => BIG_MUSCLES.every((x, i) => l[x] <= Math.max(band.ceiling, before[w][i])))
    const free = (s: Slot) => s.role !== 'conditioning' && !s.ramp && !his(s.name) && s.rows.every(r => r.sets < Math.min(4, rules.roleCeiling(s.role)))
    /** The slot's extra set, with its day's main lift's where it would pass it. */
    const more = (s: Slot): [Slot, number][] | null => { if (s.role === 'main' || room(s)) return [[s, 1]]
      const main = slots.find(o => o.day === s.day && isFirstMain(o) && o.role === 'main' && free(o)); return main && main.rows.every((r, i) => r.sets === s.rows[i].sets) ? [[main, 1], [s, 1]] : null }
    const byOne = () => { const was = outOf(); return () => outOf().every((v, i) => v[1] <= was[i][1]) && patterns.every(t => sum(t, PUSH) <= sum(t, PULL) + 1) }
    const bring = (s: Slot, ok: (before: number[][]) => boolean) => { const own = more(s); if (!own) return false
      if (attempt(own, ok)) return true
      if (!PUSH.includes(s.entry.movement_pattern)) return false
      const pulls = slots.filter(o => PULL.includes(o.entry.movement_pattern) && free(o) && (o.role === 'main' || room(o)))
      return pulls.some(a => attempt([...own, [a, 1]], ok)) || pulls.some((a, i) => pulls.slice(i + 1).some(b => attempt([...own, [a, 1], [b, 1]], ok)))
        // (Else one set of pushing past the pulling, for a chest or a shoulder under its aim.)
        || pulls.some(a => attempt([...own, [a, 1]], ok, byOne)) || attempt(own, ok, byOne) }
    for (const m of [...BIG_MUSCLES].sort((a, b) => least(a) - least(b))) for (let guard = 0; guard < 4 && band.floor[m] > 0 && least(m) < band.aim; guard++) {
      if (!slots.filter(s => s.share[m] === 1 && free(s)).sort((a, b) => loaded(b) - loaded(a) || a.rows[0].sets - b.rows[0].sets).some(s => bring(s, calm))) break
    }
    for (let guard = 0; guard < 2 && patterns.some(t => (t.hip_hinge ?? 0) > 0 && t.hip_hinge < 4); guard++) {
      const hinges = slots.filter(s => s.entry.movement_pattern === 'hip_hinge' && free(s)).sort((a, b) => loaded(b) - loaded(a))
      const curls = slots.filter(s => s.entry.movement_pattern === 'isolation_hamstring' && canGive(s))
      if (!hinges.some(s => bring(s, calm)) && !hinges.some(s => curls.some(c => c.day === s.day && more(s)?.length === 1 && attempt([[s, 1], [c, -1]], calm)))) break
    }
  }

  // PUSHING COMES BACK LEVEL WITH PULLING where a short chest or shoulder was fed past it: a row or a pulldown takes a set, beside the
  // week's work where there is room, else in place of a press set or a set of small work, no muscle going under its floor.
  if (!rules.neverAdd) for (let guard = 0; guard < 8 && patterns.some(t => sum(t, PULL) > 0 && sum(t, PUSH) > sum(t, PULL)); guard++) {
    const closer = () => { const was = patterns.map(t => sum(t, PUSH) - sum(t, PULL)), shape = outOf(); return () => patterns.every((t, i) => sum(t, PUSH) - sum(t, PULL) < was[i]) && outOf().every((v, i) => v[1] <= shape[i][1]) }
    const fine = (before: number[][]) => ledgers.every((l, w) => BIG_MUSCLES.every((x, i) => l[x] <= Math.max(band.ceiling, before[w][i]) && l[x] >= Math.min(before[w][i], Math.max(band.floor[x], x === 'back' ? 0 : 4)))) && (!rules.neverGrow || total.every((n, w) => n <= start[w]))
    const pulls = slots.filter(s => PULL.includes(s.entry.movement_pattern) && (room(s) || (s.role === 'main' && !s.ramp && s.rows[0].sets < 4))).sort((a, b) => a.rows[0].sets - b.rows[0].sets)
    const gives = slots.filter(s => canGive(s) && daySets(s) > 8 && !PULL.includes(s.entry.movement_pattern)).sort((a, b) => (PUSH.includes(a.entry.movement_pattern) ? 0 : 1) - (PUSH.includes(b.entry.movement_pattern) ? 0 : 1) || b.rows[0].sets - a.rows[0].sets)
    if (!pulls.some(s => attempt([[s, 1]], fine, closer)) && !pulls.some(s => gives.some(g => attempt([[s, 1], [g, -1]], fine, closer)))
      // (One press set past the pulling is left where nothing else can level it.)
      && !gives.some(g => (!rules.threes || patterns.some(t => sum(t, PUSH) > sum(t, PULL) + 1)) && PUSH.includes(g.entry.movement_pattern) && attempt([[g, -1]], before => fine(before) && ledgers.every(l => l.chest >= band.aim || !g.share.chest), closer))) break
  }

  // 5. A DAY STILL SHORT OF THE TIME HE SET ASIDE takes a fourth set before it takes optional mobility: the exercise whose own muscle
  // has the least, inside its ceiling. Never on low recovery.
  if (rules.minSeconds && !rules.neverGrow && !rules.neverAdd && !rules.setsOnly) for (const day of new Set(slots.map(s => s.day))) for (let guard = 0; guard < 12 && days(day).some(d => estimateRequiredDaySeconds(d) < rules.minSeconds!); guard++) {
    const own = (s: Slot) => Math.max(0, ...(Object.keys(s.share) as MuscleGroup[]).filter(m => s.share[m] === 1).map(most))
    // (The day's main lift comes up to four first: no accessory may hold more sets than it.)
    const leads = (s: Slot) => s.role === 'main' && isFirstMain(s) && !his(s.name) && s.rows.every(r => r.sets < 4)
    const calm = (before: number[][]) => ledgers.every((l, w) => BIG_MUSCLES.every((x, i) => l[x] <= Math.max(band.ceiling, before[w][i])))
    if (!slots.filter(s => s.day === day && own(s) > 0 && s.share.core !== 1 && own(s) + 1 <= band.ceiling && (room(s) || leads(s))).sort((a, b) => (leads(a) ? 0 : 1) - (leads(b) ? 0 : 1) || own(a) - own(b)).some(s => attempt([[s, 1]], calm))) break
  }
  // FRONT AND BACK OF THE THIGH: one side past two and a half times the other gives a set, or the other takes one.
  if (!rules.setsOnly) for (let guard = 0; guard < 4 && outOf().some(v => v[1] > 0); guard++) {
    const rich = patterns.some(t => sum(t, ['knee_dominant', 'isolation_quad']) > sum(t, ['hip_hinge', 'isolation_hamstring'])) ? ['knee_dominant', 'isolation_quad'] : ['hip_hinge', 'isolation_hamstring'], poor = rich[0] === 'hip_hinge' ? ['knee_dominant', 'isolation_quad'] : ['hip_hinge', 'isolation_hamstring']
    const closer = () => { const was = outOf(); return () => outOf().every((v, i) => v[1] < was[i][1] || (v[1] === 0 && was[i][1] === 0)) && !worse(outOf().map(v => [v[0], v[2]]), was.map(v => [v[0], v[2]])) }
    const fine = (before: number[][]) => ledgers.every((l, w) => BIG_MUSCLES.every((x, i) => l[x] <= Math.max(band.ceiling, before[w][i]) && l[x] >= Math.min(before[w][i], band.floor[x])))
    const up = rules.neverAdd || rules.neverGrow ? [] : slots.filter(s => poor.includes(s.entry.movement_pattern) && room(s))
    if (!up.some(s => attempt([[s, 1]], fine, closer)) && !slots.filter(s => rich.includes(s.entry.movement_pattern) && canGive(s) && daySets(s) > 8).sort((a, b) => small(b) - small(a) || b.rows[0].sets - a.rows[0].sets).some(s => attempt([[s, -1]], fine, closer))) break
  }
  if (rules.threes && !rules.neverAdd) for (const day of new Set(slots.map(s => s.day))) for (let guard = 0; guard < 8 && compoundsFirst(day); guard++);
  out.short = BIG_MUSCLES.filter(m => least(m) < band.floor[m])

  // THE LIGHTER WEEK never holds more of an exercise than the loading weeks do, and loses what they lost.
  for (const w of weeks) if (w.is_deload) for (const d of w.days) {
    if (!out.changed.has(d.day) || !writable(w, d)) continue
    const here = loading.map(l => dayIn(l, d.day)).filter((x): x is WorkoutDay => !!x)
    // (An edit road takes no exercise off, the lighter week's own included.)
    // (A pair that loses its partner here is a pair no more, as in the loading weeks.)
    d.exercises = clearOrphanedSupersetLabels(d.exercises.filter(e => rules.setsOnly || e.jump_block || here.some(h => h.exercises.some(o => o.name === e.name))))
      .map(e => { const sets = here.flatMap(h => h.exercises.filter(o => o.name === e.name).map(o => o.sets)); return sets.length && !e.sets_by_person && e.sets > Math.min(...sets) ? { ...e, sets: Math.min(...sets) } : e })
  }
  return out
}
