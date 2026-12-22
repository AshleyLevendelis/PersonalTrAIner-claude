import { useEffect, useLayoutEffect, useRef } from 'react'
import { takeOpenAt, type Route } from '@/lib/app-route'

// ---------------------------------------------------------------------------
// EACH TAB KEEPS ITS OWN PLACE (22 Dec 2026). The page itself scrolls and every tab shares it, so Exercise read half-way
// down opened Nutrition half-way down. A first visit opens at the top, coming back returns to where he left it, and a
// screen inside a tab (the program, the shopping list) always opens at the top. A link that opens one thing (a day from
// Home) opens at the top too, and anything that scrolls to its own section afterwards wins.
// ---------------------------------------------------------------------------

/** The screen the page's scroll belongs to. Only a tab's own page is remembered. */
function scrollPlace(route: Route): { key: string; remembered: boolean } {
  return route.kind === 'tab' ? { key: route.tab, remembered: true } : { key: route.kind, remembered: false }
}

export function useTabScroll(route: Route): void {
  const { key, remembered } = scrollPlace(route)
  const place = useRef<string | null>(null)
  const kept = useRef(new Map<string, number>())

  useEffect(() => {
    // The app keeps the places itself: the browser's own guess on Back would land on another tab's number.
    try { window.history.scrollRestoration = 'manual' } catch { /* an old webview: the browser's own guess stands */ }
    const note = () => { if (place.current) kept.current.set(place.current, window.scrollY) }
    window.addEventListener('scroll', note, { passive: true })
    return () => window.removeEventListener('scroll', note)
  }, [])

  useLayoutEffect(() => {
    const first = place.current === null
    place.current = key
    const asked = takeOpenAt()
    // Read once: a page still too short reports a smaller place as it is scrolled.
    const his = first || !remembered || asked ? 0 : kept.current.get(key) ?? 0
    // Where the page should be: his own place, a section a link asked for, or the top.
    const want = (): number => {
      const section = asked === 'meals' ? document.querySelector('[data-meals-header]') : null
      if (section) return Math.max(0, window.scrollY + section.getBoundingClientRect().top - 16)
      return his
    }
    if (first && window.scrollY === 0 && !asked) return
    window.scrollTo(0, want())
    if (asked === 'top' || (want() === 0 && !asked)) return
    // A tab builds itself as its data arrives, so the page can still be too short for his place, or a section can move
    // down. Hold it for a moment, and let go as soon as he (or anything else) moves the page.
    let at = window.scrollY
    let live = true
    const stop = () => { live = false; grown.disconnect(); clearTimeout(end); for (const e of HIS_HANDS) window.removeEventListener(e, stop) }
    const grown = new ResizeObserver(() => {
      if (!live) return
      if (Math.abs(window.scrollY - at) > 2) return stop()
      window.scrollTo(0, want())
      at = window.scrollY
    })
    const end = setTimeout(stop, 1500)
    for (const e of HIS_HANDS) window.addEventListener(e, stop, { passive: true })
    grown.observe(document.body)
    return stop
  }, [key, remembered])
}

const HIS_HANDS = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const

/** Tapping the tab he is already on: back to the top. */
export function scrollTabToTop(): void {
  window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
}
