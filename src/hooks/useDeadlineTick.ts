import { useEffect, useRef, useState } from 'react'
import { nextAlignedDelay } from '@/lib/watch-sync'

// ---------------------------------------------------------------------------
// The shared redraw-forcing mechanism behind every deadline-anchored timer
// in this app (rest timer, and now the standalone stopwatch/lap/round
// timers). Extracted verbatim from useActiveSession.tsx's own rest-timer
// tick effect — a plain setInterval is safe here because callers always
// recompute their displayed value fresh from a stored deadline/anchor
// timestamp (`endsAt - now`, or `now - startedAt`), never from a counter
// this hook increments — a throttled/missed tick only delays the redraw by
// a frame, it can never corrupt the number. visibilitychange/pageshow/focus
// force an immediate resync so returning from background never shows a
// stale value even for that one frame.
// ---------------------------------------------------------------------------

/** Returns a counter that increments roughly every `intervalMs` (default 1s)
 * while `active`, plus immediately on visibilitychange/pageshow/focus. The
 * counter's VALUE is meaningless — callers read it only to force a recompute
 * of their own deadline-derived state; never treat it as an elapsed/remaining
 * count. A faster cadence (e.g. 100ms for a tenths-resolution stopwatch)
 * only changes redraw frequency — correctness still comes entirely from the
 * caller's anchor-timestamp math, so browser throttling in background tabs
 * remains harmless. */
export function useDeadlineTick(active: boolean, intervalMs = 1000, alignTo?: number | null): number {
  const [tick, setTick] = useState(0)
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    if (!active) return
    // ON THE COUNT'S OWN SECOND (10 Dec 2026, his sync report: the phone and the watch read seconds apart). A plain
    // interval starts whenever the screen did, so each second shows up to a whole interval late, and the watch's
    // ticker is late by a different amount. Given the count's anchor, each redraw lands just after the shown second
    // changes (watch-sync.ts nextAlignedDelay, the watch's own rule), so both change on the same moment.
    let aligned: ReturnType<typeof setTimeout> | null = null
    if (alignTo != null && Number.isFinite(alignTo)) {
      const next = () => { aligned = setTimeout(() => { setTick(t => t + 1); next() }, nextAlignedDelay(Date.now(), alignTo, intervalMs)) }
      next()
    } else tickRef.current = setInterval(() => setTick(t => t + 1), intervalMs)
    const resync = () => setTick(t => t + 1)
    document.addEventListener('visibilitychange', resync)
    window.addEventListener('pageshow', resync)
    window.addEventListener('focus', resync)
    return () => {
      if (tickRef.current) clearInterval(tickRef.current)
      tickRef.current = null
      if (aligned) clearTimeout(aligned)
      document.removeEventListener('visibilitychange', resync)
      window.removeEventListener('pageshow', resync)
      window.removeEventListener('focus', resync)
    }
  }, [active, intervalMs, alignTo])

  return tick
}
