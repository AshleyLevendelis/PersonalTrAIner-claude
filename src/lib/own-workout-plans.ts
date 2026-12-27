/**
 * MY WORKOUTS (his request 25 Nov 2026, step 2 of "your own workout"; his ruling "Both"): "You should be able to create
 * your own workout ... 'Add squat, add bench press, add deadlift, rest, add an exercise' ... Have it all ready, and you
 * go to the gym and you just start." A saved workout is a list he built ahead, kept by name, started on any day, and
 * put on as many days as he likes, where it shows with a Start.
 *
 * THE PHONE FIRST, THE TABLE WHERE PHONES MEET. A gym with no signal is where this is used, so every change lands on the
 * phone at once and is sent to `own_workouts` when it can be; a read merges the two by id, the newer edit winning, and a
 * removal is a tombstone so another phone cannot copy it back. Before the migration is applied the table is missing,
 * and everything still works on the phone that made it.
 *
 * STARTING ONE is step 1's workout, pre-filled: each exercise's sets with its reps and weight in the boxes and his rest;
 * nothing is saved until he ticks a set, exactly as an empty workout.
 */
import { gpHoldSay, isEasyWalk } from './gp-hold'
import { waitsForGpById } from './gp-hold-now'
import { supabase } from './supabase'
import { getExerciseId, getExerciseEntry } from './exercise-db'
import { plannedWeightCeiling, plannedWeightStop } from './weight-ceiling'
import { screenStopWords } from './exercise-add-candidates'
import { ownWorkoutHardStop } from './designer-stops'
import { isPregnant } from './health-conditions'
import { PREGNANCY_REP_FLOOR } from './pregnancy-rules'
import type { UserProfile } from './types'
import { type OwnWorkout, type OwnCircuitShape, type OwnItem, type OwnLift, newOwnWorkout, nextOwnSetNumber } from './own-workout'

export interface PlanLift {
  kind: 'lift'
  key: string
  name: string
  exerciseId: string
  sets: number
  /** As he typed it: "8", "8-10", "AMRAP". The first whole number goes in the boxes. */
  reps: string
  /** Optional, kg as typed. */
  weight: string
  restSeconds: number
}

export interface PlanCardio {
  kind: 'cardio'
  key: string
  activity: string
  minutes: string
}

export type PlanItem = PlanLift | PlanCardio

export interface OwnPlan {
  id: string
  name: string
  items: PlanItem[]
  /** YYYY-MM-DD days it is put on. */
  onDates: string[]
  updatedAt: string
  deleted?: boolean
  /**
   * A DESIGNED CIRCUIT'S SHAPE (builder WA1, 19 Dec 2026): what the round timer runs, kept so the watch can start the
   * phone's round timer at the design's numbers. On this phone only (the table has no column for it, and a migration
   * is not worth it): a merge with the table keeps it, and another phone shows the stations one at a time instead.
   */
  circuit?: OwnCircuitShape
  /** Designed for a place with no gym: its cardio picks are the no-kit ones (own-workout.ts OwnWorkout.noGym). */
  noGym?: boolean
}

const PLAN_SETS_MIN = 1
const PLAN_SETS_MAX = 10

const KEY = (profileId: string) => `fitplan_own_plans_v1:${profileId}`

function readLocal(profileId: string): OwnPlan[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY(profileId)) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isPlan) : []
  } catch {
    return []
  }
}

function isPlan(p: unknown): p is OwnPlan {
  const o = p as OwnPlan
  return !!o && typeof o.id === 'string' && typeof o.name === 'string' && Array.isArray(o.items) && Array.isArray(o.onDates)
}

function writeLocal(profileId: string, plans: OwnPlan[]): boolean {
  try {
    localStorage.setItem(KEY(profileId), JSON.stringify(plans))
  } catch {
    return false
  }
  listeners.forEach(fn => fn())
  return true
}

const listeners = new Set<() => void>()
export function subscribeOwnPlans(fn: () => void): () => void {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** His saved workouts, newest edit first, removed ones left out. */
export function ownPlans(profileId: string): OwnPlan[] {
  return readLocal(profileId).filter(p => !p.deleted).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function ownPlansOn(profileId: string, date: string): OwnPlan[] {
  return ownPlans(profileId).filter(p => p.onDates.includes(date))
}

let seq = 0
function newPlanKey(prefix: string): string {
  seq += 1
  return `${prefix}-${Date.now().toString(36)}-${seq}`
}

export function newOwnPlan(nowIso: string): OwnPlan {
  return { id: newPlanKey('plan'), name: '', items: [], onDates: [], updatedAt: nowIso }
}

/** CSCS, mine: 3 sets of 8-10 with 90 s rest is the middle of the road for a lift nobody has given numbers to yet. */
export function newPlanLift(name: string): PlanLift {
  return { kind: 'lift', key: newPlanKey('pl'), name, exerciseId: getExerciseId(name), sets: 3, reps: '8-10', weight: '', restSeconds: 90 }
}

export function newPlanCardio(activity = '', minutes = ''): PlanCardio {
  return { kind: 'cardio', key: newPlanKey('pc'), activity, minutes }
}

export function stepPlanSets(sets: number, dir: 1 | -1): number {
  return Math.max(PLAN_SETS_MIN, Math.min(PLAN_SETS_MAX, sets + dir))
}

/** "5 exercises · 15 sets · 1 cardio". */
export function planSummary(p: Pick<OwnPlan, 'items'>): string {
  const lifts = p.items.filter((i): i is PlanLift => i.kind === 'lift')
  const sets = lifts.reduce((n, l) => n + l.sets, 0)
  const cardio = p.items.length - lifts.length
  const parts = [
    lifts.length > 0 ? `${lifts.length} exercise${lifts.length === 1 ? '' : 's'}` : '',
    sets > 0 ? `${sets} set${sets === 1 ? '' : 's'}` : '',
    cardio > 0 ? `${cardio} cardio` : '',
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : 'Empty'
}

/** Nothing in it but easy walks: what may be put on a day, and started, while he waits for a GP. */
export const planIsWalking = (p: Pick<OwnPlan, 'items' | 'circuit'>): boolean => !p.circuit && p.items.length > 0 && p.items.every(i => i.kind === 'cardio' && isEasyWalk(i.activity))

/** Why it cannot be saved yet, or null. A name and one thing in it; nothing else is required of him. */
/**
 * A SAVED WORKOUT, STARTED OR PUT ON A DAY (the lead's re-review, SHOULD D): the plan's stops are asked again ON THAT DAY,
 * because a move or a weight that was fine when it was saved may not be on the day it is done (an injury since, the
 * from-28-weeks list). The day's date, not today's. A PAST day is never asked: logging work done is a record, not a plan.
 */
export function planStopsOn(p: Pick<OwnPlan, 'name' | 'items' | 'circuit'>, profile: UserProfile, exclusions: readonly string[], date: string): string | null {
  if (!planIsWalking(p)) {
    const waiting = gpHoldSay(profile)
    if (waiting) return waiting
  }
  for (const item of p.items) {
    if (item.kind !== 'lift') continue
    const entry = getExerciseEntry(item.name)
    // ONE STOP with the chat's own-workout card and the screen's picker (ownWorkoutHardStop, the lead's second review N8).
    const stop = entry ? screenStopWords(ownWorkoutHardStop(entry, profile, exclusions, date)) : null
    if (stop) return stop
  }
  return ownPlanHardStop(p.items, profile)
}

export function planProblem(p: Pick<OwnPlan, 'name' | 'items'>, profile?: UserProfile | null): string | null {
  if (!p.name.trim()) return 'Give it a name.'
  if (p.items.length === 0) return 'Add an exercise or a cardio.'
  return profile ? ownPlanHardStop(p.items, profile) : null
}

/**
 * THE PLAN'S HARD STOPS HOLD ON A WORKOUT OF HIS OWN (his ruling 28 Nov 2026, "Same hard stop as the plan", over
 * warn-then-allow and over no check): a weight he types over the load ceiling the plan itself would never pass for that
 * lift with his kit, and, while pregnant, reps under the plan's floor of 8, are refused with the reason. One rule with the
 * plan: the same ceiling (plannedWeightCeiling) and the same floor (PREGNANCY_REP_FLOOR). Logged sets are not this:
 * a set he did is recorded, with the existing "is that right?" ask.
 */
export function ownPlanHardStop(items: readonly PlanItem[], profile: UserProfile): string | null {
  for (const item of items) {
    if (item.kind !== 'lift') continue
    const kg = Number(String(item.weight).replace(',', '.').trim())
    // ONE CEILING WITH THE PLAN (weight-ceiling.ts): a name the app does not know fails closed to his kit's heaviest
    // lift, never no limit (the lead's review, 28 Nov 2026: a typed "my press" at 9999 kg was saved).
    if (item.weight.trim() && Number.isFinite(kg) && kg > 0) {
      const stop = plannedWeightStop(item.name, kg, plannedWeightCeiling(item.name, profile))
      if (stop) return stop
    }
    const reps = parseInt(String(item.reps).match(/\d+/)?.[0] ?? '', 10)
    if (isPregnant(profile) && Number.isFinite(reps) && reps < PREGNANCY_REP_FLOOR) {
      return `${item.name}: while you're pregnant your plan keeps every set at ${PREGNANCY_REP_FLOOR} reps or more, so ${reps} can't be saved.`
    }
  }
  return null
}

/** Saves on the phone at once and sends it on. False when the phone would not keep it. */
export function saveOwnPlan(profileId: string, plan: OwnPlan, nowIso: string): boolean {
  const next = { ...plan, name: plan.name.trim(), updatedAt: nowIso }
  const ok = writeLocal(profileId, [...readLocal(profileId).filter(p => p.id !== plan.id), next])
  void pushPlan(profileId, next)
  return ok
}

/** Removed everywhere: a tombstone, so another phone's copy is taken off rather than sent back. */
export function deleteOwnPlan(profileId: string, id: string, nowIso: string): void {
  const found = readLocal(profileId).find(p => p.id === id)
  if (!found) return
  saveOwnPlan(profileId, { ...found, deleted: true }, nowIso)
}

/** On a day, or off it. The same save, so it reaches other phones too. */
export function setPlanOnDate(profileId: string, id: string, date: string, on: boolean, nowIso: string): void {
  const found = readLocal(profileId).find(p => p.id === id)
  if (!found) return
  // WAITING FOR A GP (gp-hold.ts): nothing but easy walks goes on a day. Taking one off is always allowed.
  if (on && !planIsWalking(found) && waitsForGpById(profileId)) return
  const dates = on ? [...new Set([...found.onDates, date])].sort() : found.onDates.filter(d => d !== date)
  saveOwnPlan(profileId, { ...found, onDates: dates }, nowIso)
}

/** Where the saved workouts stand with the table: 'live' (sent and read), 'phone' (table not there yet), 'offline'. */
export type PlansSync = 'live' | 'phone' | 'offline'

function isMissingTable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false
  const code = String(error.code ?? '')
  return code === '42P01' || code === 'PGRST205' || /could not find the table|does not exist/i.test(String(error.message ?? ''))
}

async function pushPlan(profileId: string, plan: OwnPlan): Promise<PlansSync> {
  try {
    const { error } = await supabase.from('own_workouts').upsert({
      id: plan.id, user_id: profileId, name: plan.name || 'My workout', items: plan.items, on_dates: plan.onDates,
      deleted: !!plan.deleted, updated_at: plan.updatedAt,
    }, { onConflict: 'id' })
    if (!error) return 'live'
    return isMissingTable(error) ? 'phone' : 'offline'
  } catch {
    return 'offline'
  }
}

/**
 * THE TWO COPIES MET (pure): by id, the newer edit wins; a tombstone is kept so it goes on winning. Returns the merged
 * list and the ones the table is behind on, to send.
 */
export function mergePlans(local: OwnPlan[], remote: OwnPlan[]): { merged: OwnPlan[]; toSend: OwnPlan[] } {
  const byId = new Map<string, OwnPlan>()
  for (const r of remote) byId.set(r.id, r)
  const toSend: OwnPlan[] = []
  for (const l of local) {
    const r = byId.get(l.id)
    if (!r || l.updatedAt > r.updatedAt) {
      byId.set(l.id, l)
      toSend.push(l)
    } else if (l.circuit && !r.circuit) {
      // The table never holds a circuit's shape: the newer copy from it keeps this phone's (WA1).
      byId.set(l.id, { ...r, circuit: l.circuit, ...(l.noGym ? { noGym: true } : {}) })
    }
  }
  return { merged: [...byId.values()], toSend }
}

/** Reads the table, merges it with the phone, sends what the table lacks. Never throws; says where things stand. */
export async function syncOwnPlans(profileId: string): Promise<PlansSync> {
  let rows: Array<Record<string, unknown>> | null = null
  try {
    const { data, error } = await supabase.from('own_workouts').select('*').eq('user_id', profileId)
    if (error) return isMissingTable(error) ? 'phone' : 'offline'
    rows = (data ?? []) as Array<Record<string, unknown>>
  } catch {
    return 'offline'
  }
  const remote: OwnPlan[] = rows.map(r => ({
    id: String(r.id), name: String(r.name ?? ''), items: Array.isArray(r.items) ? (r.items as PlanItem[]) : [],
    onDates: Array.isArray(r.on_dates) ? (r.on_dates as string[]).map(d => String(d).slice(0, 10)) : [],
    updatedAt: new Date(String(r.updated_at ?? 0)).toISOString(), deleted: !!r.deleted,
  }))
  const { merged, toSend } = mergePlans(readLocal(profileId), remote)
  writeLocal(profileId, merged)
  const sent = await Promise.all(toSend.map(p => pushPlan(profileId, p)))
  return sent.includes('offline') ? 'offline' : 'live'
}

/** The first whole number he typed ("8-10" -> "8"), or blank. */
function repsForBox(reps: string): string {
  const m = /\d+/.exec(reps)
  return m ? m[0] : ''
}

/**
 * A SAVED WORKOUT, STARTED: step 1's workout with each exercise's sets in place (his reps and weight in the boxes, his
 * rest), numbered after what is already on that date, and the plan's name. Nothing is logged until a set is ticked.
 */
export function workoutFromPlan(plan: OwnPlan, date: string, mode: OwnWorkout['mode'], nowIso: string, takenOnDate: (exerciseId: string) => number[]): OwnWorkout {
  const base = newOwnWorkout(date, mode, nowIso)
  const items: OwnItem[] = plan.items.map(i => {
    if (i.kind === 'cardio') {
      return { kind: 'cardio', key: newPlanKey('cardio'), activity: i.activity, minutes: i.minutes, distanceKm: '', effort: null, done: false }
    }
    const lift: OwnLift = { kind: 'lift', key: newPlanKey('lift'), name: i.name, exerciseId: i.exerciseId, restSeconds: i.restSeconds, sets: [] }
    for (let n = 0; n < Math.max(1, i.sets); n++) {
      lift.sets.push({ setNumber: nextOwnSetNumber(takenOnDate(i.exerciseId), lift), weight: i.weight, reps: repsForBox(i.reps), done: false })
    }
    return lift
  })
  return { ...base, name: plan.name, planId: plan.id, items, ...(plan.circuit ? { circuit: { ...plan.circuit } } : {}), ...(plan.noGym ? { noGym: true } : {}) }
}
