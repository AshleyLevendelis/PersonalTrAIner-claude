import { useEffect, useState } from 'react'
import { weekdayLong, dayAndMonth } from '@/lib/day-labels'
import { getAppNow } from '@/lib/dev-clock'
import { DESIGNER_SWAP_NOTICE_EVENT, designerSwapNoticeText, dismissDesignerSwapNotice, readDesignerSwapNotice, type DesignerSwapNotice as Notice } from '@/lib/designer-swaps'

// ---------------------------------------------------------------------------
// A WEEKLY WORKOUT'S DAY GIVEN BACK TO THE PLAN, SAID ON EXERCISE (H6, the lead's third review 3b, 19 Dec 2026). When a
// plan change leaves a day his weekly "instead" workout stood in for holding a different session (or none), the app
// gives the day its plan session back (designer-swaps.ts recheckDesignerSwaps). Doing that silently would leave him
// wondering where his swap went, so one line says it here, until he dismisses it or a day has passed.
// ---------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000
const dayName = (date: string) => `${weekdayLong(date)} ${dayAndMonth(date)}`

export function DesignerSwapNotice({ profileId, className }: { profileId?: string; className?: string }) {
  const read = () => {
    if (!profileId) return null
    const n = readDesignerSwapNotice(profileId)
    return n && getAppNow(profileId).getTime() - new Date(n.at).getTime() < DAY_MS ? n : null
  }
  const [notice, setNotice] = useState<Notice | null>(read)
  useEffect(() => {
    setNotice(read())
    const on = () => setNotice(read())
    window.addEventListener(DESIGNER_SWAP_NOTICE_EVENT, on)
    return () => window.removeEventListener(DESIGNER_SWAP_NOTICE_EVENT, on)
    // read follows profileId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileId])
  if (!notice || !profileId) return null
  return (
    <div role="status" data-testid="designer-swap-notice" className={`flex items-start gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm ${className ?? ''}`}>
      <p className="flex-1 text-foreground">{designerSwapNoticeText(notice, dayName)}</p>
      <button type="button" className="min-h-[44px] min-w-[44px] text-muted-foreground underline" onClick={() => { dismissDesignerSwapNotice(profileId); setNotice(null) }}>OK</button>
    </div>
  )
}
