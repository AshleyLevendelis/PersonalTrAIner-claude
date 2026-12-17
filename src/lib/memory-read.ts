// ---------------------------------------------------------------------------
// ONE READ OF HIS MEMORY: facts, goals and context, and his never-again bans from the facts (P3f, out of App.tsx so a gate
// drives the very function the app runs).
//
//   - THE FACTS ON THEIR OWN. His bans hang on the facts read alone: a goals or context read that fails never touches
//     them, and a facts read that fails never downgrades a list already known (standing-exclusions.ts landBansRead). Only
//     a facts read that has never succeeded leaves the bans not known.
//   - NEWEST WINS. Every read takes a number; only the newest begun lands, so an older read cannot put back a list
//     missing a ban added since (a ban added mid-read also stops it: landBansRead).
//   - NEVER ONTO THE NEXT PERSON. forget() (New Plan) makes every read begun before it land nothing at all.
// A failure is still thrown to the caller, after whatever did land has landed.
// ---------------------------------------------------------------------------
import { beginBansRead, landBansRead, forgetStandingExclusions } from './standing-exclusions'

export interface MemoryReadDeps<F, G, C> {
  getFacts: (profileId: string) => Promise<F[]>
  getGoals: (profileId: string) => Promise<G[]>
  getContext: (profileId: string) => Promise<C[]>
  /** His never-again list, compiled from the facts. */
  bansOf: (facts: F[]) => string[]
  setFacts: (facts: F[]) => void
  setGoals: (goals: G[]) => void
  setContext: (context: C[]) => void
}

export function makeMemoryReader<F, G, C>(deps: MemoryReadDeps<F, G, C>) {
  let seq = 0
  let epoch = 0
  return {
    /** New Plan: the last person's list goes, and no read begun for them lands. */
    forget(): void {
      epoch++
      forgetStandingExclusions()
    },
    /** `stillFor`: whether the read is still for the person on screen when it lands (the boot restore's onlyIfShown). */
    async read(profileId: string, stillFor: () => boolean = () => true): Promise<void> {
      const mine = ++seq
      const myEpoch = epoch
      const bansToken = beginBansRead()
      const [factsR, goalsR, contextR] = await Promise.allSettled([deps.getFacts(profileId), deps.getGoals(profileId), deps.getContext(profileId)])
      if (stillFor() && epoch === myEpoch) {
        if (factsR.status === 'fulfilled') {
          // AT ONCE, not on the next render: a road in the same handler as a ban or an unban reads the list as it now is.
          if (landBansRead(bansToken, deps.bansOf(factsR.value))) deps.setFacts(factsR.value)
        } else {
          // A FAILED READ IS NOT "NO BANS" (P3e item 1): not known only where no read has ever succeeded.
          landBansRead(bansToken, null)
        }
        if (mine === seq) {
          if (goalsR.status === 'fulfilled') deps.setGoals(goalsR.value)
          if (contextR.status === 'fulfilled') deps.setContext(contextR.value)
        }
      }
      const failed = [factsR, goalsR, contextR].find((r): r is PromiseRejectedResult => r.status === 'rejected')
      if (failed) throw failed.reason
    },
  }
}
