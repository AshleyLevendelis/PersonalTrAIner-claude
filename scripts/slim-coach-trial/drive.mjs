// node drive.mjs <root> <livePort> <casesFile> <out> <chromePort> [repeat]
import { createServer } from 'http'; import { readFileSync, existsSync, writeFileSync, appendFileSync } from 'fs'; import { join, extname } from 'path'; import { spawn } from 'child_process'
const [root, live, casesFile, out, cp, rep = '1', only = ''] = process.argv.slice(2)
const DIST = root + '/.tour-harness/dist/'; const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => { const p = q.url.split('?')[0]; const f = join(DIST, p === '/' ? '/.tour-harness/chat.html' : p); if (!existsSync(f)) { r.writeHead(404); r.end(); return } r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' }); r.end(readFileSync(f)) })
await new Promise(r => server.listen(0, r)); const port = server.address().port
const chrome = spawn('/opt/pw-browsers/chromium', ['--headless=new', `--remote-debugging-port=${cp}`, '--no-sandbox', '--disable-gpu', '--disable-web-security', `--user-data-dir=/tmp/cf-${cp}`, 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms)); let target
for (let i = 0; i < 80; i++) { try { const l = await fetch(`http://127.0.0.1:${cp}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { target = g.webSocketDebuggerUrl; break } } catch {} await wait(250) }
const ws = new WebSocket(target); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map(); ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
const ev = async x => (await send('Runtime.evaluate', { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value
await send('Page.enable'); await send('Runtime.enable'); await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true }); await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `const rf=window.fetch;window.__busy=0;window.fetch=async(u,i)=>{if(String(u).includes('chat-gemini')){window.__busy++;try{return await rf('http://127.0.0.1:${live}/',{method:'POST',headers:{'Content-Type':'application/json'},body:i.body})}finally{window.__busy--}}return rf(u,i)}` })
const setV = `(el,v)=>{Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}))}`
const cases = JSON.parse(readFileSync(casesFile, 'utf8')).filter(c => !only || only.split(',').includes(c.id))
const bubbles = () => ev(`document.querySelector('[data-testid="chat-messages"]')?.innerText ?? document.querySelector('main').innerText`)
for (let r = 0; r < Number(rep); r++) for (const c of cases) {
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/?freedom=1&routes=1&daymove=1&pause=1${c.flag ?? ""}&n=${Math.floor(performance.now())}` })
  for (let i = 0; i < 40; i++) { await wait(300); if (await ev(`!!document.querySelector('textarea')&&window.__planArrived===true`)) break }
  await wait(900)
  const turns = []
  for (const t of c.turns) {
    const before = await bubbles(); const pendBefore = await ev(`(window.__fakeDb?.chat_pending_actions??[]).length`)
    await ev(`(()=>{const t=document.querySelector('textarea');(${setV})(t,${JSON.stringify(t)})})()`); await wait(250)
    const t0 = Date.now()
    await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>/send/i.test(b.getAttribute('aria-label')||''));b&&b.click()})()`); await wait(700)
    for (let i = 0; i < 160; i++) { if (await ev('window.__busy===0') && !(await ev(`!!document.querySelector('[aria-label*="typing" i],[data-testid="typing"]')`))) break; await wait(250) }
    const ms = Date.now() - t0; await wait(1500)
    const after = await bubbles(); let k = 0; while (k < before.length && before[k] === after[k]) k++
    const j = after.lastIndexOf(t); const shown = after.slice(j < 0 ? k : j + t.length).replace(/\n+/g, ' / ')
    const cards = await ev(`[...document.querySelectorAll('[data-testid="proposal-card"]')].map(c=>c.innerText.replace(/\\n+/g,' / ')).slice(-1)`)
    const rows = await ev(`({pend:(window.__fakeDb?.chat_pending_actions??window.__fakeDb?.pending_actions??[]).map(p=>p.kind+':'+p.status),moves:(window.__fakeDb?.workout_sessions??[]).filter(s=>s.moved_to_date).map(s=>s.date+'>'+s.moved_to_date),own:(window.__fakeDb?.own_workouts??[]).length,rest:(window.__fakeDb?.workout_sessions??[]).filter(s=>s.deliberate_rest).map(s=>s.date)})`)
    turns.push({ said: t, ms, shown, cards, rows })
    if (process.env.V) console.log(`\n> ${t}\n  ${shown.slice(0, 700)}\n  ${JSON.stringify(rows)}`)
  }
  appendFileSync(out, JSON.stringify({ id: c.id, r, turns }) + '\n')
}
const s = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(out + '.png', Buffer.from(s.result.data, 'base64'))
ws.close(); chrome.kill(); server.close(); process.exit(0)
