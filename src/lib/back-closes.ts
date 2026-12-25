// ---------------------------------------------------------------------------
// THE PHONE'S BACK CLOSES WHAT IS OPEN ON TOP (the Profile walk, 18 Nov 2026, finding P3).
//
// Profile and each of its sheets are drawn over the app, not at an address of their own, so the phone's Back (the
// button on Android, the edge swipe on an iPhone) knew nothing of them: with Profile open it went to the tab before,
// or left the app. Each open layer now has one step in the phone's history, and Back closes the top layer.
//
// THE RULE THAT SHAPES IT: THIS NEVER GOES BACK ON ITS OWN WHEN A LAYER IS CLOSED BY ITS OWN BUTTON. Going back is
// not instant, and Profile often closes in the same tap that sends him somewhere ("Open the list", a rebuild offer):
// a back fired at the close would land AFTER that move and undo it. So a layer closed by its own button leaves its
// step behind, spent. A spent step is never stacked on (the next layer to open takes it over), and a Back that only
// steps off one, or lands on one, is carried through, so he never presses Back and sees nothing happen.
//
// The stack is a small class over "something shaped like window.history", so the gate can drive it with a fake and
// every order of open, close and Back; the hook below binds one to the real window.
// ---------------------------------------------------------------------------
import { useEffect, useRef, useState } from 'react'
import { tabHash } from './app-route'

/** The part of window.history this needs. */
export interface BackHistory {
  readonly state: unknown
  pushState(state: unknown, unused: string): void
  replaceState(state: unknown, unused: string): void
  back(): void
}

/** `first`: Back is this layer's while it is open, whatever opened above it (the tour, over the screens it opens). */
interface Layer { id: number; close: () => void; first?: boolean }

const layerIdOf = (state: unknown): number | null => {
  const id = (state as { backLayer?: unknown } | null)?.backLayer
  return typeof id === 'number' ? id : null
}
/** An address he was at while a `first` layer was open: a Back lands on one of these, a move of the app's never does. */
const isUnderFirst = (state: unknown): boolean => (state as { underFirst?: unknown } | null)?.underFirst === true

export class BackStack {
  private layers: Layer[] = []
  private seq = 0
  /** True while he is sitting on a spent step: a layer closed by its own button, and nothing has moved since. */
  private onSpent = false
  /** A press that started on a spent step and has not yet taken its real step. */
  private owed = false
  /** The address he was at when the step he sits on was spent. */
  private spentAt = ''
  /**
   * `where` is the address now (location.href). It is how a MOVE is told from a BACK: see onBack.
   */
  constructor(private history: BackHistory, private where: () => string = () => '') {}

  private markSpent(): void { this.onSpent = true; this.spentAt = this.where() }

  /** A layer opened. Returns what to call when it closes by its own button (or unmounts). */
  open(close: () => void, first = false): () => void {
    const layer: Layer = { id: ++this.seq, close, first }
    if (first) this.markUnderFirst()
    const state = { ...((this.history.state as object | null) ?? {}), backLayer: layer.id }
    const onTop = layerIdOf(this.history.state)
    // A spent step on top is taken over, so spent steps never pile up. Not by a `first` layer: the step under its own has
    // to be one it marked, or a Back onto it reads as a move (the gear menu's spent step, under the tour).
    if (!first && onTop != null && !this.layers.some(l => l.id === onTop)) this.history.replaceState(state, '')
    else this.history.pushState(state, '')
    this.layers.push(layer)
    return () => {
      const at = this.layers.indexOf(layer)
      if (at === -1) return
      this.layers.splice(at, 1)
      if (layerIdOf(this.history.state) === layer.id) this.markSpent()
    }
  }

  /** The app moved to another address (a tab, the shopping list): he is no longer sitting on a spent step. */
  onNavigate(): void {
    this.onSpent = false
    if (this.layers.some(l => l.first)) this.markUnderFirst()
  }

  private markUnderFirst(): void {
    if (!isUnderFirst(this.history.state)) this.history.replaceState({ ...((this.history.state as object | null) ?? {}), underFirst: true }, '')
  }

  /**
   * The phone went back one step (popstate). Closes the top layer. With nothing open, a spent step is never
   * somewhere to stop: the press walks on through them, and a press that STARTED on one still owes the step Back
   * would have taken had the layer never been there.
   */
  onBack(): void {
    const arrived = layerIdOf(this.history.state)
    const leftSpent = this.onSpent
    this.onSpent = false
    const at = this.layers.map(l => !!l.first).lastIndexOf(true)
    // THE TOUR MOVES THE APP ITSELF (Next opens another tab), and the browser says popstate for that too: read as a Back,
    // the card he had just left came straight back. A move lands on a step nobody has been on; a Back never does.
    if (at !== -1 && !isUnderFirst(this.history.state)) return
    const top = this.layers.splice(at, 1)[0]
    if (top) {
      top.close()
      // He stepped off a spent step onto this layer's own. The layer is closed now, so he is sitting on a spent step
      // again. (Marked, not walked: a back fired from here would come round as a second press and close the next layer.)
      if (arrived === top.id) this.markSpent()
      return
    }
    // A MOVE IS NOT A BACK (found by the full sweep, 19 Nov 2026). The browser also sends popstate when the app
    // itself moves to another address (a tab tapped sets location.hash), and from a spent step that read as a Back:
    // the "owed" step was taken and the tab he had just tapped was undone, once after every Profile closed by its
    // own button. The two are told apart by where he lands. A layer's step never changes the address, so a real
    // Back off a spent step lands on the SAME address; a move lands on a new step at another one.
    if (leftSpent && arrived == null && this.where() !== this.spentAt) return
    if (leftSpent) this.owed = true
    if (arrived != null) { this.history.back(); return }
    if (this.owed) { this.owed = false; this.history.back() }
  }

  /** How many layers are open (for the gate). */
  get depth(): number { return this.layers.length }
}

/**
 * A LAYER THAT MAY REFUSE TO CLOSE (the lead's review, 29 Nov 2026: a dialog that stays open while a rebuild or a reset
 * runs lost its layer to Back, so the next Back went Home under it). Back asks it to close; when it is still open a
 * moment later, its layer goes back on the stack. Returns what to call when it really closes or unmounts.
 */
export function holdLayer(
  s: Pick<BackStack, 'open'>,
  isOpen: () => boolean,
  requestClose: () => void,
  later: (fn: () => void) => void = fn => { setTimeout(fn, 0) },
  first = false,
): () => void {
  let off: (() => void) | null = null
  let done = false
  const push = () => {
    off = s.open(() => {
      off = null
      requestClose()
      later(() => { if (!done && !off && isOpen()) push() })
    }, first)
  }
  push()
  return () => { done = true; off?.(); off = null }
}

let stack: BackStack | null = null
const theStack = (): BackStack => {
  if (!stack) {
    stack = new BackStack(window.history, () => window.location.href)
    const s = stack
    // popstate fires before hashchange on a Back, so a Back is read before the move it causes clears the flag.
    window.addEventListener('popstate', () => s.onBack())
    window.addEventListener('hashchange', () => s.onNavigate())
  }
  return stack
}

/** While `open`, the phone's Back calls `close` (once, for the top layer only). */
export function useBackCloses(open: boolean, close: () => void): void {
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    if (!open) return
    return theStack().open(() => closeRef.current())
  }, [open])
}

/**
 * BACK STEPS THROUGH IT, AND NEVER PAST IT (23 Dec 2026: with the tour up, Back left the app, or walked the tabs behind it
 * while its card stayed). While `open`, every Back is `step`'s, above any sheet or menu opened since; it goes when `open` does.
 */
export function useBackSteps(open: boolean, step: () => void): void {
  const stepRef = useRef(step)
  stepRef.current = step
  const openRef = useRef(open)
  openRef.current = open
  useEffect(() => {
    if (!open) return
    return holdLayer(theStack(), () => openRef.current, () => stepRef.current(), undefined, true)
  }, [open])
}

// ---------------------------------------------------------------------------
// THE PHONE APP'S BACK BUTTON (his device test, 29 Nov 2026, B4, and the lead's review S1-S2). Android's convention:
// Back closes the top layer, otherwise goes to Home, otherwise leaves the app. The native shell asks this page
// (window.__ptBack, android/.../MainActivity.java) and leaves the app only on "exit". It never walks the tab history:
// on Home after launch (where the app's first hash already sits on a step) Back leaves, and a step spent by a sheet
// closed with its own button never eats a press.
// ---------------------------------------------------------------------------

/** What the phone's Back did: closed something or went Home ("handled"), or there was nothing left ("exit"). */
export type PhoneBack = 'handled' | 'exit'

/** The decision, over the parts it touches, so the gate can drive it. */
function phoneBackOn(
  s: Pick<BackStack, 'depth'> | null,
  history: Pick<BackHistory, 'back'>,
  location: { hash: string; replace(url: string): void },
): PhoneBack {
  // A layer open: take its step back, and popstate closes it (onBack), exactly as a browser Back does.
  if (s && s.depth > 0) { history.back(); return 'handled' }
  // Any other screen: Home, in place of where he is (no new step to walk back through).
  const home = tabHash('dashboard')
  if (location.hash !== home) { location.replace(home); return 'handled' }
  return 'exit'
}

/** The phone's Back, on this page. */
function phoneBack(): PhoneBack {
  return phoneBackOn(stack, window.history, window.location)
}

/** Phone app only (main.tsx): the native shell's Back asks window.__ptBack. */
export function installPhoneBack(): void {
  (window as unknown as { __ptBack?: () => PhoneBack }).__ptBack = phoneBack
}

/**
 * EVERY DIALOG, MENU AND PICKER CLOSES ON BACK (his device check, 29 Nov 2026: Back with a meal sheet open jumped to
 * Home, and with the gear menu open closed the app). The shared Radix wrappers (ui/dialog, ui/dropdown-menu,
 * ui/select) call this with their own props, so every one of them is a layer while open, controlled or not, and its
 * own close handler runs on Back. A controlled one with no onOpenChange is not meant to be closed (the tour holds the
 * gear menu open) and takes no step.
 */
export function useBackClosesOpenState(
  p: { open?: boolean; defaultOpen?: boolean; onOpenChange?: (open: boolean) => void },
): { open: boolean | undefined; onOpenChange: (open: boolean) => void } {
  const controlled = p.open !== undefined
  const [inner, setInner] = useState(p.defaultOpen ?? false)
  const open = controlled ? p.open! : inner
  const onOpenChange = (next: boolean) => {
    if (!controlled) setInner(next)
    p.onOpenChange?.(next)
  }
  // Held, not merely opened: a dialog that refuses the close (a rebuild running) keeps its layer.
  const openRef = useRef(open)
  openRef.current = open
  const closeRef = useRef(onOpenChange)
  closeRef.current = onOpenChange
  const active = open && (!controlled || !!p.onOpenChange)
  useEffect(() => {
    if (!active) return
    return holdLayer(theStack(), () => openRef.current, () => closeRef.current(false))
  }, [active])
  return { open, onOpenChange }
}
