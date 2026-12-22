// ---------------------------------------------------------------------------
// SOMETHING IN A LIST GOES, AND WHAT IS UNDER HIS THUMB STAYS PUT (22 Dec 2026, the finished rest row).
//
// The rest sits between set 2 and set 3. When it goes by itself, or because he tapped set 3's box, everything below it
// would jump up by its height at the moment his thumb is on its way there. So the next thing below is held where it is on
// the screen: the page is scrolled by exactly what was lost, in the same frame. Near the top of a page there is nothing
// to scroll back, so what is left over is kept as a gap until the next rest is drawn or the page moves on.
// ---------------------------------------------------------------------------

const held = new Set<HTMLElement>()

/** Lets go of any gap kept below a row that went. */
export function releaseHeldPlace(): void {
  for (const el of held) el.style.marginTop = ''
  held.clear()
}

/** The first drawn thing after `el` in the page: its next sibling, else its parent's, up to the page itself. */
function nextDrawnAfter(el: Element): HTMLElement | null {
  for (let at: Element | null = el; at && at !== document.body; at = at.parentElement) {
    for (let n = at.nextElementSibling; n; n = n.nextElementSibling) {
      if (n instanceof HTMLElement && n.getBoundingClientRect().height > 0 && getComputedStyle(n).position !== 'fixed') return n
    }
  }
  return null
}

function scrollerOf(el: Element): Element {
  for (let at = el.parentElement; at && at !== document.body; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight) return at
  }
  return document.scrollingElement ?? document.documentElement
}

/** Call while `el` is still in the page and about to leave it. Does nothing when `el` is below the screen. */
export function holdPlaceWithout(el: HTMLElement): void {
  const box = el.getBoundingClientRect()
  if (box.height === 0 || box.top >= window.innerHeight) return
  const below = nextDrawnAfter(el)
  if (!below) return
  const scroller = scrollerOf(el)
  const was = below.getBoundingClientRect().top
  // After the row has left, before the screen is painted.
  queueMicrotask(() => {
    if (!below.isConnected) return
    const moved = () => below.getBoundingClientRect().top - was
    if (Math.abs(moved()) < 0.5) return
    scroller.scrollBy({ top: moved(), behavior: 'instant' })
    if (moved() > -0.5) return
    held.add(below)
    // Twice, because margins that touch share their space: the second pass makes up what the first one lost.
    for (let i = 0; i < 2; i++) below.style.marginTop = `${parseFloat(getComputedStyle(below).marginTop) - moved()}px`
  })
}
