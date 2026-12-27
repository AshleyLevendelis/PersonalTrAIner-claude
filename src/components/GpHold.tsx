import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { GP_FIRST_MESSAGE, GP_WORDS_AWAITING_SIGN_OFF, gpHoldState, type GpFields } from '@/lib/gp-hold'
import { requestGpClear } from '@/lib/gp-hold-store'

/** The approved GP and 999 message, word for word (his ruling 27 Dec 2026). One component wherever it is shown. */
export function GpFirstMessage() {
  return (
    <div role="status" data-testid="gp-first-message" className="w-full space-y-3 rounded-2xl border p-4 text-[0.9375rem]/[1.45] text-foreground"
      style={{ borderColor: 'color-mix(in srgb, var(--warning) 45%, transparent)', background: 'var(--card)' }}>
      {GP_FIRST_MESSAGE.map(p => <p key={p}>{p}</p>)}
    </div>
  )
}

/** On Exercise and Profile while the plan waits: the message, and the one tap that says his GP is happy. Nothing otherwise. */
export function GpHoldCard({ profile, profileId }: { profile: GpFields | null | undefined; profileId: string | undefined }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  const state = profile ? gpHoldState(profile) : 'clear'
  if (state !== 'held' && state !== 'not_known') return null
  if (state === 'not_known') return <p role="status" data-testid="gp-not-known" className="rounded-2xl border border-[color:var(--hairline)] bg-card p-4 text-[0.9375rem]/[1.45]">{GP_WORDS_AWAITING_SIGN_OFF.notKnown}</p>
  return (
    <div data-testid="gp-hold" className="space-y-2.5">
      <GpFirstMessage />
      <Button variant="outline" className="min-h-12 w-full" disabled={busy} data-testid="gp-clear"
        onClick={() => { setBusy(true); setFailed(null); void requestGpClear(profileId).then(setFailed).finally(() => setBusy(false)) }}>
        {GP_WORDS_AWAITING_SIGN_OFF.clearTap}
      </Button>
      {failed && <p role="alert" className="text-[0.8125rem]">{failed}</p>}
    </div>
  )
}
