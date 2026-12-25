// ---------------------------------------------------------------------------
// Gate: the phone's Back closes what is open on top (the Profile walk, 18 Nov 2026, finding P3).
//
// verify:profile-back drives the real Profile in a browser with the browser's own history. This holds what one
// driver cannot walk: every order of open, close-by-button, Back and a move to another tab, against a fake history
// that behaves as a browser's does (a back is NOT instant: it lands after the code that asked for it has finished).
// The property throughout is the one he would feel: a press of Back does exactly one visible thing.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { BackStack, holdLayer, type BackHistory } from '../src/lib/back-closes'

let ran = 0
let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}

/** A browser's history, small: entries with an address and a state, a position, and backs that land later. */
class FakeHistory implements BackHistory {
  entries: { hash: string; state: unknown }[] = [{ hash: '#/tab/home', state: null }]
  at = 0
  private queued = 0
  stack!: BackStack
  /** Presses that ran off the front of the history (he left the app). */
  left = 0
  get state() { return this.entries[this.at].state }
  get hash() { return this.entries[this.at].hash }
  pushState(state: unknown) { this.entries = [...this.entries.slice(0, this.at + 1), { hash: this.hash, state }]; this.at++ }
  replaceState(state: unknown) { this.entries[this.at] = { hash: this.hash, state } }
  back() { this.queued++ }
  /**
   * The app moves to another address (location.hash = ...): a new entry, then POPSTATE, then hashchange. The popstate
   * is what a browser really sends on a move, and this fake left it out until 19 Nov 2026, so "closed by its own
   * button, then a tab tapped" passed here while the real app undid the tap. A fake must fire what the browser fires.
   */
  go(hash: string) {
    if (hash === this.hash) return
    this.entries = [...this.entries.slice(0, this.at + 1), { hash, state: null }]; this.at++
    this.stack.onBack()
    this.stack.onNavigate()
    this.settle()
  }
  /** Everything asked for lands, each as a browser would deliver it: popstate, then hashchange if the address moved. */
  settle() {
    while (this.queued > 0) {
      this.queued--
      if (this.at === 0) { this.left++; continue }
      const from = this.hash
      this.at--
      this.stack.onBack()
      if (this.hash !== from) this.stack.onNavigate()
    }
  }
  /** He presses Back once. */
  press() { this.back(); this.settle() }
}

// TWO places before the tab he is on, so a press that walks back one step too many lands somewhere visibly wrong.
const BEFORE = ['#/tab/tools', '#/tab/exercise']
const fresh = (before: string[] = []) => {
  const h = new FakeHistory()
  const s = new BackStack(h, () => h.hash)
  h.stack = s
  // Somewhere he was before: so "where Back would have gone" is a real place, not the edge of the app.
  h.entries = [...before.map(hash => ({ hash, state: null })), { hash: '#/tab/home', state: null }]
  h.at = h.entries.length - 1
  return { h, s }
}
/** A layer that records being closed, and can be closed by its own button. */
const layer = (s: BackStack, log: string[], name: string) => {
  const release = s.open(() => { log.push(name); release() })
  return { byButton: release }
}

console.log('\n1. Back closes the top layer, one a press')
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  layer(s, log, 'profile')
  check('opening Profile adds one step, at the same address', h.entries.length === 4 && h.hash === '#/tab/home', h.entries.length)
  h.press()
  check('Back closes Profile', log.join() === 'profile' && s.depth === 0, log)
  check('...and he is still on the tab he was on', h.hash === '#/tab/home' && h.left === 0, h.hash)
  h.press()
  check('the next Back goes where Back always went', h.hash === '#/tab/exercise' && log.length === 1, h.hash)
}
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  layer(s, log, 'profile'); layer(s, log, 'sheet')
  h.press()
  check('with a sheet open over Profile, Back closes the sheet only', log.join() === 'sheet' && s.depth === 1, log)
  h.press()
  check('...and the next Back closes Profile', log.join() === 'sheet,profile' && s.depth === 0 && h.hash === '#/tab/home', log)
  h.press()
  check('...and the one after leaves the tab, as it always did', h.hash === '#/tab/exercise' && log.length === 2, h.hash)
}

console.log('\n2. Closed by its own button: Back is never a press that does nothing')
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  layer(s, log, 'profile').byButton()
  check('closing by the button asks the phone for nothing (a back here could undo the move that follows)', h.at === 3 && s.depth === 0, h.at)
  h.press()
  check('ONE press of Back then goes where it would have gone had Profile never been open', h.hash === '#/tab/exercise' && log.length === 0, { hash: h.hash, at: h.at })
}
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  const p = layer(s, log, 'profile'); const sh = layer(s, log, 'sheet')
  sh.byButton()
  h.press()
  check('sheet closed by its arrow, then Back: Profile closes on that one press', log.join() === 'profile' && s.depth === 0 && h.hash === '#/tab/home', log)
  h.press()
  check('...and the next press leaves the tab (no dead press in between)', h.hash === '#/tab/exercise', { hash: h.hash, at: h.at })
  void p
}
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  const p = layer(s, log, 'profile'); const sh = layer(s, log, 'sheet')
  // Profile closed with a sheet still open (the X): both go in one tap.
  p.byButton(); sh.byButton()
  h.press()
  check('Profile and its sheet closed together, then ONE Back: he leaves the tab', h.hash === '#/tab/exercise' && log.length === 0, { hash: h.hash, at: h.at })
}
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  for (let i = 0; i < 5; i++) layer(s, log, 'profile').byButton()
  check('opened and closed five times: the steps do not pile up', h.entries.length === 4, h.entries.length)
  h.press()
  check('...and one Back still leaves the tab', h.hash === '#/tab/exercise', h.hash)
}
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  layer(s, log, 'profile').byButton()
  layer(s, log, 'profile')
  check('opened again after a close by the button: one layer, no extra step', s.depth === 1 && h.entries.length === 4, h.entries.length)
  h.press()
  check('...Back closes it', log.join() === 'profile' && h.hash === '#/tab/home')
}

console.log('\n3. A close that sends him somewhere is never undone')
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  // "Open the list" on Profile: the layer closes and the app moves, in one tap.
  layer(s, log, 'profile').byButton()
  h.go('#/nutrition/grocery')
  h.settle()
  check('Profile closes and the app moves: he is where he was sent', h.hash === '#/nutrition/grocery' && h.left === 0, h.hash)
  h.press()
  check('Back from there returns to the tab he came from, in one press', h.hash === '#/tab/home' && h.entries[h.at].state === null, { hash: h.hash, state: h.entries[h.at].state })
  h.press()
  check('...and the next goes on back, not round again', h.hash === '#/tab/exercise', h.hash)
}
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  layer(s, log, 'profile').byButton()
  h.go('#/tab/nutrition'); h.go('#/tab/tools')
  h.press()
  check('two moves after a close by the button: Back goes back ONE of them', h.hash === '#/tab/nutrition', h.hash)
}
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  layer(s, log, 'profile').byButton()
  h.go('#/tab/nutrition')
  layer(s, log, 'profile')
  h.press()
  check('opened again on another tab: Back closes it and stays on that tab', log.join() === 'profile' && h.hash === '#/tab/nutrition', { log, hash: h.hash })
  h.press()
  check('...then one Back returns to the first tab, past the old spent step', h.hash === '#/tab/home' && h.entries[h.at].state === null, { hash: h.hash, state: h.entries[h.at].state })
}

console.log('\n4. Three deep, and the edge of the app')
{
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  layer(s, log, 'profile'); layer(s, log, 'sheet'); const inner = layer(s, log, 'inner')
  inner.byButton()
  h.press()
  check('innermost closed by its button, then Back: the sheet closes, Profile stays', log.join() === 'sheet' && s.depth === 1, log)
  h.press()
  check('...next Back closes Profile', log.join() === 'sheet,profile' && s.depth === 0, log)
  h.press()
  check('...next leaves the tab', h.hash === '#/tab/exercise', h.hash)
}
{
  const { h, s } = fresh()
  const log: string[] = []
  layer(s, log, 'profile')
  h.press()
  check('at the first screen of the app, Back with Profile open closes Profile and stays in the app', log.join() === 'profile' && h.left === 0)
  h.press()
  check('...and only the next Back leaves', h.left === 1, h.left)
}

console.log('\n4b. Closed by its own button, THEN he taps a tab: the tap stands (found by the full sweep, 19 Nov 2026)')
{
  // The browser sends popstate for a MOVE as well as for a Back. From a spent step that read as a Back: the step
  // "owed" was taken and the tab he had just tapped was undone.
  const { h, s } = fresh(BEFORE)
  const log: string[] = []
  const p = layer(s, log, 'profile')
  p.byButton()
  h.go('#/tab/nutrition')
  check('the app is on the tab he tapped, not bounced back', h.hash === '#/tab/nutrition' && h.at === h.entries.length - 1, { hash: h.hash, at: h.at, of: h.entries.length })
  check('...nothing was closed, and he did not leave the app', log.length === 0 && h.left === 0, { log, left: h.left })
  h.press()
  check('one Back from there returns to the tab he was on (the spent step is walked through)', h.hash === '#/tab/home' && h.state === null, { hash: h.hash, state: h.state })
  h.press()
  check('...and the next goes to the tab before that, as if Profile had never been opened', h.hash === BEFORE[1], h.hash)
}
{
  // THE OTHER HALF: a REAL Back off a spent step still takes the step it owes (the same address is how it is known).
  const { h, s } = fresh(BEFORE)
  const p = layer(s, [], 'profile')
  p.byButton()
  h.press()
  check('a real Back off a spent step is still ONE press to the tab before (not a press that does nothing)', h.hash === BEFORE[1], h.hash)
}
{
  // Twice over: closed by its button, a tab tapped, opened and closed again, another tab tapped.
  const { h, s } = fresh(BEFORE)
  layer(s, [], 'profile').byButton()
  h.go('#/tab/nutrition')
  layer(s, [], 'profile').byButton()
  h.go('#/tab/exercise')
  check('every tap after a close stands, however many times', h.hash === '#/tab/exercise' && h.left === 0, { hash: h.hash, left: h.left })
}

console.log('\n4b. A dialog that refuses to close keeps its layer (the lead\'s review, 29 Nov 2026: rebuilding, resetting)')
{
  const { h, s } = fresh(BEFORE)
  // A dialog over Home that refuses every close while "busy", then accepts once the work is done.
  let open = true, busy = true, asked = 0
  const queue: (() => void)[] = []
  const release = holdLayer(s, () => open, () => { asked++; if (!busy) { open = false; release() } }, fn => queue.push(fn))
  const flush = () => { while (queue.length) queue.shift()!() }
  h.press(); flush()
  check('Back asks the busy dialog to close, and it stays open', asked === 1 && open, { asked, open })
  check('...its layer is back on the stack, so it is still the top layer', s.depth === 1, s.depth)
  h.press(); flush()
  check('...the next Back asks it again, never going Home under it', asked === 2 && open && h.hash === '#/tab/home' && s.depth === 1, { asked, hash: h.hash, depth: s.depth })
  busy = false
  h.press(); flush()
  check('once it is free, Back closes it and its layer goes', asked === 3 && !open && s.depth === 0, { asked, open, depth: s.depth })
  h.press()
  check('...and the next Back goes where Back goes, one step', h.hash === '#/tab/exercise' && h.left === 0, { hash: h.hash, left: h.left })
}
{
  // A dialog that accepts at once never comes back, and one closed by its own button while a re-push waits stays closed.
  const { h, s } = fresh(BEFORE)
  let open = true
  const queue: (() => void)[] = []
  const release = holdLayer(s, () => open, () => { open = false }, fn => queue.push(fn))
  h.press(); queue.splice(0).forEach(f => f()); release()
  check('a dialog that closes on Back is not put back', s.depth === 0 && !open, s.depth)
  const g = fresh(BEFORE)
  let open2 = true
  const q2: (() => void)[] = []
  const release2 = holdLayer(g.s, () => open2, () => { /* refuses */ }, fn => q2.push(fn))
  g.h.press()
  release2() // unmounted (or no longer closable) while the re-push waits, though the dialog still reads open
  q2.splice(0).forEach(f => f())
  check('...and one that went away before the re-push is not put back', g.s.depth === 0 && open2, g.s.depth)
}

console.log('\n5. Who uses it (source; the driver proves it on the real screen)')
{
  const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
  const lib = strip(readFileSync('src/lib/back-closes.ts', 'utf8'))
  const closeBody = lib.slice(lib.indexOf('return () => {'), lib.indexOf('onNavigate()'))
  check('a close by its own button never asks the phone to go back', !/history\.back\(|history\.go\(/.test(closeBody), closeBody.slice(0, 120))
  check('the stack listens for the phone going back and for the app moving', /addEventListener\('popstate'/.test(lib) && /addEventListener\('hashchange'/.test(lib))
  // EVERY OVERLAY IS A LAYER (his device test, 29 Nov 2026: Back on a meal sheet went Home, on the gear menu it left
  // the app). The Radix roots register in one place, so a new Dialog, menu or picker cannot forget; the hand-made
  // overlays register themselves.
  check('the shared open-state hook holds the layer (a refused close keeps it)', /export function useBackClosesOpenState[\s\S]*?const active = open && \(!controlled \|\| !!p\.onOpenChange\)[\s\S]*?return holdLayer\(theStack\(\), \(\) => openRef\.current, \(\) => closeRef\.current\(false\)\)/.test(lib))
  for (const f of ['dialog', 'dropdown-menu', 'select']) {
    const ui = strip(readFileSync(`src/components/ui/${f}.tsx`, 'utf8'))
    check(`ui/${f}: its Root goes through the hook and hands Radix its open state`, /useBackClosesOpenState\(/.test(ui) && /open=\{state\.open\}/.test(ui) && /onOpenChange=\{state\.onOpenChange\}/.test(ui))
  }
  const profile = strip(readFileSync('src/components/ProfileScreen.tsx', 'utf8'))
  check('Profile (a Dialog) does not register itself a second time', !/useBackCloses\(open, /.test(profile))
  check('...and the sheet open over it is its own layer', /useBackCloses\(open && sheet != null, \(\) => setSheet\(null\)\)/.test(profile))
  const meal = strip(readFileSync('src/components/MealPlan.tsx', 'utf8'))
  check('the meal sheet is a layer, closed as the scrim closes it', /useBackCloses\(sheetOpen, onToggle\)/.test(meal))
  const email = strip(readFileSync('src/components/EmailPrompt.tsx', 'utf8'))
  check('the email prompt is a layer (Back is "Not now")', /useBackCloses\(true, done \? onClose : notNow\)/.test(email))
  for (const [f, closeName] of [['OwnWorkoutSheet', 'close'], ['OwnPlanEditor', 'onClose']] as const) {
    const src = strip(readFileSync(`src/components/exercise/${f}.tsx`, 'utf8'))
    const own = src.indexOf(`useBackCloses(true, ${closeName})`)
    const pick = src.indexOf('useBackCloses(picking != null, () => setPicking(null))')
    check(`${f} is a layer, and its exercise picker one above it`, own > 0 && pick > own, { own, pick })
  }
}

console.log('\n4e. The tour: every Back is its, one stop at a time, and the moves it makes itself are not Backs (23 Dec 2026)')
{
  const { h, s } = fresh(BEFORE)
  // Opened from the gear's menu, closed by its own tap: a spent step is what the tour opens on.
  layer(s, [], 'menu').byButton()
  const TABS = ['#/tab/home', '#/tab/home', '#/tab/nutrition', '#/tab/exercise', '#/tab/home']
  let stop = 0, open = true
  const steps: number[] = []
  const later: (() => void)[] = []
  const settle = () => { while (later.length) later.shift()!() }
  const off = holdLayer(s, () => open, () => { steps.push(stop); if (stop === 0) { open = false; off() } else { stop--; h.go(TABS[stop]) } }, fn => { later.push(fn) }, true)
  const next = () => { stop++; h.go(TABS[stop]); settle() }
  next(); next()
  check('Next opens Nutrition: the card stays on its stop', stop === 2 && steps.length === 0 && h.hash === '#/tab/nutrition', { stop, steps })
  next(); next()
  check('...and on to Exercise, and back Home by a move: still no Back', stop === 4 && steps.length === 0 && h.hash === '#/tab/home', { stop, steps, hash: h.hash })
  const press = () => { h.press(); settle() }
  press()
  check('Back is one stop back, on that stop\'s tab', stop === 3 && h.hash === '#/tab/exercise', { stop, hash: h.hash })
  const sheet: string[] = []
  layer(s, sheet, 'sheet')
  press()
  check('...with a sheet of the stop\'s own open on top too: the tour still goes back exactly one', stop === 2 && h.hash === '#/tab/nutrition', { stop, sheet, hash: h.hash })
  press(); press()
  check('...down to the first card', stop === 0 && open && h.left === 0, { stop, open, left: h.left })
  press()
  check('...where Back closes it, still in the app', !open && h.left === 0, { open, left: h.left })
}
{
  // The first cards are all on Home: every Back is taken from the steps the tour made for itself.
  const { h, s } = fresh(BEFORE)
  layer(s, [], 'menu').byButton()
  let stop = 3, open = true
  const later: (() => void)[] = []
  const off = holdLayer(s, () => open, () => { if (stop === 0) { open = false; off() } else stop-- }, fn => { later.push(fn) }, true)
  const seen: number[] = []
  for (let i = 0; i < 4; i++) { h.press(); while (later.length) later.shift()!(); seen.push(open ? stop : -1) }
  check('Back four times on Home, the tour opened from the menu: 2, 1, first card, closed, still on Home', seen.join() === '2,1,0,-1' && h.hash === '#/tab/home' && h.left === 0, { seen, hash: h.hash })
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`\n${failures} FAILED`); process.exit(1) }
console.log('\nALL PASSED')
