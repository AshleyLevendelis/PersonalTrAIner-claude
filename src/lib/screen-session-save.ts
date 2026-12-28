// ---------------------------------------------------------------------------
// ONE EXERCISE EDIT MADE ON A SCREEN, SAVED (device test, 29 Nov 2026, W6). The Full Program's ⋮ offered Swap and
// "never again" and nothing else, while the strip's day view and today's card offered Move and Take out too (his
// 28 Nov ruling: other days take the same edits). This is the save every such edit goes through off today's card:
// the plan in App state first, the write kept on the phone when there is no signal, put back on screen when it
// fails, and the Undo line published with words that say what changed. The same steps as TodayPanel's own.
// ---------------------------------------------------------------------------
import { saveScopedEdit } from './mesocycle-persistence'
import { publishScreenEdit, recordScreenEdit } from './screen-edit-undo'
import type { SessionEditResult } from './session-edit'
import type { SwapScope } from './mesocycle-edit'
import type { MesocycleWeek } from './types'

/** Null when saved; a sentence when refused or not saved. */
export async function saveScreenSessionEdit(input: {
  profileId: string
  before: MesocycleWeek[]
  next: SessionEditResult
  weekNumber: number
  scope: SwapScope
  undoText: string
  undoNote?: string | null
  onMesocycleUpdated?: (m: MesocycleWeek[]) => void
}): Promise<string | null> {
  const { profileId, before, next, weekNumber, scope, undoText, undoNote, onMesocycleUpdated } = input
  if (!next.changed) return next.refusal ?? "That couldn't be changed."
  onMesocycleUpdated?.(next.mesocycle)
  try {
    await saveScopedEdit(profileId, next.mesocycle, weekNumber, scope, { keepOffline: true, from: before })
  } catch (err) {
    console.error('[screen-session-save] save failed', err)
    onMesocycleUpdated?.(before)
    return "That didn't save — try again in a moment."
  }
  publishScreenEdit(recordScreenEdit(before, next.mesocycle, weekNumber, scope, undoText, Date.now(), undoNote ?? null))
  return null
}
