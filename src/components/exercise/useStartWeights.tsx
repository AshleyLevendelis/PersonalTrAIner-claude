import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ExerciseEntry } from '@/lib/exercise-db'

/**
 * THE WEIGHT EACH OPTION IN VIEW STARTS AT, worked out one at a time once a list is open (22 Dec 2026: nine names with no
 * numbers did not say what he would be lifting). One for the swap sheet and the add sheet. `ask` names the options on
 * screen, `openKey` what the sheet was opened on: a new opening forgets the last one's numbers. Null: nothing to say.
 */
export function useStartWeights(openKey: string, ask: ExerciseEntry[], startsAt: ((e: ExerciseEntry) => Promise<string | null>) | undefined): (name: string) => ReactNode {
  const [weights, setWeights] = useState<Record<string, string | null>>({})
  useEffect(() => { setWeights({}) }, [openKey])
  const latest = useRef(startsAt)
  latest.current = startsAt
  const askKey = ask.map(e => e.name).join('|')
  useEffect(() => {
    if (!askKey) return
    let live = true
    void (async () => {
      for (const e of ask) {
        if (!live) return
        if (weights[e.name] !== undefined) continue
        const w = await latest.current?.(e).catch(() => null) ?? null
        if (!live) return
        setWeights(prev => ({ ...prev, [e.name]: w }))
      }
    })()
    return () => { live = false }
    // Keyed on the names in view; a weight already known is not asked for again.
  }, [askKey, openKey])
  return name => weights[name]
    ? <span className="mt-0.5 block text-[0.8125rem] text-foreground" data-testid="swap-starts-at">Start at <span className="tabular-mono font-semibold">{weights[name]}</span></span>
    : null
}
