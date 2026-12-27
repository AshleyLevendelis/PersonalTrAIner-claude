import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { GP_FIRST_MESSAGE, GP_WORDS_AWAITING_SIGN_OFF as WORDS, gpHoldState, signNames, type GpFields } from '@/lib/gp-hold'
import { requestGpClear, requestGpPlan, requestGpUndo } from '@/lib/gp-hold-store'
import { shortDate } from '@/lib/day-labels'

/** The approved GP and 999 message, word for word (his ruling 27 Dec 2026). One component wherever it is shown. */
export function GpFirstMessage() {
  return (
    <div role="status" data-testid="gp-first-message" className="w-full space-y-3 rounded-2xl border p-4 text-[0.9375rem]/[1.45] text-foreground"
      style={{ borderColor: 'var(--role-warn-border)', background: 'var(--card)' }}>
      {GP_FIRST_MESSAGE.map(p => <p key={p}>{p}</p>)}
    </div>
  )
}

/**
 * On Exercise and Profile's Health check. While the plan waits: the signs he ticked, the message, and "My GP says I'm fine to
 * train", which asks once before anything is noted. Cleared (or the tick taken off) with walks still ahead: one line that goes
 * on offering the training plan, so "Leave it as it is" never strands him. On Health check, the clearance, its day, and an Undo.
 * Everything here is private in a tester's log, picture and report.
 */
export function GpHoldCard({ profile, profileId, walksAhead = false, onHealthCheck = false }: {
  profile: GpFields | null | undefined; profileId: string | undefined
  /** Walks he was given while waiting are still ahead of him (gp-walks.ts heldWalksAhead). */
  walksAhead?: boolean
  /** Profile's Health check: the clearance is shown, with its Undo. */
  onHealthCheck?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const state = profile ? gpHoldState(profile) : 'clear'
  const run = (what: () => Promise<string | null>) => { setBusy(true); setFailed(null); void what().then(f => { setFailed(f); if (!f) setAsking(false) }).finally(() => setBusy(false)) }
  const said = failed && <p role="alert" className="text-[0.8125rem]">{failed}</p>
  if (state === 'not_known') return <p role="status" data-testid="gp-not-known" data-tester-private data-no-log className="rounded-2xl border border-[color:var(--hairline)] bg-card p-4 text-[0.9375rem]/[1.45]">{WORDS.notKnown}</p>
  if (state === 'held') return (
    <div data-testid="gp-hold" data-tester-private data-no-log className="space-y-2.5">
      {signNames(profile).length > 0 && <p className="px-1 text-[0.875rem] font-semibold" data-testid="gp-signs">{signNames(profile).join(' · ')}</p>}
      <GpFirstMessage />
      {asking ? (
        <div className="space-y-2.5 rounded-2xl bg-card p-4" role="group" aria-label={WORDS.clearTap} data-testid="gp-clear-ask">
          <p className="text-[0.9375rem]/[1.45]">{WORDS.clearAsk}</p>
          <div className="flex gap-2">
            <Button variant="outline" className="min-h-12 flex-1" disabled={busy} data-testid="gp-clear-no" onClick={() => setAsking(false)}>{WORDS.clearNo}</Button>
            <Button className="min-h-12 flex-1" disabled={busy} data-testid="gp-clear-yes" onClick={() => run(() => requestGpClear(profileId))}>{WORDS.clearYes}</Button>
          </div>
        </div>
      ) : (
        <Button variant="outline" className="min-h-12 w-full" data-testid="gp-clear" onClick={() => { setFailed(null); setAsking(true) }}>{WORDS.clearTap}</Button>
      )}
      {said}
    </div>
  )
  const showClearance = onHealthCheck && state === 'cleared' && !!profile?.gp_cleared_on
  if (!walksAhead && !showClearance) return null
  return (
    <div data-testid="gp-after" data-tester-private data-no-log className="space-y-2.5">
      {showClearance && (
        <div className="space-y-1 rounded-2xl bg-card p-4" data-testid="gp-cleared">
          <p className="text-[0.9375rem] font-semibold">{WORDS.clearTap}</p>
          <p className="text-[0.8125rem] text-muted-foreground" data-testid="gp-cleared-on">{WORDS.clearedOn(shortDate(profile!.gp_cleared_on!.slice(0, 10)))}</p>
          <Button variant="outline" className="mt-2 min-h-11 w-full" disabled={busy} data-testid="gp-clear-undo" onClick={() => run(() => requestGpUndo(profileId))}>{WORDS.clearUndo}</Button>
        </div>
      )}
      {walksAhead && (
        <div className="flex items-center gap-3 rounded-2xl bg-card px-4 py-2" data-testid="gp-build-line">
          <p className="min-w-0 flex-1 text-[0.875rem]">{WORDS.buildLine}</p>
          <button type="button" className="min-h-11 shrink-0 text-[0.875rem] font-semibold text-primary-text" data-testid="gp-build" onClick={() => requestGpPlan(profileId)}>{WORDS.buildTap}</button>
        </div>
      )}
      {said}
    </div>
  )
}
