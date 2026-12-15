// ---------------------------------------------------------------------------
// SMARTER BLOCKS: what App hands the one controller (smart-blocks-controller.ts). The store reads, the rehab check, the
// quiet conditions and this phone's memory of "Move on", in one place, so the Exercise card and the coach are given the
// very same controller.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile } from './types'
import type { PlanEditContext } from './plan-adaptations'
import { makeSmartBlockController, type SmartBlockController, type SmartBlockMemory } from './smart-blocks-controller'
import { loadSmartBlockFacts } from './smart-blocks-facts'
import { getExerciseEntry, isIndicatedFor } from './exercise-db'
import { getFlaggedJoints } from './exercise-plan'
import { isPregnant } from './health-conditions'
import { readRedFlag, unpromptedAfterRedFlag } from './red-flag'

const memoryKey = (profileId: string) => `fitplan_smart_blocks_dismissed:${profileId}`

/** This phone's "Move on" answers, read once per App mount (a scope never comes back once answered). */
export function newSmartBlockMemory(profileId: string | undefined): SmartBlockMemory {
  let dismissed: string[] = []
  try { dismissed = profileId ? JSON.parse(localStorage.getItem(memoryKey(profileId)) ?? '[]') : [] } catch { dismissed = [] }
  return { landing: null, dismissed: new Set(Array.isArray(dismissed) ? dismissed : []) }
}

export interface SmartBlocksAppInput {
  profile: UserProfile
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  liveWeek: number
  today: string
  paused: boolean
  memory: SmartBlockMemory
  loadContext: () => Promise<PlanEditContext & { readFailed?: boolean }>
  save: (weeks: MesocycleWeek[]) => Promise<void>
  show: (weeks: MesocycleWeek[]) => void
  restart: () => Promise<string | null>
}

export function makeSmartBlocksForApp(a: SmartBlocksAppInput): SmartBlockController | null {
  if (!a.profile.id || a.mesocycle.length === 0) return null
  const profileId = a.profile.id
  const joints = getFlaggedJoints(a.profile.injuries ?? [])
  return makeSmartBlockController({
    profile: a.profile, mesocycle: a.mesocycle, planCreatedAt: a.planCreatedAt, liveWeek: a.liveWeek, today: a.today,
    quiet: {
      paused: a.paused,
      pregnant: isPregnant(a.profile),
      redFlag: unpromptedAfterRedFlag(readRedFlag(profileId), Date.now()) !== 'normal',
      restartOffered: false, // worked out inside the controller from the last session (layoff.ts's own reading)
    },
    loadContext: a.loadContext,
    loadFacts: req => loadSmartBlockFacts(profileId, req),
    isRehab: ex => { const e = getExerciseEntry(ex.name); return !!e && joints.size > 0 && isIndicatedFor(e, joints) },
    save: a.save, show: a.show, restart: a.restart, memory: a.memory,
    remember: d => { try { localStorage.setItem(memoryKey(profileId), JSON.stringify([...d])) } catch { /* this phone keeps nothing */ } },
  })
}
