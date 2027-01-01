// ---------------------------------------------------------------------------
// ONE PLAN IN HAND, AND ONE QUEUE FOR EVERY WRITE TO IT (28 Dec 2026, the third review; the lead's ruling: no row merging). His edits, the coach's
// cards and the app's own start-up checks all write whole weeks, each worked out from a copy of the plan. Two at once, and the later one to land wins
// whatever it was worked out from: his swap gone from storage while the screen shows it, or half of each.
//
//   - THE PLAN IN HAND is the newest version this phone holds. The screen draws it, and nothing else.
//   - A WRITE says what it was worked out FROM. If a day it would change has changed since, it is refused before anything is touched (PlanMoved) and
//     worked out again on the plan in hand (onLatestPlan for his, writeForApp for the app's), three times at most. Whole days go in, or none.
//   - THE APP'S WRITE IS FOR THE PERSON AS THEY ARE NOW (1 Jan 2027). App says who that is (holdPerson). Each try is handed the newest profile, and
//     a write worked out before a health answer, a due date, an injury, an ease-off or today's first set changed is refused like one worked out on an
//     old plan. A red flag or a GP hold that begins meanwhile ends it.
//   - ONE SAVE AT A TIME, in one request, so it lands whole or not at all. His go ahead of the app's that are waiting. What is sent is the plan as
//     that change left it: an edit still waiting behind it is not in it, so if that one is refused it is not in storage either.
//   - A SAVE THAT FAILS puts its days back in hand. Where he has already changed one of them again, the later save takes them all.
//
// Nothing here knows the database: `connectPlanStore` is handed the send (mesocycle-persistence.ts). A plan nobody holds (a test page, a script) is
// written as it is given, one save at a time.
// ---------------------------------------------------------------------------
import { canonical } from './canonical'
import { gpHoldState } from './gp-hold'
import type { MesocycleWeek, UserProfile, WorkoutDay } from './types'

type Plan = MesocycleWeek[]
/** The plan moved under a write while it was worked out: nothing was touched. */
export class PlanMoved extends Error { constructor() { super('The plan changed while this was worked out'); this.name = 'PlanMoved' } }

const same = (a: unknown, b: unknown) => a === b || canonical(a) === canonical(b)
const weekOf = (plan: readonly MesocycleWeek[], n: number) => plan.find(w => w.week_number === n)
const dayOf = (w: MesocycleWeek | undefined, day: string) => w?.days.find(d => d.day === day)
const WHOLE = '*'

/** One thing a write changes: a day, a field of a week, or a whole week put in or taken out (`key` '*'). */
interface Change { week: number; key: string; day: boolean; was: unknown; to: unknown }
function changesOf(from: readonly MesocycleWeek[], next: readonly MesocycleWeek[]): Change[] {
  const out: Change[] = []
  for (const n of new Set([...from, ...next].map(w => w.week_number))) {
    const a = weekOf(from, n), b = weekOf(next, n)
    if (a === b) continue
    if (!a || !b || a.days.length !== b.days.length || a.days.some((d, i) => d.day !== b.days[i].day)) { out.push({ week: n, key: WHOLE, day: false, was: a, to: b }); continue }
    for (const d of b.days) { const was = dayOf(a, d.day); if (!same(was, d)) out.push({ week: n, key: d.day, day: true, was, to: d }) }
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<keyof MesocycleWeek>) if (k !== 'days' && !same(a[k], b[k])) out.push({ week: n, key: k, day: false, was: a[k], to: b[k] })
  }
  return out
}
const valueOf = (plan: readonly MesocycleWeek[], c: Change): unknown => {
  const w = weekOf(plan, c.week)
  return c.key === WHOLE ? w : c.day ? dayOf(w, c.key) : w?.[c.key as keyof MesocycleWeek]
}
/** The plan with these put in; a week none of them is in stays the same object. */
function withChanges(plan: Plan, changes: readonly Change[], side: 'to' | 'was'): Plan {
  let out = plan
  for (const n of new Set(changes.map(c => c.week))) {
    const mine = changes.filter(c => c.week === n), whole = mine.find(c => c.key === WHOLE)
    if (whole) {
      const week = whole[side] as MesocycleWeek | undefined
      out = [...out.filter(w => w.week_number !== n), ...(week ? [week] : [])].sort((a, b) => a.week_number - b.week_number)
      continue
    }
    out = out.map(w => {
      if (w.week_number !== n) return w
      const next = { ...w, days: w.days.map(d => { const c = mine.find(x => x.day && x.key === d.day); return c ? c[side] as WorkoutDay : d }) } as MesocycleWeek
      for (const c of mine) if (!c.day) { if (c[side] === undefined) delete (next as unknown as Record<string, unknown>)[c.key]; else (next as unknown as Record<string, unknown>)[c.key] = c[side] }
      return next
    })
  }
  return out
}

/** An Undo: what a write changed, put back wherever it is still as that write left it. */
export function takeBack(now: Plan, before: readonly MesocycleWeek[], left: readonly MesocycleWeek[]): Plan {
  return withChanges(now, changesOf(before, left).filter(c => same(valueOf(now, c), c.to)), 'was')
}

// ------------------------------------------------------------------ the plan in hand
interface Hand { plan: Plan; made: number }
const hands = new Map<string, Hand>(), listeners = new Map<string, Set<(plan: Plan) => void>>()
/** When a week was last changed here, on the clock that elapses: a read that began before then does not hold it. */
const touched = new Map<string, number>()
let made = 0
const tell = (id: string) => { const h = hands.get(id); if (h) for (const l of [...(listeners.get(id) ?? [])]) l(h.plan) }

/** The newest version of this person's plan on this phone, or `otherwise` when none is held. */
export const planInHand = (id: string | null | undefined, otherwise: Plan): Plan => (id ? hands.get(id)?.plan : undefined) ?? otherwise
/** The plan in hand, or undefined. */
export const heldPlan = (id: string): Plan | undefined => hands.get(id)?.plan
/** App draws what this says, and nothing else says it. Told at once when a plan is already held. */
export function onPlanInHand(id: string, listener: (plan: Plan) => void): () => void {
  const all = listeners.get(id) ?? new Set()
  listeners.set(id, all.add(listener))
  const h = hands.get(id)
  if (h) listener(h.plan)
  return () => { all.delete(listener) }
}
/** Weeks in hand that storage does not have as they are (walks drawn over a stored lifting week while he waits for a GP): the next save takes them. */
const unstored = new Map<string, Set<number>>()
/** A plan read or made: it is the one in hand from now on. `isNew`: it takes another's place, so whatever the app was working out for the old one goes.
 *  `asRead`: the weeks as storage holds them, where the plan is not those. */
export function holdPlan(id: string, plan: Plan, isNew = false, asRead: readonly MesocycleWeek[] = plan): void {
  unstored.set(id, new Set(plan.filter(w => !same(weekOf(asRead, w.week_number), w)).map(w => w.week_number)))
  // THE FIRST PLAN OF A VISIT MAY BE OLDER THAN HIS LAST EDIT (the phone's own copy is written a moment after it): what he changed with no signal
  // goes on top, so the screen shows it and nothing is ever sent without it.
  const kept = isNew || hands.has(id) ? [] : send?.onPhone(id) ?? []
  if (kept.length > 0) { plan = withWeeks(plan, kept); for (const w of kept) owe(id, w.week_number) }
  hands.set(id, { plan, made: isNew || !hands.has(id) ? ++made : hands.get(id)!.made })
  tell(id)
}
export const forgetPlan = (id: string): void => { hands.delete(id); owed.delete(id); unstored.delete(id) }
const withWeeks = (plan: Plan, weeks: readonly MesocycleWeek[]): Plan => plan.map(w => weekOf(weeks, w.week_number) ?? w)
/** A read of the stored plan that began at `readFrom`, with what changed here since: what is waiting to be saved, or landed after it began. */
export function withNewer(id: string, read: Plan, readFrom: number): Plan {
  const h = hands.get(id)
  if (!h) return read
  const waiting = new Set((queues.get(id) ?? []).flatMap(j => j.weeks))
  return read.map(w => (waiting.has(w.week_number) || (touched.get(`${id}|${w.week_number}`) ?? -1) >= readFrom ? weekOf(h.plan, w.week_number) ?? w : w))
}

// ------------------------------------------------------------------ who it is for
/** `pool`: the profile with what is temporarily eased off laid over it. */
export interface Person { profile: UserProfile; pool: UserProfile; exclusions: string[] }
/** What a caller had when it asked: used only where App holds nobody (a test page, the first moment of an open). */
export type Asked = Pick<Person, 'profile'> & Partial<Person>
const people = new Map<string, { who: Person; print: string; no: number }>()
/** App says this whenever his profile, an ease-off or a ban changes, before anything else can run on the old one. */
export function holdPerson(id: string, who: Person): void {
  const print = canonical(who), was = people.get(id)
  people.set(id, { who, print, no: was ? was.no + (was.print === print ? 0 : 1) : 1 })
}
const personNow = (id: string, asked: Asked): Person => people.get(id)?.who ?? { pool: asked.profile, exclusions: [], ...asked }
/** What ends a write of the app's rather than having it worked out again. */
const halts = (id: string, profile: UserProfile) => `${gpHoldState(profile) === 'held'}|${send?.redFlag?.(id) ?? ''}`
/** Everything but the plan that an app write rests on, as a print. */
const standing = (id: string): string => { const p = people.get(id); return `${p?.no ?? 0}|${send?.today?.(id) ?? ''}|${p ? halts(id, p.who.profile) : ''}` }
/** How things stood when a write began to be worked out, by the plan it was handed. */
const stood = new WeakMap<object, string>()

// ------------------------------------------------------------------ the queue
export interface PlanSend {
  /** These weeks in one request, whole or not at all. `dropAfter`: weeks past this one are taken out. */
  weeks: (id: string, weeks: MesocycleWeek[], o: { createdAt?: string; dropAfter?: number; waitMs: number }) => Promise<void>
  /** Kept on the phone until it has landed; `keep` before the first try, `kept` when there is no signal. */
  keep: (id: string, weeks: MesocycleWeek[]) => void
  kept: (id: string, weeks: MesocycleWeek[]) => void
  drop: (id: string, weeks: number[]) => void
  /** The weeks on the phone that no save of this visit is carrying. */
  waiting: (id: string) => number[]
  /** Every week of his kept there, as he left it. */
  onPhone: (id: string) => MesocycleWeek[]
  /** What he has logged today and which session today is, and when a red flag was last raised, as prints. */
  today?: (id: string) => string
  redFlag?: (id: string) => string
  /** No answer, so it may or may not have landed (against a plain refusal). */
  unsure: (error: unknown) => boolean
}
let send: PlanSend | null = null
export const connectPlanStore = (s: PlanSend): void => { send = s }

interface Job {
  who: 'his' | 'app'
  weeks: number[]
  /** Run at its turn. */
  run: () => Promise<void>
}
const queues = new Map<string, Job[]>(), busy = new Set<string>()
/** How long one save may take: short enough that his next tap is not held behind the app's. */
export const SAVE_WAIT_MS = 6000

function enqueue(id: string, job: Job): void {
  const q = queues.get(id) ?? []
  queues.set(id, q)
  const firstApp = q.findIndex((j, i) => j.who === 'app' && !(i === 0 && busy.has(id)))
  if (job.who === 'his' && firstApp >= 0) q.splice(firstApp, 0, job); else q.push(job)
  void turn(id)
}
async function turn(id: string): Promise<void> {
  if (busy.has(id)) return
  busy.add(id)
  const q = queues.get(id)!
  while (q.length > 0) { try { await q[0].run() } catch (e) { console.error('[plan] a save stopped:', e) } q.shift() }
  busy.delete(id)
}
/** Everything asked for so far has landed or been given up. */
export const planSettled = async (id: string): Promise<void> => { while ((queues.get(id) ?? []).length > 0) await new Promise(r => setTimeout(r, 10)) }

export interface SaveOptions {
  who?: 'his' | 'app'
  /** With no signal, kept on the phone and sent later (his own edits on a screen). */
  keepOffline?: boolean
  createdAt?: string
}
type Landing = Job & { changes: Change[]; o: SaveOptions; inHand: boolean; /** It took on a save that had no answer. */ owesAnswer?: boolean; settled: Promise<'saved' | 'kept' | 'failed'>; done: (r: 'saved' | 'kept') => void; fail: (e: unknown) => void }
/** Bases a write was refused for: whoever worked it out does it again (onLatestPlan). */
const refused = new WeakSet<object>()

/**
 * ONE WRITE. `from`: the plan it was worked out from; `next`: that plan as it should be. Drawn at once when it is his, at its turn when it is the
 * app's. Throws PlanMoved when a day it changes is not as it was in `from` (nothing touched), and the store's own error when it did not save (put back).
 */
export function savePlan(id: string, from: Plan, next: Plan, o: SaveOptions = {}): Promise<'saved' | 'kept'> {
  const changes = changesOf(from, next), weeks = [...new Set([...changes.map(c => c.week), ...(unstored.get(id) ?? [])])]
  if (weeks.length === 0) return asTheyLand(id, from)
  const his = o.who !== 'app', wasHeld = hands.has(id), held = () => wasHeld && hands.has(id)
  const put = (): boolean => {
    const plan = planInHand(id, from)
    if (changes.some(c => !same(valueOf(plan, c), c.was)) || (!his && stood.has(from) && stood.get(from) !== standing(id))) { refused.add(from); return false }
    if (held()) { hands.get(id)!.plan = withChanges(plan, changes, 'to'); touch(id, weeks); tell(id) }
    return true
  }
  if (his && !put()) return Promise.reject(new PlanMoved())
  const born = hands.get(id)?.made
  if (his && o.keepOffline) { for (const n of send?.waiting(id) ?? []) owe(id, n); send?.keep(id, weeksIn(planInHand(id, next), weeks)) }
  let done!: Landing['done'], fail!: Landing['fail'], answer!: Landing['done']
  const settled = new Promise<'saved' | 'kept'>((yes, no) => { done = yes; fail = no })
  // HE IS ANSWERED IN SIX SECONDS, whoever is ahead of him in the queue: his edit is on the phone, and goes when its turn comes.
  const soon = his && o.keepOffline ? setTimeout(() => { for (const n of job.weeks) owe(id, n); send?.kept(id, weeksIn(planInHand(id, next), job.weeks)); answer('kept') }, SAVE_WAIT_MS) : undefined
  const landing = new Promise<'saved' | 'kept'>((yes, no) => { answer = yes; settled.then(yes, no).finally(() => clearTimeout(soon)) })
  const job: Landing = { who: his ? 'his' : 'app', weeks, changes, o, done, fail, inHand: his, settled: settled.catch(() => 'failed' as const), run: async () => {
    // (Another plan has taken this one's place since: what was worked out for the old one is not written into it.)
    if (born !== undefined && hands.get(id)?.made !== born) { if (his) job.done('saved'); else job.fail(new PlanMoved()); return }
    if (!his && !put()) { job.fail(new PlanMoved()); return }
    job.inHand = true
    const plan = held() ? asOf(id, job) : next, sending = weeksIn(plan, job.weeks), last = Math.max(...plan.map(w => w.week_number))
    try {
      await send!.weeks(id, sending, { createdAt: o.createdAt, dropAfter: job.weeks.some(n => n > last) ? last : undefined, waitMs: SAVE_WAIT_MS })
      touch(id, job.weeks)
      landedOn(id, job, job.weeks)
      job.done('saved')
    } catch (error) {
      const unsure = send!.unsure(error)
      if (o.keepOffline && unsure) { for (const n of job.weeks) owe(id, n); send!.kept(id, weeksIn(planInHand(id, next), job.weeks)); job.done('kept'); return }
      // HE HAS CHANGED ONE OF THESE DAYS AGAIN SINCE: the save that is waiting takes this one with it, and says how both went.
      const over = held() ? laterFor(id, job).find(j => j.who === 'his' && j.changes.some(c => job.changes.some(x => x.week === c.week && (x.key === c.key || x.key === WHOLE || c.key === WHOLE)))) : undefined
      if (over) {
        over.weeks = [...new Set([...over.weeks, ...job.weeks])]; over.owesAnswer ||= unsure || job.owesAnswer
        const { done: was, fail: wasFail } = over
        over.done = r => { was(r); job.done(r) }; over.fail = e => { wasFail(e); job.fail(e) }
        over.changes = [...job.changes.filter(c => !over.changes.some(x => x.week === c.week && x.key === c.key)), ...over.changes.map(c => { const mine = job.changes.find(x => x.week === c.week && x.key === c.key); return mine ? { ...c, was: mine.was } : c })]
        return
      }
      if (held()) {
        const now = hands.get(id)!.plan
        hands.get(id)!.plan = withChanges(now, job.changes.filter(c => same(valueOf(now, c), c.to)), 'was')
        touch(id, job.weeks); tell(id)
      }
      // WHAT THE PHONE KEEPS IS THE PLAN AS IT NOW IS: an edit of his on one of these weeks that has not landed stays there, without this one.
      const phone = new Set([...(owed.get(id) ?? []), ...send!.waiting(id)]), mine = laterFor(id, job).filter(j => j.o.keepOffline).flatMap(j => j.weeks), now = planInHand(id, from)
      send!.drop(id, job.weeks)
      send!.keep(id, weeksIn(now, job.weeks.filter(n => mine.includes(n))))
      send!.kept(id, weeksIn(now, job.weeks.filter(n => phone.has(n) && !mine.includes(n))))
      // No answer is not a no: it may have landed after all, so storage is told what the plan is.
      if ((unsure || job.owesAnswer) && held()) sendAgain(id, job.weeks, born)
      job.fail(error)
    }
  } }
  enqueue(id, job)
  return landing
}
/** What is in hand for these weeks, sent again at the queue's end until it lands, three times at most; his next tap goes ahead of each. */
function sendAgain(id: string, weeks: number[], born: number | undefined, n = 1): void {
  const job: Job = { who: 'app', weeks, run: async () => {
    if (hands.get(id)?.made !== born) return
    try { await send!.weeks(id, weeksIn(asOf(id, job), weeks), { waitMs: SAVE_WAIT_MS }) } catch { if (n < TRIES) sendAgain(id, weeks, born, n + 1) }
  } }
  enqueue(id, job)
}
/** A write with nothing of its own to change rests on what is in hand, some of it still on its way: it has landed when that has. */
async function asTheyLand(id: string, from: Plan): Promise<'saved' | 'kept'> {
  const went = await Promise.all((queues.get(id) ?? []).flatMap(j => ('settled' in j && (j as Landing).inHand ? [(j as Landing).settled] : [])))
  if (went.includes('failed')) { refused.add(from); throw new PlanMoved() }
  return went.includes('kept') ? 'kept' : 'saved'
}
/** The plan in hand without what is still waiting behind this job. */
const asOf = (id: string, job: Job): Plan => laterFor(id, job).reverse().reduce((p, j) => withChanges(p, j.changes, 'was'), hands.get(id)!.plan)
/** Weeks of his kept on the phone that have not landed. */
const owed = new Map<string, Set<number>>()
const owe = (id: string, n: number) => owed.set(id, (owed.get(id) ?? new Set()).add(n))
/** These weeks are in storage: the phone's copy goes, but for a week he has changed again since and that is to be kept there. */
function landedOn(id: string, job: Job, weeks: readonly number[]): void {
  const gone = weeks.filter(n => !laterFor(id, job).some(j => j.o.keepOffline && j.weeks.includes(n)))
  for (const n of gone) owed.get(id)?.delete(n)
  for (const n of weeks) unstored.get(id)?.delete(n)
  send!.drop(id, gone)
}
const weeksIn = (plan: Plan, weeks: readonly number[]) => plan.filter(w => weeks.includes(w.week_number))
const touch = (id: string, weeks: readonly number[]) => { for (const n of weeks) touched.set(`${id}|${n}`, Date.now()) }
/** His that are drawn and wait behind this one, in the order he made them. */
const laterFor = (id: string, job: Job) => (queues.get(id) ?? []).filter((j): j is Landing => j !== job && 'changes' in j && j.who === 'his')

/** Weeks kept on the phone, on their way at last: the plan in hand holds them already, so its version goes. */
export const sendWeeks = (id: string, weeks: MesocycleWeek[]): Promise<void> => new Promise((done, fail) => {
  const job: Job = { who: 'his', weeks: weeks.map(w => w.week_number), run: async () => {
    // (Sent since, or on its way with a later change: nothing to do. Kept by another window: the plan in hand takes it first.)
    const still = send!.waiting(id), numbers = job.weeks.filter(n => still.includes(n)), unseen = weeks.filter(w => numbers.includes(w.week_number) && !owed.get(id)?.has(w.week_number))
    if (numbers.length === 0) { done(); return }
    if (hands.has(id) && unseen.length > 0) { hands.get(id)!.plan = withWeeks(hands.get(id)!.plan, unseen); tell(id) }
    const sending = weeksIn(hands.has(id) ? asOf(id, job) : weeks, numbers)
    try { await send!.weeks(id, sending, { waitMs: SAVE_WAIT_MS }); touch(id, numbers); landedOn(id, job, numbers); done() } catch (e) { if (!send!.unsure(e)) for (const n of numbers) owed.get(id)?.delete(n); fail(e) }
  } }
  enqueue(id, job)
})

/** A plan that takes another's place (a new one, or started again): stored whole, then it is the one in hand. */
export function replacePlan(id: string, plan: Plan, createdAt: string): Promise<void> {
  return new Promise((done, fail) => enqueue(id, { who: 'his', weeks: plan.map(w => w.week_number), run: async () => {
    try {
      await send!.weeks(id, plan, { createdAt, dropAfter: Math.max(...plan.map(w => w.week_number)), waitMs: 5 * SAVE_WAIT_MS })
      send!.drop(id, plan.map(w => w.week_number)); owed.delete(id); unstored.delete(id)
      touch(id, plan.map(w => w.week_number))
      if (hands.has(id)) holdPlan(id, plan, true)
      done()
    } catch (e) { fail(e) }
  } }))
}

/** How often a write is worked out before it is given up. */
const TRIES = 3
/**
 * HIS EDIT, WORKED OUT ON THE PLAN IN HAND, and again on the newer one if that moved meanwhile. `run` does the whole edit and its save with the plan
 * it is given (it may answer with a sentence instead of throwing); it must be safe to run again, because nothing of it was saved.
 */
export async function onLatestPlan<T>(id: string | null | undefined, given: Plan, run: (plan: Plan) => Promise<T>): Promise<T> {
  for (let n = 1; ; n++) {
    const plan = [...planInHand(id, given)]
    if (id) stood.set(plan, standing(id))
    try {
      const r = await run(plan)
      if (!refused.has(plan) || n >= TRIES) return r
    } catch (e) { if (!(e instanceof PlanMoved) || n >= TRIES) throw e }
  }
}
/** A controller built from the plan (update my plan, smart blocks, readiness), whose `methods` each run on one built from the plan in hand, for the person as they are. */
export function onNewestPlan<C extends object>(id: string, given: Plan, asked: Asked, make: (plan: Plan, who: Person) => C, methods: readonly (keyof C)[]): C {
  const now = make(given, { pool: asked.profile, exclusions: [], ...asked }), out = { ...now }
  for (const m of methods) out[m] = ((...args: unknown[]) => onLatestPlan(id, given, async plan => (make(plan, personNow(id, asked))[m] as (...a: unknown[]) => unknown)(...args))) as C[keyof C]
  return out
}
/** Where the row he pointed at in `given` is in `plan`: the same place, or wherever its name is on that day now. -1 when it has gone. */
export function rowNow(given: Plan, plan: Plan, weekNumber: number, dayName: string, exIndex: number): number {
  const rows = (p: Plan) => dayOf(weekOf(p, weekNumber), dayName)?.exercises ?? []
  const name = rows(given)[exIndex]?.name, now = rows(plan)
  return name == null || now[exIndex]?.name === name ? exIndex : now.findIndex(e => e.name === name)
}
export type AppWrite<T> = { landed: true; plan: Plan; value: T } | { landed: false; error?: unknown }
/**
 * THE APP'S OWN WRITE. `work` is worked out on the plan in hand, for the person it is handed (`who`, never the caller's own copy: `asked` is only what
 * that was); null when there is nothing to do. Whoever calls it marks, stamps or says something only when it has `landed`; otherwise nothing has
 * changed anywhere, and the next open asks again.
 */
export async function writeForApp<T>(id: string, given: Plan, asked: Asked, work: (plan: Plan, who: Person) => Promise<{ next: Plan; value: T } | null>, o: Omit<SaveOptions, 'who' | 'keepOffline'> = {}): Promise<AppWrite<T>> {
  // (A plan that took this one's place meanwhile: `work` knows the old one's dates, so nothing of it is for the new one.)
  const born = hands.get(id)?.made, halted = halts(id, asked.profile)
  const over = () => (born !== undefined && hands.get(id)?.made !== born) || halts(id, personNow(id, asked).profile) !== halted
  for (let n = 1; n <= TRIES && !over(); n++) {
    const from = [...planInHand(id, given)]
    stood.set(from, standing(id))
    const r = await work(from, personNow(id, asked))
    if (!r || over()) return { landed: false }
    try {
      await savePlan(id, from, r.next, { ...o, who: 'app' })
      return { landed: true, plan: planInHand(id, r.next), value: r.value }
    } catch (error) { if (!(error instanceof PlanMoved)) { console.error('[plan] a change of the app\'s own did not save; the next open asks again:', error); return { landed: false, error } } }
  }
  return { landed: false }
}
