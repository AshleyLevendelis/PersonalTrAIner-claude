import { useEffect, useId, useRef } from 'react'
import { useActiveSession } from '@/hooks/useActiveSession'
import { useViewportInset } from '@/hooks/useViewportInset'
import { setInlineRestVisible } from '@/lib/inline-rest-presence'
import { restNextOf } from '@/lib/session-next'
import { TAB_BAR_HEIGHT_PX } from '@/components/BottomTabBar'
import { RestBar } from '@/components/RestBar'

// ---------------------------------------------------------------------------
// THE REST, UNDER THE SET JUST TICKED (tab polish, Exercise 2a, 31 Oct 2026).
//
// A VIEW OF THE ONE ENGINE, never a second timer: the deadline, the total, the
// ±15 and Skip are all useActiveSession's (the same ones BottomDock uses), so
// a reload mid-rest, another tab, or the dock all see the same countdown. The
// grid decides WHERE it sits (restBelongsToSet); this only draws it and says
// when it is in view, so the dock can stand aside rather than say it twice.
// ---------------------------------------------------------------------------

/** The rest that is running belongs under THIS working set: the same lift, and the set it leads into is the next one. Never after the last set (it leads into nothing). */
export function restBelongsToSet(
  rest: { restEndsAt: string | null; restLabel: string | null; restTargetSetNumber: number | null },
  exerciseName: string,
  setNumber: number,
): boolean {
  return !!rest.restEndsAt && rest.restLabel === exerciseName && rest.restTargetSetNumber === setNumber + 1
}

/**
 * `warmupOf`: a rest between two warm-ups of this lift, said as such ("Warm-up rest", then "Rest done · Warm-up 3").
 * THE SAME BOX WHEN IT IS OVER (22 Dec 2026): it used to say "Go / Set 3" for five minutes over three dead buttons. Now it
 * is the bar's finished words in the same place and height, a tap goes to that set, and it folds away by itself.
 */
export function InlineRest({ warmupOf }: { warmupOf?: string } = {}) {
  const { restRemainingMs, restTotalMs, restTargetSetNumber, restLabel, restNext, adjustRest, dismissRest, requestSetFocus } = useActiveSession()
  const ref = useRef<HTMLDivElement | null>(null)
  const id = useId()
  // CLEAR OF WHAT IS FIXED OVER THE PAGE: behind the keyboard, or the tab bar and the Log set button, it is on the page
  // and not on the screen, so the bar says it instead.
  const { insetPx, isKeyboardOpen } = useViewportInset()
  const coveredPx = isKeyboardOpen ? Math.round(insetPx) : TAB_BAR_HEIGHT_PX + 76

  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') {
      setInlineRestVisible(id, true)
      return () => setInlineRestVisible(id, false)
    }
    const io = new IntersectionObserver(([entry]) => setInlineRestVisible(id, entry.isIntersecting), { threshold: 0.6, rootMargin: `0px 0px -${coveredPx}px 0px` })
    io.observe(el)
    return () => { io.disconnect(); setInlineRestVisible(id, false) }
  }, [id, coveredPx])

  const next = restNextOf({ restNext, restLabel, restTargetSetNumber })
  return (
    <RestBar shape="row" testId="inline-rest" kind={warmupOf ? 'warmup' : 'working'} boxRef={ref}
      leftMs={restRemainingMs ?? 0} totalMs={restTotalMs} next={next} title={warmupOf ? 'Warm-up rest' : 'Rest'}
      onAdjust={adjustRest} onEnd={dismissRest}
      onGo={() => { if (next) requestSetFocus({ exerciseName: next.name, setNumber: next.set, warmup: next.kind === 'warmup' }); dismissRest() }} />
  )
}
