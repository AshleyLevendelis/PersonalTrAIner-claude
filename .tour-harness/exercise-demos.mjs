// ---------------------------------------------------------------------------
// verify:exercise-demos: THE CLIP AT THE TOP OF HOW TO (his decision 1-2 Jan 2027: the bought clip AND the YouTube button).
//
// The real Exercise screen at 390px, its real sheet, and a fake storage serving clips made HERE by ffmpeg into a
// temporary folder. Never the licensed ones: this repository is public. (DEMO_CLIPS=<folder> plays the real ones from
// outside the repository for a look, and takes pictures only.)
//
//  [1] the clip plays by itself, silent and looping, over the YouTube button, and nothing below it moves
//  [2] a tap pauses, a tap plays; closing the sheet lets go of the files
//  [3] this week's clips are put on the phone quietly, today's first, each asked for once; not on a data saver
//  [4] they play with no signal, and after the app is opened again with nothing on the server
//  [5] less motion: a still and a play button
//  [6] no clip, no signal and not held, not uploaded, half a download, a damaged file: never an empty or broken box
//
// WHAT THIS DOES NOT PROVE: the real bucket and its read rule (test:rls-local §16), or a real phone.
// ---------------------------------------------------------------------------
import { execFileSync } from 'child_process'
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { startDriver } from './driver-kit.mjs'
import { ANCHOR_ISO, DAY_NAMES } from './anchor.mjs'

const MAP = JSON.parse(readFileSync(new URL('../scripts/exercise-demo-clips.json', import.meta.url), 'utf8'))
const NOTES = { 'Russian Twist': 'Shown without a ball. Hold yours at your chest and touch it down each side.' }
const stored = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const REAL = process.env.DEMO_CLIPS
const dir = mkdtempSync(join(tmpdir(), 'demo-clips-'))
process.on('exit', () => rmSync(dir, { recursive: true, force: true }))
const made = { mp4: join(dir, '_made.mp4'), webp: join(dir, '_made.webp') }
const ff = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args])
ff(['-f', 'lavfi', '-i', 'testsrc=size=640x354:rate=10:duration=3', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', made.mp4])
ff(['-f', 'lavfi', '-i', 'testsrc=size=640x354:rate=1:duration=1', '-frames:v', '1', made.webp])
const files = Object.entries(MAP).filter(([, clip]) => clip).flatMap(([n, clip]) => ['webp', 'mp4'].map(kind => ({ as: `${stored(n)}.${kind}`, real: `${clip}.${kind}`, kind })))
const fill = () => { for (const f of files) copyFileSync(REAL ? join(REAL, f.real) : made[f.kind], join(dir, f.as)) }
const emptyServer = () => { for (const f of readdirSync(dir)) if (!f.startsWith('_')) rmSync(join(dir, f)) }
fill()

const { ev, shoot, check, until, wait, go, clickAt, finish, network, send } = await startDriver({ port: 9893, page: 'real.html', name: 'exercise-demos', timeoutMs: 400_000, demoDir: dir })
await send('Network.enable')
// Count the object URLs made and let go, from before the app's first line.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  window.__urls = new Set(); window.__errors = [];
  addEventListener('error', e => __errors.push(String(e.message))); addEventListener('unhandledrejection', e => __errors.push(String(e.reason)));
  const make = URL.createObjectURL.bind(URL), drop = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = b => { const u = make(b); if (/webp|mp4/.test(b.type)) __urls.add(u); return u }; URL.revokeObjectURL = u => { __urls.delete(u); drop(u) };
  if (/saver=1/.test(location.search)) Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true });
` })
const setOffline = async off => {
  network(!off)
  await send('Network.emulateNetworkConditions', { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 })
  await ev(`(() => { window.__netDown = ${off}; window.dispatchEvent(new Event(${off ? "'offline'" : "'online'"})) })()`)
}
const rowsNow = () => ev(`[...document.querySelectorAll('[data-exercise-name]')].map(n => n.getAttribute('data-exercise-name'))`)
const load = async query => { await go(`&tour=off${query}`, '#/tab/exercise'); await until(rowsNow, v => (v?.length ?? 0) > 2, 60); await wait(300) }
const escape = async () => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }); await wait(450) }
const openSheet = async name => {
  const row = `document.querySelector('[data-exercise-name=${JSON.stringify(name)}]')`
  const dots = `${row}?.querySelector('button[aria-label="Exercise options"]')`
  if (!(await ev(`!!${dots}`))) { await clickAt(`(${row}?.querySelector('[role="button"], .cursor-pointer'))`); await until(() => ev(`!!${dots}`), v => v === true, 12) }
  await wait(300)
  await clickAt(dots); await wait(450)
  const ok = await ev(`(() => { const i = [...document.querySelectorAll('[role="menuitem"]')].find(n => /About this exercise/.test(n.textContent)); if (!i) return false; i.click(); return true })()`)
  await until(() => ev(`!!document.querySelector('[data-testid="howto-video-search"]')`), v => v === true, 20)
  return ok
}
/** What is on the sheet now, every value null-safe so a missing clip FAILS its checks rather than skipping them. */
const look = () => ev(`(() => {
  const r = n => { if (!n) return null; const b = n.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) } }
  const fig = document.querySelector('[data-testid="exercise-demo"]'), v = fig?.querySelector('video'), img = fig?.querySelector('img'), yt = document.querySelector('[data-testid="howto-video-search"]')
  return { fig: r(fig), box: r(fig?.firstElementChild), yt: r(yt), vh: innerHeight,
    video: v ? { t: v.currentTime, paused: v.paused, muted: v.muted, loop: v.loop, inline: v.playsInline, blob: v.src.startsWith('blob:'), ready: v.readyState } : null,
    still: img ? { w: img.naturalWidth, alt: img.alt } : null, note: fig?.querySelector('figcaption')?.textContent ?? null,
    button: document.querySelector('[data-testid="exercise-demo-toggle"]')?.getAttribute('aria-label') ?? null,
    playDisc: !!document.querySelector('[data-testid="exercise-demo-toggle"] svg'), errors: window.__errors.length }
})()`)
const playing = l => !!l?.video && !l.video.paused && l.video.t > 0
const asked = () => ev(`window.__demoAsked ?? []`)
const held = () => ev(`caches.open('exercise-demos-v1').then(c => c.keys()).then(k => k.map(r => new URL(r.url).pathname.split('/').pop()))`)
const clearHeld = () => ev(`caches.delete('exercise-demos-v1')`)
const clipOf = n => (MAP[n] ? stored(n) : null)

if (REAL) {
  const themes = (process.env.DEMO_THEMES ?? 'nightshift,teal:light').split(',')
  for (const theme of themes) {
    await load(`&demos=1${process.env.DEMO_QUERY ?? ''}`)
    const [name, light] = theme.split(':')
    await ev(`(() => { const h = document.documentElement; h.dataset.theme = '${name}'; h.dataset.accent = 'theme'; ${light ? "h.dataset.canvas = 'light'" : 'delete h.dataset.canvas'} })()`)
    for (const n of (await rowsNow()).filter(clipOf)
      .slice(0, 5)) {
      await openSheet(n); await until(look, playing, 30); await wait(900)
      console.log(theme, n, JSON.stringify((await look()).video))
      await shoot(`real-demo-${name}-${clipOf(n)}`)
      await escape()
    }
  }
  await finish('Pictures taken.')
}

console.log('\n[1] The clip, then the YouTube button')
await load('&demos=1')
const today = await rowsNow()
const first = today.find(clipOf) ?? ''
check('today has exercises with a clip', today.filter(clipOf).length >= 2, today)
await openSheet(first)
const on = await until(look, playing, 40)
check('the clip is playing by itself', playing(on), on)
const later = await (async () => { await wait(600); return look() })()
check('...and its time moves on', playing(later) && later.video.t !== on.video?.t, { was: on?.video?.t, now: later?.video?.t })
check('...silent, looping, in the page, from the phone\'s own copy', !!on?.video && on.video.muted && on.video.loop && on.video.inline && on.video.blob, on?.video)
check('...with a still behind it, named for a screen reader', on?.still?.w === 640 && on.still.alt.startsWith(first), on?.still)
check('...in a box the shape of the clip', !!on?.box && Math.abs(on.box.w / on.box.h - 640 / 354) < 0.03 && on.box.w > 250, on?.box)
check('the YouTube button is under it, both on screen without scrolling', !!on?.fig && !!on.yt && on.fig.top >= 0 && on.yt.top >= on.fig.bottom && on.yt.bottom <= on.vh, { fig: on?.fig, yt: on?.yt, vh: on?.vh })
await shoot('exercise-demo-playing')

console.log('\n[2] A tap pauses, a tap plays')
await clickAt(`document.querySelector('[data-testid="exercise-demo-toggle"]')`); await wait(300)
const paused = await look(); await wait(500); const still = await look()
check('a tap pauses it, and it stays put', paused?.video?.paused === true && paused.video.t === still?.video?.t, { paused: paused?.video, still: still?.video })
check('...showing a play button that says so', paused?.playDisc === true && /^Play /.test(paused.button ?? ''), paused?.button)
await clickAt(`document.querySelector('[data-testid="exercise-demo-toggle"]')`); await wait(500)
const resumed = await look()
check('another tap plays it, and the play button goes', playing(resumed) && resumed.playDisc === false && /^Pause /.test(resumed.button ?? ''), resumed)
await escape()
const urls = await until(() => ev(`window.__urls.size`), v => v === 0, 12)
check('closing the sheet lets go of both files', urls === 0, urls)

console.log('\n[3] This week, on the phone before the gym')
const want = today.map(clipOf).filter(Boolean).flatMap(c => [`${c}.webp`, `${c}.mp4`])
const have = await until(held, v => want.every(f => v?.includes(f)) && v.length > want.length, 80)
check('every clip of today\'s session is on the phone, and more of the week', want.every(f => have?.includes(f)) && have.length > want.length, { want: want.length, have: have?.length })
await until(async () => { const a = await held(); await wait(700); return a.length === (await held()).length }, v => v === true, 30)
const all = (await asked()).map(p => p.split('/').pop())
check('...each asked for once only', all.length > 0 && new Set(all).size === all.length, all.filter((a, i) => all.indexOf(a) !== i))
const quiet = all.filter(f => !f.startsWith(`${clipOf(first)}.`))
const otherToday = want.filter(f => !f.startsWith(`${clipOf(first)}.`))
const lastToday = Math.max(-1, ...otherToday.map(f => quiet.indexOf(f)))
check('...today\'s before the other days\'', otherToday.length > 0 && otherToday.every(f => quiet.includes(f)) && lastToday < new Set(otherToday).size + 3, { lastToday, of: otherToday.length })

console.log('\n[4] No signal')
await load('&demos=1'); await wait(700)
await setOffline(true)
await openSheet(first)
const off = await until(look, playing, 30)
check('a clip already on the phone plays with no signal', playing(off), off)
check('...and the YouTube button is still there', !!off?.yt, off?.yt)
await escape()
await clearHeld()
await ev(`(() => { window.__boxes = 0; new MutationObserver(() => { if (document.querySelector('[data-testid="exercise-demo"]')) window.__boxes++ }).observe(document.body, { childList: true, subtree: true }) })()`)
await openSheet(first); await wait(900)
const none = { ...(await look()), boxes: await ev(`window.__boxes`) }
check('one that is not on the phone draws nothing: no box even for a moment, no message', none?.fig === null && none.boxes === 0 && !!none.yt && none.errors === 0, none)
await escape()
await setOffline(false)
await openSheet(first)
const back = await until(look, playing, 30)
check('...and it plays when the signal is back, in the same sitting', playing(back), back)
await escape()
emptyServer()
await load('&demos=1')
await openSheet(first)
const reopened = await until(look, playing, 30)
check('opened again with nothing on the server: what the phone holds still plays', playing(reopened), reopened)
await escape(); fill()

console.log('\n[5] Less motion')
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
await load('&demos=1')
await openSheet(first)
await until(look, l => !!l?.video && l.video.ready >= 2, 30); await wait(700)
const calm = await look()
check('a still and a play button; nothing moves by itself', calm?.video?.paused === true && calm.video.t === 0 && calm.still?.w === 640 && calm.playDisc === true, calm)
await shoot('exercise-demo-less-motion')
await clickAt(`document.querySelector('[data-testid="exercise-demo-toggle"]')`)
const chosen = await until(look, playing, 12)
check('...until it is asked for', playing(chosen), chosen)
await escape()
await send('Emulation.setEmulatedMedia', { features: [] })

console.log('\n[6] Where there is no clip')
await clearHeld(); emptyServer()
await load('&demos=1')
await openSheet(first); await wait(900)
const notUp = await look()
check('not uploaded yet: no box, no error, the YouTube button alone', notUp?.fig === null && !!notUp.yt && notUp.errors === 0, notUp)
await shoot('exercise-demo-none')
await escape()
const before = (await asked()).length
await openSheet(first); await wait(700)
check('...and it is not asked for again until the app is next opened', before > 0 && (await asked()).filter(p => p.includes(`/${clipOf(first)}.`)).length === 2, (await asked()).filter(p => p.includes(`/${clipOf(first)}.`)))
await escape()
await until(async () => { const a = (await asked()).length; await wait(900); return a > 2 && a === (await asked()).length }, v => v === true, 20)
const tries = (await asked()).length
check('...and the quiet fetch gives up after a few, rather than asking for the whole week', tries > 2 && tries <= 12, tries)
fill(); rmSync(join(dir, `${clipOf(first)}.mp4`))
await load('&demos=1&saver=1')
await openSheet(first); await until(look, l => !!l?.still, 20); await wait(500)
const half = await look()
check('only the still came down: the still, with no play button', half?.still?.w === 640 && half.video === null && half.button === null && !!half.yt, half)
await escape()
await wait(5500)
const saver = (await asked()).filter(p => !p.includes(`/${clipOf(first)}.`))
check('a phone saving data is asked for nothing it did not open', saver.length === 0 && (await asked()).length > 0, saver)
writeFileSync(join(dir, `${clipOf(first)}.mp4`), 'not a clip'); writeFileSync(join(dir, `${clipOf(first)}.webp`), 'not a picture')
await clearHeld()
await load('&demos=1&saver=1')
await openSheet(first)
const broken = await until(look, l => l?.fig === null, 16); await wait(400)
const kept = await held()
check('a damaged file: no broken box, and it is not kept', broken?.fig === null && !!broken.yt && !kept.some(f => f.startsWith(`${clipOf(first)}.`)), { broken, kept })
await escape()
// An exercise with no clip at all, and one whose clip differs from ours: found in the plan, whichever day holds them.
await clearHeld(); fill()
const find = async want => {
  // His own training days, read off the page, then a few other people's: whichever plan holds one.
  const week = [0, 1, 2, 3, 4, 5, 6].map(n => new Date(Date.parse(`${ANCHOR_ISO}T12:00:00Z`) + n * 864e5))
  for (const who of ['', '&sam=1', '&nokit=1', '&exp=beginner']) {
    await load(`&demos=1&saver=1${who}`)
    const trains = (await ev(`window.__planWeek`)) ?? []
    for (const d of week.filter(x => trains.includes(DAY_NAMES[x.getUTCDay()]))) {
      await load(`&demos=1&saver=1&today=${d.toISOString().slice(0, 10)}${who}`)
      const n = (await rowsNow()).find(want); if (n) return n
    }
  }
  return ''
}
const without = await find(n => n in MAP && !MAP[n])
await openSheet(without); await wait(900)
const plain = await look()
check(`an exercise with no clip (${without || 'none found'}): the YouTube button alone`, !!without && plain?.fig === null && !!plain.yt && plain.errors === 0, plain)
await escape()
const differs = await find(n => n in NOTES)
await openSheet(differs)
const noted = await until(look, playing, 30)
check(`a clip that differs (${differs || 'none found'}) says how, under it`, !!differs && playing(noted) && noted.note === NOTES[differs], { note: noted?.note })
await shoot('exercise-demo-note')
await finish('The clip plays on How to, offline too, and a missing one leaves nothing behind.')
