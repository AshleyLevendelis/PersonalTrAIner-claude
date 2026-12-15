// ---------------------------------------------------------------------------
// SMARTER BLOCKS: what App hands the one controller (smart-blocks-controller.ts). The store reads, the rehab check, the
// quiet conditions and this phone's memory of "Move on", in one place, so the Exercise card and the coach are given the
// very same controller.
// ---------------------------------------------------------------------------

import type { MesocycleWeek, UserProfile } from './types'
import type { PlanEditContext } from './plan-adaptations'
import { makeSmartBlockController, type SmartBlockController, type SmartBlockMemory } from './smart-blocks-controller'
import { rememberDismissed } from './smart-blocks-lazy'
import { loadSmartBlockFacts } from './smart-blocks-facts'
import { getExerciseEntry, isIndicatedFor } from './exercise-db'
import { getFlaggedJoints } from './exercise-plan'
import { isPregnant } from './health-conditions'
import { readRedFlag, unpromptedAfterRedFlag } from './red-flag'
import { readRecoverySignals } from './recovery-signals'
import { getAppNow } from './dev-clock'
import type { SmartBlockFacts } from './smart-blocks-controller'

export interface SmartBlocksAppInput {
  profile: UserProfile
  mesocycle: MesocycleWeek[]
  planCreatedAt: string | undefined
  liveWeek: number
  today: string
  paused: boolean
  /** His never-again list (App's compiled exercise exclusions): every written day passes it (smart-blocks-stops.ts). */
  exclusions: string[]
  /** The stored plan, read again at the tap (null: could not read). */
  readStored?: () => Promise<MesocycleWeek[] | null>
  memory: SmartBlockMemory
  loadContext: () => Promise<PlanEditContext & { readFailed?: boolean }>
  save: (weeks: MesocycleWeek[]) => Promise<void>
  show: (weeks: MesocycleWeek[]) => void
  restart: () => Promise<string | null>
}

export function makeSmartBlocksForApp(a: SmartBlocksAppInput): SmartBlockController {
  const profileId = a.profile.id ?? ''
  const joints = getFlaggedJoints(a.profile.injuries ?? [])
  return makeSmartBlockController({
    profile: a.profile, exclusions: a.exclusions, readStored: a.readStored,
    mesocycle: a.mesocycle, planCreatedAt: a.planCreatedAt, liveWeek: a.liveWeek, today: a.today,
    quiet: {
      paused: a.paused,
      pregnant: isPregnant(a.profile),
      redFlag: unpromptedAfterRedFlag(readRedFlag(profileId), Date.now()) !== 'normal',
      restartOffered: false, // worked out inside the controller from the last session (layoff.ts's own reading)
    },
    loadContext: a.loadContext,
    loadFacts: req => loadFactsForApp(a, req),
    isRehab: ex => { const e = getExerciseEntry(ex.name); return !!e && joints.size > 0 && isIndicatedFor(e, joints) },
    save: a.save, show: a.show, restart: a.restart, memory: a.memory,
    remember: d => { if (profileId) rememberDismissed(profileId, d) },
  })
}

/**
 * THE FACTS BOTH PHASES READ (smart-blocks-facts.ts), with the phone's sleep and resting heart rate added where they
 * were read (recovery-signals.ts; phase 1's hand-over item 3). The readiness check-in asks this very function.
 */
export async function loadFactsForApp(a: Pick<SmartBlocksAppInput, 'profile' | 'mesocycle' | 'planCreatedAt' | 'liveWeek' | 'today'>, req: { from: string; to: string; mainLifts: string[] }): Promise<SmartBlockFacts> {
  const profileId = a.profile.id ?? ''
  const [facts, signals] = await Promise.all([
    loadSmartBlockFacts(profileId, {
      ...req, mesocycle: a.mesocycle, planCreatedAt: a.planCreatedAt,
      livePlan: a.mesocycle.find(w => w.week_number === a.liveWeek)?.days ?? [],
    }),
    profileId ? readRecoverySignals(profileId, a.today, getAppNow(profileId)) : Promise.resolve({}),
  ])
  return { ...facts, ...signals }
}
