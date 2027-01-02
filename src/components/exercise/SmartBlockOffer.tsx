import { useEffect, useRef, useState } from 'react'
import type { MesocycleWeek } from '@/lib/types'
import type { SmartBlockController, SmartBlockTrial } from '@/lib/smart-blocks-controller'
import { QUIET_CHANGED } from '@/lib/fat-loss-quiet'
import { SMART_BLOCKS_CHANGED } from '@/lib/smart-blocks-lazy'

// ---------------------------------------------------------------------------
// SMARTER BLOCKS ON THE SCREEN (smart-blocks-controller.ts; his 15 Dec 2026 "Offer, one tap"). The Exercise tab draws
// the controller's one offer, if there is one: what the app saw, the one change, and its two buttons (Repeat / Move on
// for a block that went badly). Nothing changes until he taps. After Apply, one line with an Undo for as long as the
// controller keeps it, so the line agrees with the coach's card.
// ---------------------------------------------------------------------------

interface SmartBlockOfferProps {
  smartBlocks: SmartBlockController | null | undefined
  /** The plan the controller was built from: a changed plan asks again. */
  mesocycle?: MesocycleWeek[]
  className?: string
  /** Told when its offer is on screen, so the Trainer does not speak twice. */
  onOffering?: (on: boolean) => void
}

export function SmartBlockOffer({ smartBlocks, mesocycle, className, onOffering }: SmartBlockOfferProps) {
  const [trial, setTrial] = useState<SmartBlockTrial | null>(null)
  const [busy, setBusy] = useState<null | 'apply' | 'undo'>(null)
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null)
  const latest = useRef(smartBlocks)
  latest.current = smartBlocks
  // A RED FLAG IS ANNOUNCED (red-flag.ts, QUIET_CHANGED): the card asks again at once, never only when the plan changes.
  // So is "Not now" on the coach's card (SMART_BLOCKS_CHANGED): this tab can be mounted behind the chat.
  const [announced, setAnnounced] = useState(0)
  useEffect(() => {
    const on = () => setAnnounced(n => n + 1)
    window.addEventListener(QUIET_CHANGED, on)
    window.addEventListener(SMART_BLOCKS_CHANGED, on)
    return () => { window.removeEventListener(QUIET_CHANGED, on); window.removeEventListener(SMART_BLOCKS_CHANGED, on) }
  }, [])
  // THE QUIET CONDITIONS AS THEY STAND (a pause, pregnancy, a red flag): a change asks again (the lead's review, MEDIUM 6).
  const quietKey = smartBlocks?.quietKey() ?? ''

  useEffect(() => {
    let cancelled = false
    void latest.current?.plan().then(t => { if (!cancelled) setTrial(t) })
    return () => { cancelled = true }
  }, [mesocycle, quietKey, announced])

  const offering = !!smartBlocks && trial?.kind === 'offer'
  useEffect(() => { onOffering?.(offering); return () => onOffering?.(false) }, [offering, onOffering])

  if (!smartBlocks) return null
  const applied = smartBlocks.lastApplied()
  const offer = trial?.kind === 'offer' ? trial : null
  if (!offer && !applied && !said) return null

  const apply = async (key: string) => {
    setBusy('apply')
    try {
      const r = await smartBlocks.confirm(key)
      setSaid(r.ok ? null : r)
      setTrial(null)
    } finally { setBusy(null) }
  }
  const decline = (key: string) => { smartBlocks.decline(key); setTrial(null); setSaid(null) }
  const undo = async () => {
    setBusy('undo')
    try { setSaid(await smartBlocks.undo()) } finally { setBusy(null) }
  }

  return (
    <div className={className} data-testid="smart-block">
      {offer && (
        <div className="space-y-2 rounded-lg border border-border bg-card px-3 py-3 text-sm" data-testid="smart-block-offer" data-offer={offer.offer} role="region" aria-label="A suggestion for your plan">
          <p className="text-[0.75rem] font-semibold text-primary-text">Trainer</p>
          <p className="text-foreground" data-testid="smart-block-saw">{offer.saw}</p>
          <p className="text-foreground" data-testid="smart-block-change">{offer.change}</p>
          <div className="flex gap-2 pt-1">
            <button type="button" className="min-h-11 rounded-full border border-primary px-4 font-medium text-primary-text disabled:opacity-50" data-testid="smart-block-yes" disabled={!!busy} onClick={() => void apply(offer.key)}>
              {busy === 'apply' ? 'Saving…' : offer.yes}
            </button>
            <button type="button" className="min-h-11 rounded-full border border-border px-4 text-muted-foreground disabled:opacity-50" data-testid="smart-block-no" disabled={!!busy} onClick={() => decline(offer.key)}>
              {offer.no}
            </button>
          </div>
        </div>
      )}
      {(applied || said) && (
        <div className="mt-2 flex items-center justify-between gap-3 px-1 text-sm" data-testid="smart-block-result" role="status">
          <span className={said && !said.ok ? 'text-destructive' : 'text-foreground'}>{said?.text ?? applied}</span>
          {applied && !said && smartBlocks.canUndo() && (
            <button type="button" className="min-h-11 shrink-0 px-2 font-medium text-primary-text disabled:opacity-50" data-testid="smart-block-undo" disabled={!!busy} onClick={() => void undo()}>
              {busy === 'undo' ? 'Undoing…' : 'Undo'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
