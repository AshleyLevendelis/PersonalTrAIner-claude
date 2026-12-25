// ---------------------------------------------------------------------------
// WHAT SIGNING OUT OR A NEW PLAN WOULD LOSE OF HIS WATCH'S (23 Dec 2026): sets that have reached this phone and are not saved
// yet. The phone's own unsent sets were counted before both; these were not. Its own small download.
// ---------------------------------------------------------------------------
import { waitingWatchSets } from '@/lib/watch-session'

/** THE WATCH'S SETS WAITING ON THIS PHONE: what a sign-out or a new plan would lose. One he has taken back is not waiting. */
export function watchSetsToSave(): number {
  const all = waitingWatchSets()
  return all.filter(s => !s.undo && !s.effort && !s.warmup && !all.some(u => u.undoes === s.id)).length
}

/** "2 sets from your watch aren't saved yet, and signing out would lose them. ...", or null with none. */
export function watchSetsAtRisk(act: string, then: string, n = watchSetsToSave()): string | null {
  if (!n) return null
  const one = n === 1
  return `${one ? "1 set from your watch isn't" : `${n} sets from your watch aren't`} saved yet, and ${act} would lose ${one ? 'it' : 'them'}. Open Exercise and save or dismiss ${one ? 'it' : 'them'} first, ${then}.`
}

export default function WatchSetsAtRisk() {
  const say = watchSetsAtRisk('a new plan', 'then start again')
  return say && <p className="rounded-lg bg-[color:var(--role-warn-bg)] px-3 py-2.5 text-[0.8125rem] text-[color:var(--role-warn-text)]" data-testid="new-plan-watch-sets">{say}</p>
}
