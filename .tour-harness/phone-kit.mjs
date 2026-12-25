// ---------------------------------------------------------------------------
// THE WHOLE APP, USED AS A PHONE IS (23 Dec 2026): the helpers the phone tester's drivers were written with, for the
// drivers that keep what they found (verify:own-day, verify:phone-faults, verify:sign-out-push). On driver-kit.mjs: the
// database is kept when the app is closed and opened (?persist), the clock runs, the network can go and come back, and
// the text can be large.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

export async function openPhone({ port, name, query = '', width = 390, height = 844, font = null, before = '', timeoutMs = 600_000 }) {
  const d = await startDriver({ port, page: 'app-boot.html', name, width, height, timeoutMs })
  const { send, ev, wait, go, until, clickAt, shoot } = d
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (sessionStorage.getItem('harness_font')) new MutationObserver((_, o) => { if (document.documentElement) { document.documentElement.style.fontSize = sessionStorage.getItem('harness_font') + 'px'; o.disconnect() } }).observe(document, { childList: true })
    if (sessionStorage.getItem('harness_net') === 'down') { window.__netDown = true; Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }) }
    window.__setNet = up => { sessionStorage.setItem('harness_net', up ? 'up' : 'down'); window.__netDown = !up; Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => up }); dispatchEvent(new Event(up ? 'online' : 'offline')) }
    ${font ? `sessionStorage.setItem('harness_font', '${font}')` : ''}
    ${before}
  ` })
  const T = id => `document.querySelector('[data-testid="${id}"]')`
  const byText = (re, scope = 'document') => `[...${scope}.querySelectorAll('button,[role="button"],a,[role="tab"],[role="menuitem"]')].filter(b => b.getClientRects().length).find(b => ${re}.test((b.innerText || '').trim()) || ${re}.test(b.getAttribute('aria-label') || ''))`
  const target = t => (t instanceof RegExp ? byText(t) : /^[a-z0-9-]+$/i.test(t) ? T(t) : t)
  /** Taps a test id, a button by its words (a RegExp), or any element expression. Says when there was nothing to tap. */
  const tap = async (t, ms = 700) => { const ok = await clickAt(target(t)); if (!ok) console.log(`      (nothing to tap: ${String(t).slice(0, 90)})`); await wait(ms); return ok }
  const has = t => ev(`!!(${target(t)})`)
  const text = (sel = 'document.body') => ev(`(${sel})?.innerText?.replace(/\\s*\\n+\\s*/g, ' | ') ?? ''`)
  const shot = async n => { await wait(200); await shoot(n) }
  const ready = async () => { await until(() => ev(`!!(${T('home-so-far')}) || !!document.querySelector('nav')`), v => v === true, 120); await wait(1800) }
  const notNow = async () => { if (await has(/^Not now$/)) await tap(/^Not now$/, 400) }
  let q = query
  const boot = async (extra = '') => { await go(`${q}&persist${extra}`); await ready(); await notNow() }
  /** Close the app and open it again: `ahead` seconds later, with anything more in the address. */
  const reopen = async ({ ahead = 0, extra = '' } = {}) => {
    if (ahead) await ev(`window.__clockAhead(${ahead})`)
    await wait(400)
    q = q.replace('&clear-storage', '')
    await boot(extra)
  }
  const tab = async t => { await ev(`location.hash = '#/tab/${t}'`); await wait(1500) }
  const db = table => ev(`window.__fakeDb?.['${table}'] ?? []`)
  const type = async (sel, value) => { await ev(`(() => { const i = ${sel}; if (!i) return; const set = Object.getOwnPropertyDescriptor(i.constructor.prototype, 'value').set; i.focus(); set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event('input', { bubbles: true })) })()`); await wait(300) }
  const back = async () => { const r = await ev(`window.__ptBack ? window.__ptBack() : 'none'`); await wait(800); return r }
  const net = async up => { await ev(`window.__setNet(${up})`); await wait(400) }
  const size = async (w, h) => { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await wait(600) }
  const setFont = async px => { await ev(`(() => { ${px ? `sessionStorage.setItem('harness_font', '${px}'); document.documentElement.style.fontSize = '${px}px'` : `sessionStorage.removeItem('harness_font'); document.documentElement.style.fontSize = ''`} })()`); await wait(400) }
  return { ...d, setQuery: x => { q = x }, T, byText, tap, has, text, shot, notNow, boot, reopen, tab, db, type, back, net, size, setFont }
}
