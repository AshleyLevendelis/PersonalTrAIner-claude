// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN, AS APP HOLDS IT (readiness-controller.ts). App builds this on every render; the reading and the
// plan change load the first time one is asked for, so opening the app downloads none of it. Today's answers live on
// this phone (no migration): the check-in is about today only.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile } from './types'
import type { PlanEditContext } from './plan-adaptations'
import type { ReadinessController, ReadinessMemory } from './readiness-controller'
import { readinessCoachLine, type ReadinessRecord } from './readiness-record'
import type { SmartBlockController } from './smart-blocks-controller'

const memoryKey = (profileId: string) => `fitplan_readiness_today:${profileId}`

/** This phone's record of today's check-in, read once per App mount. */
export function newReadinessMemory(profileId: string | undefined): ReadinessMemory {
  let record: ReadinessRecord | null = null
  try {
    const raw = profileId ? JSON.parse(localStorage.getItem(memoryKey(profileId)) ?? 'null') : null
    if (raw && typeof raw.date === 'string' && typeof raw.outcome === 'string' && raw.answers && typeof raw.answers === 'object') record = raw as ReadinessRecord
  } catch { record = null }
  return { record, landing: null }
}

export function rememberReadiness(profileId: string, r: ReadinessRecord): void {
  try { localStorage.setItem(memoryKey(profileId), JSON.stringify(r)) } catch { /* this phone keeps nothing */ }
}

export interface ReadinessAppInput {
  profile: UserProfile
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  liveWeek: number
  today: string
  paused: boolean
  memory: ReadinessMemory
  /** Phase 1's controller: its card's offer outranks the check-in (one offer at a time). */
  smartBlocks: SmartBlockController | null
  loadContext: () => Promise<PlanEditContext & { readFailed?: boolean }>
  save: (weeks: MesocycleWeek[]) => Promise<void>
  show: (weeks: MesocycleWeek[]) => void
}

export function makeLazyReadiness(a: ReadinessAppInput): ReadinessController {
  let built: Promise<ReadinessController> | null = null
  const real = () => (built ??= import('./readiness-live').then(m => m.makeReadinessForApp(a)))
  const todays = () => (a.memory.record?.date === a.today ? a.memory.record : null)
  const sync = <T,>(fn: (c: ReadinessController) => T) => { void real().then(fn) }
  return {
    due: async () => (await real()).due(),
    answer: async f => (await real()).answer(f),
    fromChat: async m => (await real()).fromChat(m),
    confirm: async k => (await real()).confirm(k),
    decline: () => sync(c => c.decline()),
    skip: () => sync(c => c.skip()),
    hurts: () => sync(c => c.hurts()),
    canUndo: () => !!a.memory.landing && Date.now() - a.memory.landing.at <= 10 * 60 * 1000,
    undo: async () => (await real()).undo(),
    record: todays,
    // Said from the record alone (readiness-record.ts), without loading the controller.
    coachLine: () => readinessCoachLine(todays(), a.today),
  }
}
