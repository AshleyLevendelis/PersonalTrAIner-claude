// ---------------------------------------------------------------------------
// SMARTER BLOCKS, AS APP HOLDS THEM (smart-blocks-controller.ts). App builds this on every render; the reading, the
// trial and the plan changes (which need the plan engine and the store) load the first time one is asked for, so
// opening the app downloads none of it. Undo's window and "Move on" are answered here from the shared memory.
// ---------------------------------------------------------------------------

import type { SmartBlockController, SmartBlockMemory } from './smart-blocks-controller'
import type { SmartBlocksAppInput } from './smart-blocks-live'
import { isPregnant } from './health-conditions'
import { readRedFlag, unpromptedAfterRedFlag } from './red-flag'

/** The three quiet facts, read as smart-blocks-live.ts reads them (the controller's smartBlockQuietKey, same letters). */
function lazyQuietKey(a: Pick<SmartBlocksAppInput, 'paused' | 'profile'>): string {
  const redFlag = !!a.profile.id && unpromptedAfterRedFlag(readRedFlag(a.profile.id), Date.now()) !== 'normal'
  return `${a.paused ? 'P' : '-'}${isPregnant(a.profile) ? 'G' : '-'}${redFlag ? 'R' : '-'}`
}

/** Said when an offer is turned down on either surface, so an Exercise card already drawn asks again. */
export const SMART_BLOCKS_CHANGED = 'smart-blocks-changed'

/** How long an Apply can be put back (the plan-update rule). */
export const SMART_BLOCK_UNDO_MS = 10 * 60 * 1000

/** The two sentences a surface may need before the controller has loaded. */
export const SMART_BLOCK_FALLBACK = {
  nothing: 'Your plan looks right as it is: nothing to change.',
  failed: "That didn't save, so nothing has changed. Try again in a moment.",
} as const

const memoryKey = (profileId: string) => `fitplan_smart_blocks_dismissed:${profileId}`

/** This phone's "Move on" answers, read once per App mount. */
export function newSmartBlockMemory(profileId: string | undefined): SmartBlockMemory {
  let dismissed: unknown = []
  try { dismissed = profileId ? JSON.parse(localStorage.getItem(memoryKey(profileId)) ?? '[]') : [] } catch { dismissed = [] }
  return { landing: null, dismissed: new Set(Array.isArray(dismissed) ? dismissed.filter((x): x is string => typeof x === 'string') : []) }
}

export function rememberDismissed(profileId: string, dismissed: Set<string>): void {
  try { localStorage.setItem(memoryKey(profileId), JSON.stringify([...dismissed])) } catch { /* this phone keeps nothing */ }
}

export function makeLazySmartBlocks(a: SmartBlocksAppInput): SmartBlockController {
  const real = () => import('./smart-blocks-live').then(m => m.makeSmartBlocksForApp(a))
  const undoable = () => !!a.memory.landing && Date.now() - a.memory.landing.at <= SMART_BLOCK_UNDO_MS
  return {
    plan: async () => (await real()).plan(),
    confirm: async key => (await real()).confirm(key),
    decline: key => {
      // The same two scopes the controller adds: this offer, and every offer for the rest of this week.
      // (smart-blocks-controller.ts scopeOfKey: the key is scope:date:plan print; the same pattern, without loading it.)
      a.memory.dismissed.add(key.replace(/:\d{4}-\d{2}-\d{2}(:p[0-9a-z]+)?$/, ''))
      a.memory.dismissed.add(`any:week${a.liveWeek}`)
      a.memory.trial = undefined
      if (a.profile.id) rememberDismissed(a.profile.id, a.memory.dismissed)
      try { window.dispatchEvent(new Event(SMART_BLOCKS_CHANGED)) } catch { /* no window (a gate) */ }
    },
    canUndo: undoable,
    lastApplied: () => (undoable() ? a.memory.landing!.text : null),
    quietKey: () => lazyQuietKey(a),
    undo: async () => (await real()).undo(),
  }
}
