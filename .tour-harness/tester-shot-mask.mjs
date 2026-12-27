// verify:tester-shot-mask — A REPORT'S PICTURE LEAVES OUT WHAT IT PROMISES TO, IN A REAL CAPTURE (11 Dec 2026, the lead's
// review of reports-as-issues). The whole app (app-boot.html), a tester, and the app's OWN capture (TesterReport's
// captureScreen, html-to-image, no stub), decoded in the page and read pixel by pixel:
//   A. Profile with a knee injury and his weight on show: the stat strip (weight) and the Injuries & health sheet come
//      out blank (flat colour), and the SAME capture with the private mark taken off shows their text: so the check
//      sees text where there is text, and the blank is the mask, not an empty region.
//   B. The chat's message box with words typed in it: blank, and with the mask taken off, the words show.
//   C. The account sheet open: no picture is taken at all.
// "Blank" is read as the spread of brightness in the region (a standard deviation): a flat fill is near 0, text on a
// panel is well above. Each threshold is printed with its reading. Every check runs every time. PORT 9994.
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9994, page: 'app-boot.html', name: 'tester-shot-mask', timeoutMs: 300_000 })
const { ev, check, wait, go, until, clickAt, shoot, finish } = d

// The app's own capture, from the module the app itself loaded (same URL, so the same instance).
const CAPTURE = `(async () => {
  const url = performance.getEntriesByType('resource').map(e => e.name).find(n => /\\/TesterReport-[^/]*\\.js$/.test(n))
  if (!url) return 'no-module'
  const m = await import(url)
  const shot = await m.captureScreen()
  return shot ?? 'none'
})()`
// Brightness spread inside each element's box (inset 6px), read from the decoded JPEG.
const stats = (shotExpr, selectors) => ev(`(async () => {
  const shot = ${shotExpr}
  if (!shot || !shot.startsWith('data:image')) return null
  const img = new Image(); img.src = shot; await img.decode()
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
  const x = c.getContext('2d'); x.drawImage(img, 0, 0)
  const k = img.width / window.innerWidth
  return ${JSON.stringify(selectors)}.map(sel => {
    const el = document.querySelector(sel)
    if (!el) return { sel, missing: true }
    const r = el.getBoundingClientRect()
    const x0 = Math.max(0, Math.round((r.left + 6) * k)), y0 = Math.max(0, Math.round((r.top + 6) * k))
    const w = Math.max(1, Math.round((Math.min(r.right, window.innerWidth) - r.left - 12) * k)), h = Math.max(1, Math.round((Math.min(r.bottom, window.innerHeight) - r.top - 12) * k))
    const px = x.getImageData(x0, y0, w, h).data
    let n = 0, s = 0, s2 = 0
    for (let i = 0; i < px.length; i += 4) { const l = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]; n++; s += l; s2 += l * l }
    const mean = s / n
    return { sel, sd: Math.round(Math.sqrt(Math.max(0, s2 / n - mean * mean)) * 10) / 10, w, h }
  })
})()`)
const BLANK = 6 // a flat fill under JPEG noise reads 0-3; a line of text on a panel reads well over 15
const TEXT = 12

const setValue = (sel, v) => ev(`(() => { const t = ${sel}; if (!t) return false; const proto = t.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(t, ${JSON.stringify(v)}); t.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const openProfile = async () => {
  await clickAt(`document.querySelector('[aria-label="Profile and settings"]')`); await wait(400)
  await ev(`[...document.querySelectorAll('[role="menuitem"]')].find(m => /^Profile$/.test((m.textContent || '').trim()))?.click()`)
  await until(() => ev(`!!document.querySelector('[data-profile-page]')`), v => v === true, 40)
  await wait(500)
}
const closeProfile = async () => { await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`); await wait(500) }
// The same capture with one mark taken off (and put back), so a blank reading cannot be an empty region.
const unmasked = async (sel, attr, selectors) => {
  await ev(`(() => { const e = document.querySelector('${sel}'); if (e) { e.dataset.__was = '1'; '${attr}'.split(' ').forEach(a => e.removeAttribute(a)) } })()`)
  const out = await stats(`await ${CAPTURE}`, selectors)
  await ev(`(() => { const e = document.querySelector('[data-__was]'); if (e) { '${attr}'.split(' ').forEach(a => e.setAttribute(a, '')); delete e.dataset.__was } })()`)
  return out
}

console.log('\n  SET-UP: a tester with a knee on the injuries list')
await go('&slow=0&clear-storage&session-day&knee-injury')
await until(() => ev(`!!document.querySelector('[data-testid="home-so-far"]')`), v => v === true, 120)
await wait(1200)
await ev(`[...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Not now')?.click()`)
await openProfile()
await clickAt(`document.querySelector('[data-profile-row="Help test the app"]')`)
await until(() => ev(`!!document.querySelector('[data-tester-toggle="turn-on"]')`), v => v === true, 40)
await clickAt(`document.querySelector('[data-tester-toggle="turn-on"]')`)
await until(() => ev(`window.__fakeDb?.fitness_profiles?.[0]?.tester_since ?? null`), v => !!v, 40)
await closeProfile()
await until(() => ev(`!!document.querySelector('[data-tester-report-open]')`), v => v === true, 30)
const mod = await until(() => ev(`!!performance.getEntriesByType('resource').find(e => /\\/TesterReport-[^/]*\\.js$/.test(e.name))`), v => v === true, 30)
check('0. the app has loaded its own capture (the real one, not a stub)', mod === true && (await ev(`typeof globalThis.__testerScreenshotForTest`)) === 'undefined')

console.log('\n  A. PROFILE: the weight and the injuries sheet')
await openProfile()
const weightShown = await ev(`document.querySelector('[data-profile-stats]')?.innerText ?? ''`)
check('A0. the weight is on show in the stat strip', /\d/.test(weightShown) && /kg now/.test(weightShown), weightShown)
const a1 = await stats(`await ${CAPTURE}`, ['[data-profile-stats]'])
const a1u = await unmasked('[data-profile-stats]', 'data-tester-private', ['[data-profile-stats]'])
check(`A1. the stat strip (his weight) comes out blank (spread ${a1?.[0]?.sd}, under ${BLANK})`, a1?.[0]?.sd < BLANK, a1)
check(`A2. ...and with the private mark off, the same capture shows its figures (spread ${a1u?.[0]?.sd}, over ${TEXT})`, a1u?.[0]?.sd > TEXT, a1u)
await clickAt(`document.querySelector('[data-profile-row="Injuries & health"]') ?? [...document.querySelectorAll('[data-profile-row]')].find(r => /Injuries/.test(r.textContent || ''))`)
await until(() => ev(`!!document.querySelector('[data-profile-sheet="injuries"]')`), v => v === true, 40)
await wait(500)
const kneeOn = await ev(`/knee/i.test(document.querySelector('[data-profile-sheet="injuries"]')?.innerText ?? '')`)
check('A3. the Injuries & health sheet is open with the knee in it', kneeOn === true)
const a4 = await stats(`await ${CAPTURE}`, ['[data-profile-sheet="injuries"]'])
const a4u = await unmasked('[data-profile-sheet="injuries"]', 'data-tester-private data-no-log', ['[data-profile-sheet="injuries"]'])
check(`A4. the injuries sheet comes out blank (spread ${a4?.[0]?.sd}, under ${BLANK})`, a4?.[0]?.sd < BLANK, a4)
check(`A5. ...and with the private mark off, it shows (spread ${a4u?.[0]?.sd}, over ${TEXT})`, a4u?.[0]?.sd > TEXT, a4u)
await shoot('shot-mask-1-injuries')

console.log('\n  C. THE ACCOUNT SHEET: no picture at all')
await clickAt(`document.querySelector('[data-profile-back]')`); await wait(500)
await clickAt(`[...document.querySelectorAll('[data-profile-row]')].find(r => /Email & sign-in/.test(r.textContent || ''))`)
await until(() => ev(`!!document.querySelector('[data-profile-sheet="account"]')`), v => v === true, 40)
await wait(400)
const c1 = await ev(CAPTURE)
check('C1. with the account sheet open, the capture takes no picture', c1 === 'none', typeof c1 === 'string' ? c1.slice(0, 30) : c1)
await clickAt(`document.querySelector('[data-profile-back]')`); await wait(400)
const c2 = await ev(CAPTURE)
check('C2. ...and back on the page of rows, it does again', typeof c2 === 'string' && c2.startsWith('data:image/jpeg'), typeof c2 === 'string' ? c2.slice(0, 30) : c2)
await closeProfile()

console.log('\n  B. THE CHAT: words typed in the message box')
await ev(`location.hash = '#/tab/chat'`)
await until(() => ev(`!!document.querySelector('textarea[data-tester-shot-mask]') || !!document.querySelector('textarea')`), v => v === true, 60)
await wait(800)
const typed = await setValue(`document.querySelector('textarea[data-tester-shot-mask]') ?? document.querySelector('textarea')`, 'My knee clicked on the squats WWWWWWWWWW')
await wait(300)
check('B0. the message box holds typed words', typed === true && /knee clicked/.test(await ev(`document.querySelector('textarea')?.value ?? ''`)))
const box = 'textarea'
const b1 = await stats(`await ${CAPTURE}`, [box])
const b1u = await unmasked('textarea', 'data-tester-shot-mask', [box])
check(`B1. the message box comes out blank (spread ${b1?.[0]?.sd}, under ${BLANK})`, b1?.[0]?.sd < BLANK, b1)
check(`B2. ...and with the mask off, the typed words show (spread ${b1u?.[0]?.sd}, over ${TEXT})`, b1u?.[0]?.sd > TEXT, b1u)
await shoot('shot-mask-2-chat')

await finish('verify:tester-shot-mask passed: in the app\'s own capture, his weight, the injuries sheet and the typed message come out blank, and the account sheet takes no picture.')
