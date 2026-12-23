// ---------------------------------------------------------------------------
// THE FACTS A MESSAGE MAY BE ABOUT, READ FROM THE ENGINE (his brief of 22 Dec 2026, "Coach messages that actually coach";
// docs/plans/coach-messages-that-coach.md step 3). coach-decide.ts picks one and says when; coach-says.ts says it.
//
// EVERY NUMBER IS A SCREEN'S OWN. What comes next is the next session's card (todays-card-weights.ts nextCards, the finish
// card's reader, and the card for the day itself), never the plan's printed weight. What was done is the log, read as the
// card reads it (readSessionOn: the plan's sets, the range that date was held to). A READ THAT FAILED OR TIMED OUT IS NOT
// KNOWN, so it makes no finding at all: silence, never a guess.
//
// THE THRESHOLDS THAT ARE NEW HERE, CSCS (basis in BACKLOG):
//   - a compound's last prescribed set two or more reps under the bottom of its range (his 23 Nov set nudge's own line);
//   - rest is advised only where the log shows under it by 15 seconds or more, after sets that were in the range;
//   - A BEST IS NEWS OR IT IS NOT SAID: he went past what his card asked on a main lift, or beat the record by two ordinary
//     steps or more. The plan going up a step and him doing it is the plan working (beatenByMore);
//   - "one rep off going up": three reps or fewer to find across the sets; a block is judged on its main lifts, loading weeks;
//   - a stuck lift is raised only where the next card holds the same weight, and never to somebody the app holds back
//     (pregnant, a health condition, an injury it cannot place, a joint on the list, or any of those not read).
// ONE SESSION IS STATED; ONLY A PATTERN MAKES AN OFFER (coach-says.ts coachButtons).
// ---------------------------------------------------------------------------
import type { ExerciseSetLog, MesocycleWeek, WorkoutDay, Exercise } from './types'
import type { Finding } from './coach-decide'
import { notLoggedFinding, type FactData, type LiftSaid, type NextSaid, type StuckSaid, type WeightSaid } from './coach-says'
import { todaysCardWeights, liveRowExercise, nextCards, cardCtxReader, mainSlotLastDate, withEasySteps, readEasySteps, readTakenOffers, type CardNote, type CardWeightsInput, type CardWeightsReads, type NextCard } from './todays-card-weights'
import { readSessionOn, planSessionSets, getDoubleProgressionRecommendation } from './progression-engine'
import { getLastSessionSets, lastSessionReader } from './set-log-store'
import { layoffStatus, liftLayoff, easesWeights, NO_LAYOFF } from './layoff'
import { lifterContextOf } from './lifter-context'
import { isPregnant, healthConditionsKnown } from './health-conditions'
import { planDaysForDate } from './plan-week'
import { getExerciseEntry, getExerciseId } from './exercise-db'
import { kgWords, loadingMode, plateStepKg } from './load-prescription'
import { BODYWEIGHT_ADDED_OFFER_KG } from './bodyweight-progression'
import { repRange } from './set-nudge'
import { repsLookImpossible } from './set-plausibility'
import { filterLoggableSets } from './session-derive'
import { progressionSets } from './circuit-sets'
import { parseRestSeconds } from './session-duration'
import { computeSessionPRs, readingFor, type PRRecord, type SessionPRHit } from './pr-engine'
import { bestReadingOf, type BestReading } from './coach-voice'
import { isTimedHold } from './hold-best'
import { isMainLiftSlot } from './mesocycle-edit'
import { stuckLiftReads, weekKindOf } from './progression-reads'
import { bestOption } from './progression-options'
import { prescriptionLookup, tirednessBuilding, lowProtein, type EatenProteinDay } from './coach-patterns'
import { feelRun, type AnsweredSession } from './session-feel'
import { dayBriefOf, mondayOfDate } from './days-ahead'
import { weekIsOnPlan } from './consistency'
import { hasSnackSlot } from './meal-generation'
import { weekMainLift } from './exercise-week'
import { addDays, daysBetween, dayNameOf } from './session-move'
import { onLoadingWeeks, toProgressPoint, improved } from './block-review'
import type { ExerciseHistorySession } from './exercise-history'
import type { SleepFlag } from './sleep-nights'
import type { RecoveryFlag, EffortGap } from './heart-trends'
import type { RecentPR } from './dashboard-data'

/** * A last set this many reps under the bottom of its range is worth saying. */
const SHORT_BY = 2
/** * The log's gap counts as a short rest from this far under the lift's own rest... */
const REST_UNDER_SECONDS = 15
/** * ...and is believed from here up: ticks closer together than this were tapped in one go. */
const BELIEVABLE_GAP_SECONDS = 45
/** * Reps still to find across a lift's sets for "you're nearly there". */
const NEARLY_THERE_REPS = 3
/** * A new block is news from the weekend before it (coach-says.ts) to its third day, and worked out from four days before. */
const BLOCK_NEWS_DAYS = 2
const BLOCK_AHEAD_DAYS = 4
const PLAN_AHEAD_DAYS = 7
/** * A record beaten by this many ordinary steps is more than the plan going up one. */
const NEWS_STEPS = 2
/** * An ordinary step on a timed hold, in seconds. */
const HOLD_STEP_SECONDS = 5
/** * A stuck lift not trained for this long is not what is happening now. */
const STUCK_LIVE_DAYS = 14

/** * Ranges starting this close ask for the same thing (a block climbs a rep a week on the printed plan). */
const SAME_REPS = 2

/** The plan and the person, as Exercise holds them, for every finding. */
export interface PlanFacts extends Omit<CardWeightsInput, 'workout' | 'layoff'> {
  /** Every date with a working set logged, eight weeks back at least, today included. */
  trainedDates: readonly string[]
  /** The plan is paused, or a red flag was raised: nothing is worked out. */
  quiet?: boolean
}

/** The session just finished. `PlanFacts.mesocycle` with it is the plan the finish card is asked about: after a testing week
 *  or a block's build-up, the one those sets have just rewritten (TodayPanel's own `planNow`). */
export interface FinishedSession {
  /** The plan's session he did; null for a workout of his own. */
  workout: WorkoutDay | null
  logs: readonly ExerciseSetLog[]
  /** When it finished (or its last planned set was logged), epoch ms. */
  finishedAt: number
  /** The records as they stood before it (startSession's snapshot). */
  prBaseline: Record<string, PRRecord>
  /** The rows today's card showed, for the help an assisted lift had. */
  rowsShown?: readonly Exercise[] | null
}

/** What the days ahead hold, as he left them: a date maps to its session, or null (rest, moved away, swapped, missed). */
export type DaysHeld = Readonly<Record<string, WorkoutDay | null>>

export interface AheadFacts {
  days: DaysHeld
  /** Recent sets, for "too hard" (coach-patterns.ts). */
  recentSets: readonly ExerciseSetLog[]
  /** His answers to how sessions felt, newest first. */
  felt?: readonly AnsweredSession[]
  /** From the phone, in the open app only: never stored, never sent (coach-packet.ts). */
  sleep?: SleepFlag | null
  resting?: RecoveryFlag | null
}

export interface OtherFacts {
  days: DaysHeld
  recentSets: readonly ExerciseSetLog[]
  /** Monday to today, by readTrainingWeeks' own tally. Null when the week could not be read. */
  week?: { done: number; planned: number } | null
  /** Home's records of the last week, with what each one beat (pickRecentPRs). */
  recentBests?: readonly RecentPR[]
  /** A lift's sessions, for the block: it must THROW on a failed read. */
  history?: (name: string) => Promise<ExerciseHistorySession[]>
  eaten?: Record<string, EatenProteinDay> | null
  proteinTargetG?: number | null
  foodQuiet?: boolean
}

// ---- words the facts carry ---------------------------------------------------

const PROPER = new Set(['Romanian', 'Bulgarian', 'Nordic', 'Spanish', 'Cossack', 'Arnold', 'Pallof', 'Copenhagen', 'Zercher', 'Smith', 'Jefferson', 'Zottman', 'Turkish', 'Russian', 'Swiss', 'Meadows', 'Sissy', 'Pendlay'])
const single = (w: string): string => (/(?:ch|sh|ss|x)es$/.test(w) ? w.slice(0, -2) : /[^s]s$/.test(w) && w.length > 3 ? w.slice(0, -1) : w)

/**
 * A LIFT AS A COACH SAYS IT: "bench", "squats", "a chin-up set", "Romanian deadlifts". The big barbell lifts lose their
 * implement; everything else keeps it, so two presses on one day are never the same word.
 */
export function liftSaid(name: string): LiftSaid {
  const helped = /\(assisted\)/i.test(name)
  const bare = name.replace(/\s*\([^)]*\)/g, '').replace(/^Barbell (?=(?:Bench Press|Squats?)$)/, '').replace(/Bench Press$/, 'Bench').trim()
  const words = bare.split(' ').map(w => (PROPER.has(w) || /^[A-Z]{2,}$/.test(w) ? w : /^[A-Z]-[A-Z]/.test(w) ? w[0] + w.slice(1).toLowerCase() : w.toLowerCase()))
  const on = `${helped ? 'assisted ' : ''}${words.join(' ')}`
  return { name, on, set: on.replace(/\S+$/, single) }
}

/** A lift's kilos as the card counts them, said aloud. */
const kg = (name: string, n: number) => kgWords(name, n).replace(' (single side)', ' each side')

interface Carried { w: WeightSaid; n: number }
const BODY: Carried = { w: { k: 'body', words: 'bodyweight' }, n: 0 }

/** What a row carries. */
function onRow(row: Exercise): Carried {
  if (row.suggested_load_kg != null) return { w: { k: 'load', words: kg(row.name, row.suggested_load_kg) }, n: row.suggested_load_kg }
  if ((row.suggested_added_load_kg ?? 0) > 0) return { w: { k: 'belt', words: `+${row.suggested_added_load_kg}kg` }, n: row.suggested_added_load_kg! }
  if (row.suggested_assistance_kg != null) return row.suggested_assistance_kg > 0 ? { w: { k: 'help', words: `${row.suggested_assistance_kg}kg of help` }, n: -row.suggested_assistance_kg } : BODY
  return getExerciseEntry(row.name)?.equipment.some(e => /band/i.test(e)) ? { w: { k: 'band', words: 'band' }, n: 0 } : BODY
}

/** What a set was done with. An assisted lift's help is not on the log, so it is the row's. */
function onSet(name: string, s: ExerciseSetLog, row: Exercise | undefined): Carried | null {
  if ((s.added_load_kg ?? 0) > 0) return { w: { k: 'belt', words: `+${s.added_load_kg}kg` }, n: Number(s.added_load_kg) }
  const assisted = row ? row.suggested_assistance_kg != null : /assisted/i.test(name)
  if (assisted) return row ? onRow(row) : null
  if (!s.is_bodyweight && Number(s.weight_kg) > 0) return { w: { k: 'load', words: kg(name, Number(s.weight_kg)) }, n: Number(s.weight_kg) }
  const carried = row ? onRow(row) : BODY
  return carried.w.k === 'band' ? carried : BODY
}

/** A row and its line, as the next card shows them, against what was just lifted. */
function nextSaid(row: Exercise, note: CardNote | undefined, week: MesocycleWeek | undefined, was: Carried, on: { newBlock?: boolean; otherReps?: boolean; nextWeek?: boolean } = {}): NextSaid | null {
  const r = repRange(row.reps)
  if (!r) return null
  const now = onRow(row)
  // Its question is "which step up": in a new block both answers can sit under last time's weight, and then it is not one.
  const ask = note?.easyAsk && note.easyAsk.smallKg > was.n ? note.easyAsk : undefined
  const perSet = new Set((row.per_set_load ?? []).map(s => s.load_kg))
  return {
    w: now.w, way: now.n > was.n ? 'up' : now.n < was.n ? 'down' : 'same', low: r[0], high: r[1],
    ...(week?.is_deload ? { lighterWeek: true, ...(on.nextWeek ? { nextWeek: true } : {}) } : {}),
    ...(on.newBlock ? { newBlock: true } : {}), ...(on.otherReps ? { otherReps: true } : {}),
    ...(perSet.size > 1 || row.calibration_ramp ? { climbs: true } : {}),
    // The card's own promise, and only where today's top is the number it names.
    ...(now.w.k === 'load' && note?.goalReps != null && note.goalReps === r[1] && !note.holding ? { promise: true } : {}),
    ...(ask ? { choose: [kg(row.name, ask.smallKg), kg(row.name, ask.largeKg)] as [string, string] } : {}),
    ...(note?.bodyweight?.offerKg != null ? { offer: `+${note.bodyweight.offerKg}kg` } : {}),
  }
}

// ---- reads that say when they fail -------------------------------------------

const REAL: CardWeightsReads = { lastSessionSets: getLastSessionSets, recommendation: getDoubleProgressionRecommendation, sessionReader: lastSessionReader }

/** The card's own reads, watched: one failure anywhere and nothing read through them is used. */
function watched(given: CardWeightsReads): { reads: CardWeightsReads; failed: () => boolean } {
  let bad = false
  const fail = () => { bad = true }
  const seen = <T,>(p: Promise<T>): Promise<T> => p.catch(e => { fail(); throw e })
  const sessionReader = given.sessionReader
  return {
    failed: () => bad,
    reads: {
      lastSessionSets: (u, id, before, o = {}) => seen(given.lastSessionSets(u, id, before, { ...o, onFail: () => { fail(); o.onFail?.() } })),
      recommendation: (u, name, date, high, ctx = {}) => seen(given.recommendation(u, name, date, high, { ...ctx, onReadFail: () => { fail(); ctx.onReadFail?.() } })),
      ...(sessionReader ? { sessionReader: ((u, id, o = {}) => { const read = sessionReader(u, id, { onFail: () => { fail(); o.onFail?.() } }); return (b: string) => seen(read(b)) }) as typeof sessionReader } : {}),
    },
  }
}

const weekAt = (p: PlanFacts, date: string) => {
  const at = planDaysForDate(date, p.today, p.liveWeekPlan, p.mesocycle ?? undefined, p.planCreatedAt ?? undefined)
  return { ...at, meso: at.week != null ? p.mesocycle?.find(w => w.week_number === at.week) : undefined }
}
const lastBefore = (p: PlanFacts, date: string) => p.trainedDates.filter(d => d < date).sort().pop() ?? null

/** The card for these lifts on a date, as Exercise will draw it. */
async function cardOn(p: PlanFacts, date: string, day: WorkoutDay, names: ReadonlySet<string>, reads: CardWeightsReads) {
  const at = weekAt(p, date)
  const layoff = layoffStatus(lastBefore(p, date), date)
  const workout = { ...day, exercises: day.exercises.filter(e => names.has(e.name)) }
  const w = await todaysCardWeights({ ...p, today: date, liveWeek: at.week ?? p.liveWeek, workout, liveWeekPlan: at.days, currentWeek: at.meso ?? p.currentWeek, layoff }, reads)
  const now = date === p.today
  const loads = now ? withEasySteps(w.loads, w.notes, readEasySteps(p.profileId, date)) : w.loads
  const added = now ? { ...w.added, ...readTakenOffers(p.profileId, date) } : w.added
  const rows = new Map(workout.exercises.map(ex => [ex.name, liveRowExercise(ex, { progressedLoads: loads, progressedAddedLoads: added, layoff, profile: p.profile ?? undefined, notes: w.notes }).rowEx]))
  return { rows, notes: w.notes, week: at.meso, layoff }
}

/** Somebody the app holds back on this lift, or cannot say it need not: nothing here asks them for more. */
function heldBack(p: PlanFacts, name: string): boolean {
  const who = lifterContextOf(p.profile)
  if (!who || who.flaggedJoints == null || who.otherInjury || who.pregnant || who.healthKnown === false || who.healthCondition) return true
  return (getExerciseEntry(name)?.loads_joints ?? []).some(j => who.flaggedJoints!.includes(j))
}

/** Pregnant, or a health list that was not read (pregnancy lives there): no best, no block's progress, nothing to beat. */
const mayBePregnant = (p: PlanFacts) => isPregnant(p.profile) || !healthConditionsKnown(p.profile)

const isCompound = (name: string) => /^tier[12]_compound$/.test(getExerciseEntry(name)?.mechanics_tier ?? '')
const slugOf = (name: string) => getExerciseId(name)
const finding = <K extends keyof FactData>(id: K, f: Omit<Finding, 'id' | 'data'> & { data: FactData[K] }): Finding => ({ id, ...f, data: f.data as unknown as Record<string, unknown> })
/** Main lifts first, then the session's own order. */
const mainFirst = (a: Exercise, b: Exercise) => Number(isMainLiftSlot(b)) - Number(isMainLiftSlot(a))

// ---- after a session ----------------------------------------------------------

interface BestSaid { data: FactData['new_best']['best']; state: string }
function bestSaid(name: string, r: BestReading, count?: number): BestSaid {
  const unit = getExerciseEntry(name)?.prescription_type
  const measured = unit === 'time' ? 'seconds' as const : unit === 'distance_load' ? 'metres' as const : 'reps' as const
  if (r.kind === 'reps') return isTimedHold(name) ? { data: { k: 'hold', words: `${r.reps} seconds` }, state: `${r.reps}s` } : { data: { k: 'reps', words: `${r.reps} reps` }, state: `${r.reps}` }
  if (r.kind === 'hold') return { data: { k: 'hold', words: `${r.seconds} seconds` }, state: `${r.seconds}s` }
  if (r.kind === 'added_load') return { data: { k: 'belt', words: `+${r.addedKg}kg`, ...(count ? { count } : {}) }, state: `+${r.addedKg}` }
  const words = kg(name, r.weightKg)
  if (r.kind === 'best_set') return { data: { k: 'set', words, count: r.reps, unit: measured }, state: `${r.weightKg}x${r.reps}` }
  return { data: { k: 'heaviest', words, ...(count ? { count, unit: measured } : {}) }, state: `${r.weightKg}` }
}

/** One ordinary step up on a lift, in what its record counts. */
function ordinaryStep(name: string, metric: SessionPRHit['result']['metric']): number {
  if (metric === 'reps') return getExerciseEntry(name)?.prescription_type === 'time' ? HOLD_STEP_SECONDS : 1
  if (metric === 'added_load') return BODYWEIGHT_ADDED_OFFER_KG
  const entry = getExerciseEntry(name)
  return entry ? plateStepKg(loadingMode(entry)) : 2.5
}

/** How far a record went past the one before it, in ordinary steps; a best the estimate found, by the estimate. */
function stepsBeaten({ exerciseName, result: r }: SessionPRHit): number {
  const by = r.metric === 'reps' ? r.newReps - r.previousReps : r.metric === 'added_load' ? r.newAddedLoadKg - r.previousAddedLoadKg
    : r.type === 'e1rm' ? r.newE1RM - r.previousE1RM : r.newWeight - r.previousWeight
  return by / ordinaryStep(exerciseName, r.metric)
}

/** WHAT THE SESSION JUST FINISHED SHOWS: a last set that fell short, a best, every set at the top, a stuck lift. */
export async function afterFindings(p: PlanFacts, done: FinishedSession, o: { recentSets?: readonly ExerciseSetLog[]; effortGap?: EffortGap | null } = {}, given: CardWeightsReads = REAL): Promise<Finding[]> {
  if (p.quiet || !p.profileId || !p.profile) return []
  const { today, profileId } = p
  const base = { kind: 'after' as const, forDate: today, at: done.finishedAt }
  const out: Finding[] = []
  if (o.effortGap) out.push(finding('easy_ran_hard', { ...base, subject: 'cardio', state: o.effortGap.key, data: { line: o.effortGap.line } }))

  const { reads, failed } = watched(given)
  const logs = progressionSets(done.logs.filter(l => l.date === today), profileId)
  const setsOf = (ex: Exercise) => filterLoggableSets(logs, ex.id ?? getExerciseId(ex.name), ex.name).sort((a, b) => a.set_number - b.set_number)
  const work = (done.workout?.exercises ?? []).filter(e => getExerciseEntry(e.name)?.mechanics_tier !== 'primer' && setsOf(e).length > 0)
  const bests = bestsWorthSaying()
  const seen = await sessionFacts().catch(() => null)
  const best = await bestFact().catch(() => null)
  const stuck = await stuckFindings(p, o.recentSets ?? [], new Set(work.map(e => e.name)), base, given).catch(() => [])
  if (failed() || seen == null) return [...out, ...stuck]
  return [...out, ...seen, ...stuck, ...(best ? [best] : [])]

  /** Did he lift more than his card asked, by the weight the row showed? */
  function pastTheCard({ exerciseName: name, result: r }: SessionPRHit): string | null {
    const ex = done.workout?.exercises.find(e => e.name === name), row = done.rowsShown?.find(e => e.name === name)
    if (!ex || !row || !isMainLiftSlot(ex)) return null
    const top = repRange(row.reps)?.[1] ?? Infinity
    if (r.metric === 'load' && row.suggested_load_kg != null) {
      const asked = Math.max(row.suggested_load_kg, ...(row.per_set_load ?? []).map(s => s.load_kg))
      return r.newWeight > asked ? kg(name, asked) : r.newWeight === asked && r.newReps > top ? '' : null
    }
    if (r.metric === 'added_load') return r.newAddedLoadKg > (row.suggested_added_load_kg ?? 0) ? '' : null
    return r.metric === 'reps' && row.suggested_load_kg == null && r.newReps > top ? '' : null
  }

  /** The bests that are news, main lifts first: past what the card asked, or past the record by more than a step. */
  function bestsWorthSaying(): (SessionPRHit & { asked: string | null })[] {
    if (mayBePregnant(p)) return []
    const main = new Set((done.workout?.exercises ?? []).filter(isMainLiftSlot).map(e => e.name))
    return computeSessionPRs(done.prBaseline, logs.filter(l => !l.is_warmup && (l.drop_index ?? 0) === 0)).filter(h => {
      const ex = done.workout?.exercises.find(e => e.name === h.exerciseName)
      return !repsLookImpossible(h.result.newReps, ex ? repRange(ex.reps)?.[1] : null)
    }).map(h => ({ ...h, asked: pastTheCard(h) })).filter(h => h.asked !== null || stepsBeaten(h) >= NEWS_STEPS)
      .sort((a, b) => Number(main.has(b.exerciseName)) - Number(main.has(a.exerciseName)))
  }

  async function sessionFacts(): Promise<Finding[]> {
    const found: Finding[] = []
    const week = p.currentWeek
    // A deload is light on purpose, a testing week is a search, and a first session back is a restart: none says a lift slipped.
    const back = layoffStatus(lastBefore(p, today), today)
    if (!done.workout || week?.is_deload || week?.isCalibrationWeek || back.band !== 'none') return found
    const ctxOf = cardCtxReader(p)
    const cards = await nextCards({ ...p, workout: done.workout, layoff: NO_LAYOFF }, work.map(e => e.name), reads)
    for (const ex of [...work].sort(mainFirst)) {
      const sets = setsOf(ex)
      if (!repRange(ex.reps) || sets.some(s => (s.unit ?? 'reps') !== 'reps')) continue
      const read = readSessionOn(sets, ctxOf(ex))
      const [low, high] = read.range ?? []
      if (low == null || high == null || read.sets.length < ex.sets || read.sets.some(s => repsLookImpossible(s.reps_completed, high))) continue
      // The lift's own first session, or its first after a gap of its own, is a find-your-weight day: no set of it fell
      // short. Every set at the top of a first one is still true, and its next card answers it.
      const earlier = (await reads.lastSessionSets(profileId!, ex.id ?? getExerciseId(ex.name), today))[0]?.date ?? null
      if (earlier && easesWeights(liftLayoff(NO_LAYOFF, await mainSlotLastDate((id, b) => reads.lastSessionSets(profileId!, id, b), ex.name, earlier, today), today))) continue
      const first = !earlier
      const shown = done.rowsShown?.find(r => r.name === ex.name)
      const last = read.sets[read.sets.length - 1]
      const was = onSet(ex.name, last, shown ?? (ex.suggested_assistance_kg == null ? ex : undefined))
      if (!was) continue
      const card = cards.get(ex.name)
      const next = card ? nextSaid(card.row, card.note, card.week, was, { otherReps: anotherJob(ex, card), nextWeek: isNextWeek(card) }) : null
      const lift = liftSaid(ex.name)
      const kgs = read.sets.map(s => onSet(ex.name, s, shown ?? ex)?.n ?? 0)

      if (!first && isCompound(ex.name) && last.reps_completed <= low - SHORT_BY) {
        const climbs = new Set((ex.per_set_load ?? []).map(s => s.load_kg)).size > 1
        // A last set taken heavier than the rest is a try at the next weight, not a set that fell away.
        const tried = !climbs && kgs.slice(0, -1).some(n => n < kgs[kgs.length - 1])
        const before = read.sets.slice(0, -1)
        const fell = before.length > 0 && kgs.every(n => n === kgs[0]) && before.every(s => s.reps_completed >= low)
        if (!tried) found.push(finding('short_set', { ...base, subject: slugOf(ex.name), state: was.w.words,
          data: { lift, last: last.reps_completed, short: low - last.reps_completed, low, fell, rest: fell ? shortRest(ex, before[before.length - 1], last) : null, next, ...(heldBack(p, ex.name) ? { careful: true } : {}) } }))
      } else if (next && read.sets.length >= 2 && read.sets.every(s => s.reps_completed >= high) && kgs.every(n => n === kgs[0])) {
        // ONCE A FORTNIGHT ABOUT A LIFT, whatever the weight: going up a step each week is the plan, not news each week.
        // An accessory's is a small win (coach-decide.ts: one a week). Where those sets were a best worth saying, one
        // message says both, and the plain one stands behind it for when a best was said this week already.
        const at = { ...base, subject: slugOf(ex.name), state: 'top', ...(isMainLiftSlot(ex) ? {} : { small: true }) }
        // Into the lighter week, only a main lift's is worth a message: the next number is not a reward for an accessory's.
        if (next.lighterWeek && at.small) continue
        const said = { lift, sets: read.sets.length, top: high, ...(read.lowest > high ? { past: true } : {}), next, effortKnown: read.effort != null }
        const hit = bests.find(h => h.exerciseName === ex.name)
        if (hit) {
          const b = bestSaid(ex.name, readingFor(hit.result), hit.result.newReps)
          found.push(finding('all_top', { ...at, data: { ...said, best: { k: b.data.k, words: b.data.words } }, also: [{ point: `${slugOf(ex.name)}/new_best`, state: b.state }] }))
        }
        found.push(finding('all_top', { ...at, data: said }))
      }
    }
    return found
  }

  /** Does the lift next come up in the week straight after this one? */
  function isNextWeek(card: NextCard): boolean { return card.week?.week_number === p.liveWeek + 1 }

  /** Its next card is another job: a new block, or its other day at other reps (100 for sixes on Monday, 80 for twelves on Thursday). */
  function anotherJob(ex: Exercise, card: NextCard): boolean {
    const now = repRange(ex.reps)?.[0], then = repRange(card.slot.reps)?.[0]
    return card.week?.block_number !== p.currentWeek?.block_number || now == null || then == null || Math.abs(then - now) > SAME_REPS
  }

  /** The one best worth saying, main lift first, and only over an earlier record (computeSessionPRs' own rule). */
  async function bestFact(): Promise<Finding | null> {
    const hit = bests[0]
    if (!hit) return null
    const sets = logs.filter(l => !l.is_warmup && (l.drop_index ?? 0) === 0)
    const name = hit.exerciseName
    const said = bestSaid(name, readingFor(hit.result), hit.result.newReps)
    const cards = await nextCards({ ...p, workout: done.workout, layoff: NO_LAYOFF }, [name], reads)
    const card = cards.get(name)
    // What comes next is said against the best set itself, wherever in the session it was.
    const r = hit.result
    const top = sets.find(l => l.exercise_name === name && (r.metric !== 'load' || Number(l.weight_kg) === r.newWeight) && (r.metric !== 'added_load' || Number(l.added_load_kg) === r.newAddedLoadKg))
    const was = top ? onSet(name, top, card?.slot) : null
    // Not on the plan ahead at all (his own workout, the plan's end): the record stands on its own.
    const planned = card != null || (p.mesocycle ?? []).some(w => w.week_number >= p.liveWeek && w.days.some(d => d.exercises.some(e => e.name === name)))
    const next = card && was ? nextSaid(card.row, card.note, card.week, was, { nextWeek: isNextWeek(card) }) : null
    if (planned && !next) return null
    return finding('new_best', { ...base, subject: slugOf(name), state: said.state, data: { lift: liftSaid(name), best: said.data, next, ...(hit.asked ? { asked: hit.asked } : {}), ...(planned ? {} : { own: true }) } })
  }
}

/** The gap the log shows before a set, where it is clearly shorter than the lift's own rest; null where it does not say. */
function shortRest(ex: Exercise, before: ExerciseSetLog, last: ExerciseSetLog): { gap: number; want: number } | null {
  // A pair shares its rest between two lifts, so the gap between one lift's sets says nothing about it.
  if (ex.superset_label || !/\d/.test(ex.rest)) return null
  const want = parseRestSeconds(ex.rest)
  const gap = (Date.parse(last.completed_at ?? '') - Date.parse(before.completed_at ?? '')) / 1000
  if (!(gap >= BELIEVABLE_GAP_SECONDS) || gap > want - REST_UNDER_SECONDS) return null
  return { gap: Math.round(gap / 5) * 5, want }
}

// ---- a stuck lift --------------------------------------------------------------

async function stuckSaid(p: PlanFacts, all: readonly ExerciseSetLog[], given: CardWeightsReads): Promise<{ name: string; said: StuckSaid; state: string }[]> {
  const kind = weekKindOf(p.currentWeek)
  // READ PAST THE DELOAD AND THE TESTING WEEK, as the card does (a lighter week between two flat ones is not progress), and
  // only at the reps asked now: the same weight at a new block's lower reps is another job, not a stall.
  const asked = new Map(p.liveWeekPlan.flatMap(d => d.exercises.map(e => [e.name, repRange(e.reps)?.[0]] as const)))
  const sets = all.filter(s => {
    const at = weekAt(p, s.date), now = asked.get(s.exercise_name)
    if (now == null || weekKindOf(at.meso) !== 'loading') return false
    const slot = at.days.find(d => d.day === dayNameOf(s.date))?.exercises.find(e => e.name === s.exercise_name) ?? at.days.flatMap(d => d.exercises).find(e => e.name === s.exercise_name)
    const then = slot ? repRange(slot.reps)?.[0] : null
    return then != null && Math.abs(then - now) <= SAME_REPS
  })
  if (!p.profileId || kind !== 'loading' || sets.length === 0) return []
  const main = (name: string) => p.liveWeekPlan.some(d => d.exercises.some(e => e.name === name && isMainLiftSlot(e)))
  const input = { sets, today: p.today, weekKind: kind, mainLift: main, lifter: lifterContextOf(p.profile),
    prescribed: prescriptionLookup(date => weekAt(p, date).days) }
  const lastDone = (name: string) => sets.filter(s => s.exercise_name === name && !s.is_warmup).reduce((m, s) => (s.date > m ? s.date : m), '')
  const stalled = stuckLiftReads(input).filter(r => r.stalled && !heldBack(p, r.lift) && daysBetween(lastDone(r.lift), p.today) <= STUCK_LIVE_DAYS)
  if (stalled.length === 0) return []
  const { reads, failed } = watched(given)
  const cards = await nextCards({ ...p, workout: null, layoff: NO_LAYOFF }, stalled.map(r => r.lift), reads)
  if (failed()) return []
  return stalled.flatMap(r => {
    const card = cards.get(r.lift), option = bestOption(r)
    // THE NEXT CARD ALREADY MOVES IT, or is a lighter week: the plan has its answer, so there is nothing to raise.
    if (!card || !option || weekKindOf(card.week) !== 'loading' || card.row.suggested_load_kg !== r.weightKg || card.note?.easyAsk) return []
    // The number that moves it is the one its own card names; one it does not name is not said.
    const goal = card.note?.goalReps ?? null
    const said: StuckSaid = { lift: liftSaid(r.lift), weight: kg(r.lift, r.weightKg), sessions: r.sessions, option, repsTop: goal, easy: r.easyMove,
      ...(option === 'step_down' && r.lighterKg != null ? { lighter: kg(r.lift, r.lighterKg) } : {}) }
    return [{ name: r.lift, said, state: `${r.weightKg}|${option}` }]
  }).sort((a, b) => Number(main(b.name)) - Number(main(a.name)))
}

async function stuckFindings(p: PlanFacts, sets: readonly ExerciseSetLog[], only: ReadonlySet<string> | null, base: { kind: 'after'; forDate: string; at: number } | { kind: 'other' }, given: CardWeightsReads): Promise<Finding[]> {
  if (only && only.size === 0) return []
  return (await stuckSaid(p, sets, given)).filter(s => !only || only.has(s.name))
    .map(s => finding('stuck_lift', { ...base, subject: slugOf(s.name), state: s.state, data: s.said }))
}

// ---- before a session -----------------------------------------------------------

/** The day's main lift, else the lift the week's own row names it by (a day of kit work has none marked). */
const mainOf = (day: WorkoutDay | null | undefined) => (day ? day.exercises.find(e => isMainLiftSlot(e) && getExerciseEntry(e.name)?.mechanics_tier !== 'primer') ?? weekMainLift(day) : null)

/** WHAT IS WORTH KNOWING BEFORE EACH SESSION OF THE WEEK AHEAD: how he comes to it, then the one number to aim for. */
export async function beforeFindings(p: PlanFacts, a: AheadFacts, given: CardWeightsReads = REAL): Promise<Finding[]> {
  if (p.quiet || !p.profileId || !p.profile) return []
  const out: Finding[] = []
  const trained = p.trainedDates.includes(p.today)
  const dates = Array.from({ length: PLAN_AHEAD_DAYS + 1 }, (_, i) => addDays(p.today, i)).filter(d => a.days[d] && !(d === p.today && trained))

  const todays = a.days[p.today]
  if (todays && !trained) {
    const main = mainOf(todays)
    const lift = main ? liftSaid(main.name) : null
    const base = { kind: 'before' as const, forDate: p.today }
    // AND AS AN `other`, for when the evening's heads-up has already gone (coach-decide.ts inTime): still one before.
    const both = (f: Finding) => [f, { ...f, kind: 'other' as const }]
    if (a.sleep) out.push(...both(finding('short_nights', { ...base, subject: 'sleep', state: a.sleep.since, data: { nights: a.sleep.nights, lift } })))
    // A resting heart rate is a medical matter with a health condition, and rises on its own in pregnancy: never raised there.
    const who = lifterContextOf(p.profile)
    if (a.resting && who && !who.pregnant && who.healthKnown !== false && !who.healthCondition) {
      out.push(...both(finding('raised_rhr', { ...base, subject: 'resting-heart-rate', state: a.resting.since, data: { above: a.resting.above, usual: a.resting.usual, mornings: 3, lift } })))
    }
  }

  for (const date of dates) {
    if (weekAt(p, date).meso?.is_deload) continue
    const clash = clashOn(p, a.days, date)
    if (clash) out.push(clash)
  }

  const hard = tooHard(p, a)
  const nextSession = dates[0]
  if (hard && nextSession && weekKindOf(weekAt(p, nextSession).meso) === 'loading') {
    out.push({ ...hard, kind: 'before', forDate: nextSession }, { ...hard, kind: 'other' })
  }

  for (const date of dates) {
    out.push(...await aimFor(p, date, a.days[date]!, given).catch(() => []))
  }
  return out
}

/** A hard class beside heavy legs (the 25 Nov rule; his 20 Dec "by design" same-day classes are the plan, not a clash). */
function clashOn(p: PlanFacts, days: DaysHeld, date: string): Finding | null {
  const activities = p.profile?.concurrent_activities
  const brief = dayBriefOf(days[date], dayNameOf(date), activities)
  if (!brief.heavyLegs || !brief.lift) return null
  const same = brief.hardActivities.find(h => !brief.withHeavyLegsByDesign?.includes(h))
  const activity = same ?? dayBriefOf(null, dayNameOf(addDays(date, -1)), activities).hardActivities[0]
  if (!activity) return null
  const when = same ? 'same_day' as const : 'day_before' as const
  return finding('class_clash', { kind: 'before', forDate: date, subject: slugOf(brief.lift), state: `${activity}|${when}`, data: { activity: activity.slice(0, 40), when, lift: liftSaid(brief.lift) } })
}

/** "Too hard" three times in seven days, else a rough run of sessions: a pattern, never one bad day. */
function tooHard(p: PlanFacts, a: AheadFacts): Omit<Finding, 'kind'> | null {
  const times = tirednessBuilding(progressionSets(a.recentSets, p.profileId), p.today)
  const run = feelRun((a.felt ?? []).filter(x => daysBetween(x.date, p.today) <= 14 && daysBetween(x.date, p.today) >= 0))
  const data: FactData['too_hard'] | null = times != null ? { from: 'lifts', times } : run.needsBackoff ? { from: 'sessions', rough: run.recent.filter(f => f === 'rough').length } : null
  return data ? { id: 'too_hard', subject: 'effort', state: mondayOfDate(p.today), data: data as unknown as Record<string, unknown> } : null
}

/** Points shared by several messages, so the second one to make them stays quiet: a new block, and the lighter week. */
const NEW_BLOCK = 'new-block/begun'
const newBlockOn = (name: string) => `${slugOf(name)}/new_block`
const LIGHTER_WEEK = 'lighter-week/keep_it_easy'

/** The day's main lift: last time's sets, and the number its card asks for. No lift, no last time or no aim: nothing. */
async function aimFor(p: PlanFacts, date: string, day: WorkoutDay, given: CardWeightsReads): Promise<Finding[]> {
  const main = mainOf(day)
  const kind = weekKindOf(weekAt(p, date).meso ?? p.currentWeek)
  if (!main || !repRange(main.reps) || !day.focus || kind === 'testing') return []
  const { reads, failed } = watched(given)
  const card = await cardOn(p, date, day, new Set([main.name]), reads)
  const row = card.rows.get(main.name)
  if (!row || card.layoff.band !== 'none') return []
  const last = await lastTimeAt(p, date, main, reads)
  if (failed() || !last || easesWeights(liftLayoff(NO_LAYOFF, last.date, date))) return []
  // THE HELP AN ASSISTED LIFT HAD IS NOT ON THE LOG, so last time's is not named and today's is compared with nothing.
  const helped = main.suggested_assistance_kg != null
  const was = helped ? onRow(row) : onSet(main.name, last.top, main)
  if (!was) return []
  const note = card.notes[main.name]
  const read = nextSaid(row, note, card.week, was, { newBlock: last.block !== (card.week?.block_number ?? null) && !card.week?.is_deload })
  if (!read) return []
  const next: NextSaid = helped ? { ...read, way: read.w.k === 'body' ? 'up' : 'same' } : read
  const reps = last.sets.map(s => s.reps_completed)
  const carried = last.sets.map(s => onSet(main.name, s, row)?.n)
  const mixed = new Set(carried).size > 1
  // ONE STEP AT A TIME AFTER A SET THAT FELL A LONG WAY: the message after it asked for one more rep, and so does this.
  const end = last.sets[last.sets.length - 1], rest = last.sets.slice(0, -1)
  const far = last.when === 'last' && !next.newBlock && !mixed && rest.length > 0 && end.reps_completed >= 1 && end.reps_completed <= next.low - SHORT_BY && isCompound(main.name)
  const fell = rest.every(s => s.reps_completed >= next.low)
  const want = far && fell ? shortRest(main, rest[rest.length - 1], end)?.want : undefined
  // Reps still to find, where every set at the top is what moves the weight.
  const toGo = next.promise && last.sets.length === row.sets && !mixed ? reps.reduce((n, r) => n + Math.max(0, next.high - r), 0) : 0
  const base = { kind: 'before' as const, forDate: date, subject: slugOf(main.name), state: [next.w.words, reps.join('/'), next.high].join('|') }
  const data = (n: NextSaid): FactData['before_session'] => ({ session: day.focus, lift: liftSaid(main.name), sets: row.sets, last: { when: last.when, w: was.w, reps, ...(mixed ? { top: { words: was.w.words, reps: last.top.reps_completed } } : {}) }, next: n,
    ...(mayBePregnant(p) ? { gentle: true } : {}), ...(far ? { far: { got: end.reps_completed, fell, ...(want != null ? { restWant: want } : {}) } } : {}), ...(toGo > 0 ? { toGo } : {}) })
  // THE LIGHTER WEEK IS SAID ONCE, and so is a new block: a second heads-up in the block goes without the news of it, and
  // a lift the block's own message named has had its number said.
  if (next.lighterWeek) return [finding('before_session', { ...base, data: data(next), also: [{ point: LIGHTER_WEEK, state: `week-${card.week?.week_number}` }] })]
  if (next.newBlock) {
    const on = { point: newBlockOn(main.name), state: `block-${card.week?.block_number}` }
    return [finding('before_session', { ...base, data: data(next), also: [on, { point: NEW_BLOCK, state: on.state }] }), finding('before_session', { ...base, data: data({ ...next, blockSaid: true }), also: [on] })]
  }
  return [finding('before_session', { ...base, data: data(next) })]
}

/** The session the aim is read against: the last one, past a deload (said so) and past the lift's other day at other reps. */
async function lastTimeAt(p: PlanFacts, date: string, ex: Exercise, reads: CardWeightsReads): Promise<{ date: string; sets: ExerciseSetLog[]; top: ExerciseSetLog; when: FactData['before_session']['last']['when']; block: number | null } | null> {
  const at = weekAt(p, date)
  const ctx = cardCtxReader({ ...p, today: date, liveWeekPlan: at.days })(ex)
  let before = date, when: FactData['before_session']['last']['when'] = 'last'
  for (let i = 0; i < 6; i++) {
    // The card's own "last time": a workout of his own counts only where the card counts it.
    const rows = (await planSessionSets(b => reads.lastSessionSets(p.profileId!, ex.id ?? getExerciseId(ex.name), b), before, ctx.offPlan, repRange(ex.reps)?.[0], { prescribedSets: ex.sets, name: ex.name })).filter(s => !s.is_warmup && (s.drop_index ?? 0) === 0)
    const on = rows[0]?.date
    if (!on) return null
    const slot = ctx.planOn?.(on)
    if (slot?.kind === 'deload') { before = on; when = 'before_deload'; continue }
    if (slot?.otherDay) { before = on; when = when === 'last' ? 'these_reps' : when; continue }
    const sets = progressionSets(rows, p.profileId).sort((a, b) => a.set_number - b.set_number).slice(0, slot?.sets ?? rows.length)
    if (sets.length === 0 || sets.some(s => (s.unit ?? 'reps') !== 'reps')) return null
    const weight = (s: ExerciseSetLog) => (s.added_load_kg ?? 0) || (s.is_bodyweight ? 0 : Number(s.weight_kg))
    const top = sets.reduce((b, s) => (weight(s) > weight(b) || (weight(s) === weight(b) && s.reps_completed > b.reps_completed) ? s : b))
    return { date: on, sets, top, when: slot?.kind === 'testing' ? 'testing' : when, block: slot?.block ?? null }
  }
  return null
}

// ---- everything else -------------------------------------------------------------

/** THE WEEK, A BLOCK, A STUCK LIFT, LOW PROTEIN, A SESSION NOT LOGGED: at most three of these reach him in seven days. */
export async function otherFindings(p: PlanFacts, o: OtherFacts, given: CardWeightsReads = REAL): Promise<Finding[]> {
  if (p.quiet || !p.profileId || !p.profile) return []
  const out: Finding[] = []
  for (const date of [p.today, addDays(p.today, -1)]) {
    const day = o.days[date]
    if (day && !p.trainedDates.includes(date)) out.push(notLoggedFinding(date, day.focus || null))
  }
  const stuck = await stuckSaid(p, o.recentSets, given).catch(() => [])
  out.push(...stuck.map(s => finding('stuck_lift', { kind: 'other', subject: slugOf(s.name), state: s.state, data: s.said })))
  out.push(...await weekFindings(p, o, stuck, given).catch(() => []))
  const block = await blockFinding(p, o, given).catch(() => null)
  if (block) out.push(block)
  const low = !o.foodQuiet && o.proteinTargetG ? lowProtein(o.eaten ?? null, p.today, o.proteinTargetG) : null
  // Three days in the last week, the newest of them now: three from last month are not what is happening.
  const logged = Object.entries(o.eaten ?? {}).filter(([d, v]) => d < p.today && v.meals > 0).map(([d]) => d).sort().slice(-3)
  if (low && logged.length === 3 && daysBetween(logged[2], p.today) <= 2 && daysBetween(logged[0], p.today) <= 7) {
    out.push(finding('protein_low', { kind: 'other', subject: 'protein', state: mondayOfDate(p.today), data: hasSnackSlot(p.profile) ? {} : { noSnack: true } }))
  }
  return out
}

/** The Saturday week: what was done, a best, and one lift to go after (so nobody the app holds back is sent one). Each choice is offered, so one already said is passed. */
async function weekFindings(p: PlanFacts, o: OtherFacts, stuck: Awaited<ReturnType<typeof stuckSaid>>, given: CardWeightsReads): Promise<Finding[]> {
  const monday = mondayOfDate(p.today)
  const day = daysBetween(monday, p.today)
  // Worked out from Wednesday to Saturday: sent ahead for the Saturday, never about a week that has hardly begun.
  if (!o.week || o.week.planned < 1 || day < 2 || day > 5) return []
  const onPlan = weekIsOnPlan(o.week.done, o.week.planned)
  // By the same rule as after a session: a record the plan's own step made is not news, and one with nothing to compare is not known.
  const news = (b: RecentPR) => b.previous != null && b.setReps == null && (b.value - b.previous) / ordinaryStep(b.exerciseName, b.metric) >= NEWS_STEPS
  const bests = (o.recentBests ?? []).filter(b => b.date >= monday && b.date <= p.today && b.value > 0 && news(b)).slice(0, 1).map(b => {
    const s = bestSaid(b.exerciseName, bestReadingOf(b.metric, b.value, b.setReps, b.hold))
    return { said: { on: liftSaid(b.exerciseName).on, words: s.data.words, ...(s.data.count ? { count: s.data.count, unit: s.data.unit } : {}) }, also: { point: `${slugOf(b.exerciseName)}/new_best`, state: s.state } }
  })
  const near = await nearlyThere(p, o.days, given)
  const acts: { act: FactData['week']['act']; also: { point: string; state: string } }[] = [
    ...stuck.slice(0, 1).map(s => ({ act: { k: 'stuck' as const, stuck: s.said }, also: { point: `${slugOf(s.name)}/stuck_lift`, state: s.state } })),
    ...(near ? [near] : []),
  ]
  const leads = [...bests.map(b => [b]), ...(onPlan ? [[]] : [])]
  return leads.flatMap(lead => acts.map(a => finding('week', { kind: 'other', subject: 'week', state: monday, also: [...lead.map(b => b.also), a.also],
    data: { monday, done: o.week!.done, planned: o.week!.planned, onPlan, bests: lead.map(b => b.said), act: a.act } })))
}

/** The lift a few reps from its next weight, by its own card. Never a session's main lift: that has its own message. */
async function nearlyThere(p: PlanFacts, days: DaysHeld, given: CardWeightsReads): Promise<{ act: FactData['week']['act']; also: { point: string; state: string } } | null> {
  const mains = new Set(p.liveWeekPlan.map(d => mainOf(d)?.name))
  let best: { name: string; gap: number; goal: number } | null = null
  const looked = new Set<string>()
  for (let i = 1; i <= PLAN_AHEAD_DAYS; i++) {
    const date = addDays(p.today, i), day = days[date]
    if (!day || weekKindOf(weekAt(p, date).meso) !== 'loading') continue
    const names = new Set(day.exercises.filter(e => !mains.has(e.name) && !looked.has(e.name) && e.suggested_load_kg != null && repRange(e.reps) && getExerciseEntry(e.name)?.mechanics_tier !== 'primer' && !heldBack(p, e.name)).map(e => e.name))
    names.forEach(n => looked.add(n))
    if (names.size === 0) continue
    const { reads, failed } = watched(given)
    const card = await cardOn(p, date, day, names, reads)
    for (const name of names) {
      const goal = card.notes[name]?.goalReps, row = card.rows.get(name)
      if (goal == null || card.notes[name]?.holding || row?.suggested_load_kg == null) continue
      const ex = day.exercises.find(e => e.name === name)!
      const last = (await reads.lastSessionSets(p.profileId!, ex.id ?? getExerciseId(name), date)).filter(s => !s.is_warmup && (s.drop_index ?? 0) === 0)
      if (last.length < row.sets || last.some(s => Number(s.weight_kg) !== row.suggested_load_kg)) continue
      const gap = last.slice(0, row.sets).reduce((n, s) => n + Math.max(0, goal - s.reps_completed), 0)
      if (gap >= 1 && gap <= NEARLY_THERE_REPS && (!best || gap < best.gap)) best = { name, gap, goal }
    }
    if (failed()) return null
  }
  return best && { act: { k: 'near', lift: liftSaid(best.name), reps: best.gap, goal: best.goal }, also: { point: `${slugOf(best.name)}/nearly_there`, state: `${best.goal}` } }
}

/** A block just done: the main lift that moved most over its loading weeks, and where the new one starts it. */
async function blockFinding(p: PlanFacts, o: OtherFacts, given: CardWeightsReads): Promise<Finding | null> {
  if (!o.history || !p.mesocycle || !p.planCreatedAt || mayBePregnant(p)) return null
  const from = Array.from({ length: BLOCK_NEWS_DAYS + BLOCK_AHEAD_DAYS + 1 }, (_, i) => addDays(p.today, i - BLOCK_NEWS_DAYS)).find(d => {
    const now = weekAt(p, d).meso?.block_number, was = weekAt(p, addDays(d, -1)).meso?.block_number
    return now != null && was != null && now > was
  })
  if (!from) return null
  const old = weekAt(p, addDays(from, -1)).meso!.block_number!
  const inOld = p.mesocycle.filter(w => w.block_number === old && !w.is_deload && !w.isCalibrationWeek)
  const names = [...new Set(inOld.flatMap(w => w.days.flatMap(d => d.exercises.filter(isMainLiftSlot).map(e => e.name))))]
  const moved: { name: string; was: ReturnType<typeof toProgressPoint>; now: ReturnType<typeof toProgressPoint>; share: number }[] = []
  for (const name of names) {
    const all = await o.history(name)
    // Already trained in the new block: where it starts is no longer news.
    if (all.some(s => s.date >= from)) continue
    const points = onLoadingWeeks(all, p.mesocycle, p.planCreatedAt, old).map(toProgressPoint).filter(x => x.topSetWeightKg > 0 && x.repsAtTopSet > 0).sort((a, b) => a.date.localeCompare(b.date))
    const was = points[0], now = points[points.length - 1]
    if (points.length < 2 || !improved(was, now)) continue
    const est = (x: typeof was) => x.topSetWeightKg * (1 + x.repsAtTopSet / 30)
    // More weight for so many fewer reps that he is no stronger is a different set, not progress.
    if (est(now) > est(was)) moved.push({ name, was, now, share: est(now) / est(was) })
  }
  moved.sort((a, b) => b.share - a.share)
  const { reads, failed } = watched(given)
  // The lift itself, or the close variation the new block hands its day to (exercise-plan.ts, by level).
  const days = (w: MesocycleWeek | undefined) => (w?.days ?? [])
  const dayOf = (name: string) => days(inOld[inOld.length - 1]).find(d => d.exercises.some(e => e.name === name && isMainLiftSlot(e)))?.day
  const opens = p.mesocycle.find(w => w.block_number === old + 1)
  const nextOf = (name: string) => (days(opens).some(d => d.exercises.some(e => e.name === name)) ? name : days(opens).find(d => d.day === dayOf(name))?.exercises.find(isMainLiftSlot)?.name ?? name)
  const cards = await nextCards({ ...p, today: addDays(from, -1), workout: null, layoff: NO_LAYOFF }, moved.map(m => nextOf(m.name)), reads)
  if (failed()) return null
  for (const m of moved) {
    const name = nextOf(m.name), card = cards.get(name), r = card ? repRange(card.row.reps) : null
    if (!card || !r || card.row.suggested_load_kg == null || card.week?.block_number !== old + 1 || card.week?.is_deload) continue
    // A LIGHTER START FOR NO MORE REPS (his card eases a lift that has been away) does not follow from "it went up".
    if (name === m.name && card.row.suggested_load_kg < m.now.topSetWeightKg && r[0] <= m.now.repsAtTopSet) continue
    const begun = `block-${old + 1}`
    return finding('block_done', { kind: 'other', subject: slugOf(m.name), state: `block-${old}`, also: [{ point: newBlockOn(name), state: begun }, { point: NEW_BLOCK, state: begun }], data: { from, until: addDays(from, BLOCK_NEWS_DAYS), lift: liftSaid(m.name),
      was: { words: kg(m.name, m.was.topSetWeightKg), reps: m.was.repsAtTopSet }, now: { words: kg(m.name, m.now.topSetWeightKg), reps: m.now.repsAtTopSet },
      next: { ...(name === m.name ? {} : { lift: liftSaid(name) }), words: kg(name, card.row.suggested_load_kg), low: r[0], high: r[1], ...(card.slot.calibration_ramp ? { about: true } : {}) } } })
  }
  return null
}
