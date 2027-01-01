// ---------------------------------------------------------------------------
// AN EDIT MADE IN THE FIRST SECONDS AFTER OPENING STAYS MADE (28 Dec 2026, the second review of the paired fixes). App.tsx itself, from cold, on a slow
// connection, on a day the start-up checks have something to write (the block before was half done: every week ahead gets a note, and fewer sets).
// He takes an exercise out, swaps one or adds one while they run. Asked of STORAGE after everything has landed, not of the screen alone: his
// change is in it, and so is what the checks wrote.
// THEN (28 Dec 2026, the third review) one change after another with every answer of the plan's table 0 to 3 seconds late, in whatever order they
// come: storage, the phone's copy and the screen end the same, with every change he was told of in all three. ONLY=2 runs that half alone.
// What it cannot see: a phone closed mid-save (test:plan-queue 5) and a real network.
// ---------------------------------------------------------------------------
import { createServer } from 'http'; import { readFileSync, existsSync, writeFileSync } from 'fs'; import { join, extname } from 'path'; import { spawn } from 'child_process'
const PORT = 9884
const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const f = join(DIST, q.url.split('?')[0]); if (!existsSync(f)) { r.writeHead(404); r.end('nf'); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let t
for (let i = 0; i < 80; i++) { try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { t = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(t); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map(), pageErrors = []
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } if (m.method === 'Runtime.exceptionThrown') pageErrors.push(m.params?.exceptionDetails?.exception?.description) })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
const shoot = async name => { const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64')) }
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `try { localStorage.clear(); localStorage.setItem('fitplan_email_prompt_dismissed_until', '9000000000000000') } catch {}` })
let failures = 0, ran = 0
const check = (name, ok, detail) => { ran += 1; if (ok) console.log(`    ✓ ${name}`); else { failures++; console.error(`    ✗ ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 500)}` : ''}`) } }
const until = async (x, ms = 15000) => { for (let i = 0; i < ms / 200; i++) { if (await ev(x)) return true; await wait(200) } return false }
const text = async () => ((await ev(`document.body.innerText`)) ?? '').replace(/\s+/g, ' ')
let n = 0
const open = async (q, hash = '#/tab/exercise', settle = 3500) => { await send('Page.navigate', { url: `http://127.0.0.1:${port}/.tour-harness/app-boot.html?n=${++n}${q}${hash}` }); await until(`!!document.querySelector('nav') && (window.__fakeDb?.mesocycle_weeks ?? []).length > 0`); await wait(settle) }
const tap = async sel => { const at = () => ev(`(() => { const n = document.querySelector(${JSON.stringify(sel)}); if (!n) return null; n.scrollIntoView({ block: 'center' }); const r = n.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`); let r = null; for (let i = 0; i < 40; i++) { const was = r; r = await at(); if (r && was && Math.abs(r.x - was.x) + Math.abs(r.y - was.y) < 1) break; await wait(200) } if (!r) return false; for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }); return true }

const menu = async verb => { await ev(`(()=>{const n=[...document.querySelectorAll('[aria-label="Exercise options"]')].at(-1);n.scrollIntoView({block:'center'});for(const t of ['pointerdown','mousedown','pointerup','mouseup','click'])n.dispatchEvent(new (t.startsWith('p')?PointerEvent:MouseEvent)(t,{bubbles:true,button:0}))})()`); await wait(200); const ok = await ev(`(()=>{const i=[...document.querySelectorAll('[role=menuitem]')].find(x=>/${verb}/i.test(x.innerText));i?.click();return !!i})()`); await wait(350); return ok }
const press = async re => { const ok = await ev(`(()=>{const b=[...document.querySelectorAll('[role=dialog] button')].find(x=>/${re}/i.test(x.innerText)&&!x.disabled);b?.click();return !!b})()`); await wait(350); return ok }
const day = () => ev(`(() => { const all = window.__fakeDb.mesocycle_weeks.slice().sort((a, b) => a.week_number - b.week_number), w = all.find(r => r.week_number === 5); const d = w.days.find(x => x.day === 'Wednesday'); return { names: d.exercises.map(e => e.name), notes: all.filter(r => r.week_number >= 5 && r.week_number <= 8).every(r => /missed|consisten|held/i.test(r.coach_note || '')) } })()`)
const options = () => ev(`document.querySelectorAll('[aria-label="Exercise options"]').length`)
const remove = async () => { await menu('Take out'); for (const re of ['just get on', 'drop it', '^just today']) await press(re) }
console.log('\nAn exercise taken out while the start-up checks run')
const ONE = process.env.ONE?.split(',').map(Number)
if (process.env.ONLY !== '2') for (const slow of [300, 1000]) for (const after of [500, 2000, 4000]) {
  if (ONE && (ONE[0] !== slow || ONE[1] !== after)) continue
  await open(`&slow=${slow}&block-half&session-day&plan-days-ago=30`, '#/tab/exercise', 0)
  await until(`document.querySelectorAll('[aria-label="Exercise options"]').length > 5`, 40000); await wait(after)
  const before = await options(), gone = (await day()).names.at(-1)
  await remove()
  await until(`/Took|Removed|Taken|out of today/i.test(document.body.innerText)`, 20000)
  await wait(slow === 1000 ? 22000 : 12000)
  const kept = await day(), drawn = await options()
  if (slow === 1000 && after === 500) await shoot('edit-at-startup')
  check(`${slow} ms an answer, ${after / 1000} s in: ${gone} is out of the stored day and off the screen`, !!gone && !kept.names.includes(gone) && drawn === before - 1 && kept.names.length >= 4, { gone, kept: kept.names, drawn, before, said: await ev(`(document.body.innerText.match(/.*(?:Took|Taken|didn.t save).*/) ?? [''])[0]`) })
  check(`...and what the checks wrote is there too`, kept.notes, kept)
}
// ---- one change after another, answers late and out of order
const snap = () => ev(`(() => { const st = window.__fakeDb.mesocycle_weeks.slice().sort((a,b)=>a.week_number-b.week_number); const names = ws => ws.filter(w=>w.week_number>=5&&w.week_number<=8).map(w => w.week_number+':'+(w.days.find(d=>d.day==='Wednesday')?.exercises||[]).map(e=>e.name+'x'+e.sets).join('|')); const full = ws => ws.map(w=>w.week_number+JSON.stringify(w.days.map(d=>[d.day,d.exercises.map(e=>[e.name,e.sets,e.reps,e.suggested_load_kg??null])]))); let boot=null; for (const k of Object.keys(localStorage)) if (/boot/.test(k)) { try { boot = JSON.parse(localStorage.getItem(k)) } catch {} } const find = o => { if (!o||typeof o!=='object') return null; if (Array.isArray(o)&&o[0]?.week_number&&o[0]?.days) return o; for (const v of Object.values(o)) { const r=find(v); if (r) return r } return null }; const b = find(boot); const fs=full(st), fb=b?full(b):null; return { st: names(st), boot: b?names(b):null, differ: fb ? fs.filter((x,i)=>x!==fb[i]).map(x=>x.slice(0,2)) : 'none', notes: st.filter(r=>r.week_number>=5&&r.week_number<=8).map(r=>/missed|consisten|held/i.test(r.coach_note||'')), rows: st.length, drawn: document.querySelectorAll('[aria-label="Exercise options"]').length, kept: Object.keys(localStorage).filter(k=>/pending/.test(k)&&localStorage.getItem(k)!=='[]').join() } })()`)
const menuN = async (verb, nth) => { await ev(`(()=>{const l=[...document.querySelectorAll('[aria-label="Exercise options"]')];const n=l.at(${nth});n.scrollIntoView({block:'center'});for(const t of ['pointerdown','mousedown','pointerup','mouseup','click'])n.dispatchEvent(new (t.startsWith('p')?PointerEvent:MouseEvent)(t,{bubbles:true,button:0}))})()`); await wait(200); const ok = await ev(`(()=>{const i=[...document.querySelectorAll('[role=menuitem]')].find(x=>/${verb}/i.test(x.innerText));i?.click();return !!i})()`); await wait(300); return ok }
let seen = {}
const inDialog = re => until(`[...document.querySelectorAll('[role=dialog] button')].some(b=>/${re}/i.test(b.innerText)&&!b.disabled)`, 9000)
// (Any that a step needs and does not find makes the whole step false, and the check after it fails.)
const LAST = 'document.querySelectorAll(\'[aria-label="Exercise options"]\').length'
const act = {
  remove: async scope => { if (!await menuN('Take out', -2)) return false; await press('just get on'); await press('drop it'); return await inDialog(scope) && press(scope) },
  swap: async () => { if (!await menuN('Swap', 2)) return false; await press('just get on'); return await inDialog('^Dumbbell Bench Press') && await press('^Dumbbell Bench Press') && await inDialog('whole block') && press('whole block') },
  // (One tap, no question: it moves today's.)
  move: () => menuN('Move earlier', 4),
  ban: async () => { if (!await menuN('Ban exercise', 4)) return false; const yes = `document.querySelector('[data-testid="ban-confirm-yes"]')`, done = `document.querySelector('[data-testid="ban-done"]')`; await until(`!!${yes}`); seen.banned = await ev(`(document.querySelector('[role=dialog]')?.innerText.match(/giving you (.*)\\?/) ?? [])[1]`); return await until(`!!${yes} && !${yes}.disabled`) && await ev(`(()=>{${yes}.click();return true})()`) && await until(`!!${done} && !${done}.disabled`, 30000) && ev(`(()=>{${done}.click();return true})()`) },
  undo: async () => { const there = `[...document.querySelectorAll('button')].find(b=>/^undo$/i.test(b.innerText.trim()))`; return await until(`!!${there}`) && ev(`(()=>{${there}.click();return true})()`) },
  down: () => ev(`window.__netDown=true`), up: async () => { await wait(2500); return ev(`(()=>{window.__netDown=false;window.dispatchEvent(new Event('online'));return true})()`) },
  // (The checks' own saves first, so the one refused is his; and five seconds late, so the change after it is made meanwhile.)
  refuse: async () => { for (let i = 0; i < 100 && !(await snap()).notes.every(Boolean); i++) await wait(200); await wait(4000); return ev(`(()=>{let n=0;window.__failCode='23514';window.__slowTables={mesocycle_weeks:5000};window.__failWrite=(t)=>t==='mesocycle_weeks'&&n++<1;return true})()`) },
}
const rows = snapDay => (snapDay ?? '').split(':')[1]?.split('|') ?? []
const nameOf = x => x.replace(/x\d+$/, ''), moved = (now, was) => { const left = was.map(nameOf).filter(x => now.map(nameOf).includes(x)); return left.join() !== now.map(nameOf).join() }
// The changes, and what must be true of week 5's Wednesday at the end (`was`: before them).
const RUNS = [
  ['swap for the block, then take one out today', [['swap'], ['remove', '^just today']], (now, was) => now.length === was.length - 1 && now.some(x => x.startsWith('Dumbbell Bench Press')) && !was.some(x => x.startsWith('Dumbbell Bench Press'))],
  ['take one out for the block, then move one', [['remove', 'whole block'], ['move']], (now, was) => now.length === was.length - 1 && moved(now, was)],
  ['swap, then Undo', [['swap'], ['undo']], (now, was) => now.map(x => x.replace(/x\d+$/, '')).join() === was.map(x => x.replace(/x\d+$/, '')).join()],
  ['ban one, then take one out', [['ban'], ['remove', '^just today']], (now, was, seen) => now.length < was.length && !!seen.banned && !now.some(x => x.startsWith(seen.banned))],
  ['no signal: take one out, then it returns', [['down'], ['remove', 'whole block'], ['up']], (now, was) => now.length === was.length - 1],
  ['move one and take one out while that is still being saved', [['move'], ['remove', '^just today']], (now, was) => now.length === was.length - 1 && moved(now, was)],
  ['the same, and the first save is refused: the second takes both', [['refuse'], ['move'], ['remove', '^just today']], (now, was) => now.length === was.length - 1 && moved(now, was)],
  ['a move that is refused goes back, everywhere', [['refuse'], ['move']], (now, was) => now.map(nameOf).join() === was.map(nameOf).join()],
  ['while the start-up checks still write: move one, then take one out', [['move'], ['remove', '^just today']], (now, was) => now.length === was.length - 1 && moved(now, was), '&slow=700'],
]
if (!ONE && process.env.ONLY !== '1') for (const [what, acts, holds, slow = ''] of RUNS) {
  if (process.env.RUN && !what.includes(process.env.RUN)) continue
  await open(`${slow}&block-half&session-day&plan-days-ago=30`, '#/tab/exercise', 0)
  // 0 to 3 s on every answer about the plan, from the first change on (seeded: the same waits every run).
  await ev(`(()=>{let x=${what.length * 7919};window.__slowTables={get mesocycle_weeks(){x=(x*1103515245+12345)%2147483648;return x%3000}}})()`)
  await until(`${LAST} > 5`, 40000)
  const was = await snap(), did = []; seen = {}
  for (const [a, arg] of acts) { did.push(`${a}: ${await act[a](arg)}`); await until(`!document.querySelector('[role=dialog]')`, 9000) }
  await wait(slow ? 30000 : 20000)
  const s = await snap(), now = rows(s.st[0]), drawn = s.drawn
  await shoot(`edit-at-startup-${RUNS.findIndex(r => r[0] === what) + 1}`)
  check(`${what}: every step was there to do`, did.every(x => !/false|null|undefined/.test(x)), did)
  check('...storage and the phone hold the same plan, and nothing is waiting to be sent', s.differ.length === 0 && s.differ !== 'none' && s.kept === '', { differ: s.differ, kept: s.kept, store: s.st[0], phone: s.boot?.[0] })
  check('...his changes are in it, and drawn', holds(now, rows(was.st[0]), seen) && drawn === now.length + (was.drawn - rows(was.st[0]).length), { now, was: rows(was.st[0]), drawn, wasDrawn: was.drawn })
  check('...and so is what the checks wrote', s.notes.every(Boolean), s.notes)
}
check('no page errors', pageErrors.length === 0, pageErrors.slice(0, 3))
console.log(`\n${ran} checks ran.`)
ws.close(); chrome.kill(); server.close()
if (failures > 0) { console.error(`${failures} check(s) failed.`); process.exit(1) }
console.log('An edit made in the first seconds stays made.\n')
