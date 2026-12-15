// ---------------------------------------------------------------------------
// THE READINESS CHECK-IN: what App hands the one controller (readiness-controller.ts). Phase 1's facts and quiet
// conditions, read the way smart-blocks-live.ts reads them, so the two phases cannot disagree about a session done, a
// pause or a red flag.
// ---------------------------------------------------------------------------

import { makeReadinessController, type ReadinessController } from './readiness-controller'
import { rememberReadiness, type ReadinessAppInput } from './readiness-lazy'
import { loadFactsForApp, rehabCheckFor } from './smart-blocks-live'
import { isPregnant } from './health-conditions'
import { readRedFlag, unpromptedAfterRedFlag } from './red-flag'

export function makeReadinessForApp(a: ReadinessAppInput): ReadinessController {
  const profileId = a.profile.id ?? ''
  return makeReadinessController({
    profile: a.profile, mesocycle: a.mesocycle, planCreatedAt: a.planCreatedAt, liveWeek: a.liveWeek, today: a.today,
    quiet: {
      paused: a.paused,
      pregnant: isPregnant(a.profile),
      redFlag: unpromptedAfterRedFlag(readRedFlag(profileId), Date.now()) !== 'normal',
    },
    loadFacts: req => loadFactsForApp(a, req),
    // THE SAME REHAB CHECK phase 1's drop-the-extras uses: a rehab drill keeps its sets on a lighter day.
    isRehab: rehabCheckFor(a.profile),
    // ONE OFFER AT A TIME: phase 1's card first. A failed read is an offer up (nothing is asked over it).
    otherOffer: async () => {
      if (!a.smartBlocks) return false
      try { return (await a.smartBlocks.plan()).kind === 'offer' } catch { return true }
    },
    loadContext: a.loadContext, save: a.save, show: a.show, memory: a.memory,
    remember: r => { if (profileId) rememberReadiness(profileId, r) },
  })
}
