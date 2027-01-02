// ---------------------------------------------------------------------------
// GROUPED BUBBLES, MEASURED ON THE REAL CHAT AT 390px — 26 Sep 2026.
//
// Ashley: the coach chat's messages "blur together". The agreed pattern: user
// on the right in the theme's main colour, coach on the left; same sender
// within five minutes is one group; a 28px avatar once per coach group; one
// time per group; 15px text; a day pill when the day changes; cards and the
// typing dots belong to the coach's group.
//
// DESIGN 2a, the same day: the chat is the whole page. A 56px header (avatar,
// "Coach", "Personal TrAIner", clear, the settings gear) replaces the per-group
// name; coach bubbles are the theme's secondary colour with no border (since
// 27 Sep: the flat main colour, her ruling); 6px inside a group, 24px between; every corner 18px except a 4px tail on the
// sender side of the last bubble; coach bubbles up to 88% of the column, yours
// 82%; the composer is the page's last row, sitting straight on the tab bar,
// and the tab bar's chat button lies flat so it cannot cover it.
//
// DESIGN 2b, 31 Oct 2026 (her "build, keep my rulings"): RE-ANCHORED on the same
// properties where the layout moved — the avatar opens each coach group (22px,
// with the name "Trainer" and the time) instead of sitting beside its last
// bubble, so the coach's bubbles run from the column's edge; corners 20px with a
// 6px tail; the coach's line height 1.5; the header gains a 36px avatar and the
// live line, and the context strip sits inside it; the composer pill is 52px
// (radius 26); reply chips 15px sides. Colours unchanged (the kept rulings). And
// her same-day listen button: its icon must read against the page in every pair.
//
// The thread is ?seed=groups in chat.tsx, timed off the harness anchor, so
// every rule has at least TWO candidates on screen (a check on which of N
// things something attaches to needs N > 1). The typing dots are caught by
// holding the coach's reply open at the fetch boundary.
//
// Every check runs every time with a null-safe subject, so a broken feature
// prints the same number of checks as a working one.
// ---------------------------------------------------------------------------
import { createServer } from 'http'
import { readFileSync, existsSync, statSync, writeFileSync } from 'fs'
import { join, extname } from 'path'
import { spawn } from 'child_process'

const DIST = new URL('./dist/', import.meta.url).pathname
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }
const server = createServer((q, r) => {
  const p = q.url.split('?')[0].split('#')[0]
  const f = join(DIST, p === '/' ? '/.tour-harness/chat.html' : p)
  if (!existsSync(f) || statSync(f).isDirectory()) { r.writeHead(404); r.end(); return }
  r.writeHead(200, { 'Content-Type': T[extname(f)] ?? 'application/octet-stream' })
  r.end(readFileSync(f))
})
await new Promise(r => server.listen(0, r))
const port = server.address().port

const PORT = 9431
const chrome = spawn('/opt/pw-browsers/chromium',
  ['--headless=new', `--remote-debugging-port=${PORT}`, '--no-sandbox', '--disable-gpu', 'about:blank'], { stdio: 'ignore' })
const wait = ms => new Promise(r => setTimeout(r, ms))
let target
for (let i = 0; i < 80; i++) {
  try { const l = await fetch(`http://127.0.0.1:${PORT}/json/list`).then(r => r.json()); const g = l.find(x => x.type === 'page'); if (g) { target = g.webSocketDebuggerUrl; break } } catch {}
  await wait(250)
}
const ws = new WebSocket(target); await new Promise(r => ws.addEventListener('open', r, { once: true }))
let id = 0; const pend = new Map()
ws.addEventListener('message', e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id) } })
const send = (m, p = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method: m, params: p })) })
async function call(fn, ...args) {
  const r = await send('Runtime.evaluate', { expression: `(${fn.toString()}).apply(null, ${JSON.stringify(args)})`, returnByValue: true, awaitPromise: true })
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400))
  return r.result?.result?.value
}
const shoot = async name => {
  const s = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(new URL(`./${name}.png`, import.meta.url).pathname, Buffer.from(s.result.data, 'base64'))
}

let failures = 0, ran = 0
const check = (l, ok, extra) => {
  ran++
  if (ok) console.log(`  ok: ${l}`)
  else { failures++; console.error(`  FAIL: ${l}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
const near = (a, b, tol = 1) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol

await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
// The coach's reply is held until the driver lets it go, so the typing dots
// can be measured while they are on screen rather than raced.
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.__release = null
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      await new Promise(r => { window.__release = r })
      return new Response(JSON.stringify({ reply: 'Good. Keep the rows light tomorrow.\\n[QUICK_REPLIES: "Sounds good" | "What weight?"]' }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?seed=groups` })
let up = false
for (let i = 0; i < 30 && !up; i++) { await wait(500); up = await call(() => document.querySelectorAll('[data-testid="chat-group"]').length >= 7) }
await wait(800)

// Everything the checks read, in one pass. Colours are compared against a
// probe painted with the SAME token, so the check follows the theme instead
// of pinning a hex that a theme change would silently break.
function read() {
  const px = v => parseFloat(v)
  const probe = (prop, token) => {
    const d = document.createElement('div'); d.style[prop] = token.startsWith('--') ? `var(${token})` : token; document.body.appendChild(d)
    const v = getComputedStyle(d)[prop]; d.remove(); return v
  }
  const box = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height } }
  const thread = document.querySelector('[data-testid="chat-thread"]')
  const rows = thread ? [...thread.children] : []
  const groups = [...document.querySelectorAll('[data-testid="chat-group"]')]
  return {
    thread: box(thread),
    tokens: { primary: probe('backgroundColor', '--primary'), onPrimary: probe('color', '--primary-foreground'), card: probe('backgroundColor', '--card'), onCard: probe('color', '--card-foreground'), border: probe('borderTopColor', '--border'), secondary: probe('backgroundColor', '--secondary'), background: probe('backgroundColor', '--background'), deep: probe('backgroundColor', '--surface-deep'), muted: probe('color', '--muted-foreground'), primaryText: probe('color', '--primary-text'), coachFill: probe('backgroundColor', 'color-mix(in oklab, var(--primary) 14%, var(--card))'), coachEdge: probe('borderTopColor', 'color-mix(in oklab, var(--primary) 40%, var(--card))') },
    rows: rows.map(r => ({ kind: r.dataset.testid === 'chat-day' ? 'day' : r.dataset.testid === 'chat-group' ? 'group' : 'other', text: r.dataset.testid === 'chat-day' ? r.textContent.trim() : null, box: box(r) })),
    groups: groups.map(g => {
      const items = [...g.querySelectorAll('[data-testid="chat-bubble"], [data-testid="chat-cards"] > *')]
        .filter(e => e.getBoundingClientRect().height > 0)
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
      const bubbles = [...g.querySelectorAll('[data-testid="chat-bubble"]')]
      const names = [...g.querySelectorAll('[data-testid="chat-group-name"]')]
      const avatars = [...g.querySelectorAll('[data-testid="chat-avatar"]')]
      const times = [...g.querySelectorAll('[data-testid="chat-group-time"]')]
      return {
        role: g.dataset.role,
        box: box(g),
        items: items.map(e => ({ bubble: e.dataset.testid === 'chat-bubble', text: e.textContent.trim().slice(0, 40), box: box(e) })),
        bubbles: bubbles.map(b => {
          const s = getComputedStyle(b)
          return {
            position: b.dataset.position, role: b.dataset.role, text: b.textContent.trim().slice(0, 40), box: box(b),
            radius: [s.borderTopLeftRadius, s.borderTopRightRadius, s.borderBottomRightRadius, s.borderBottomLeftRadius].map(px),
            fontSize: px(s.fontSize), lineHeight: px(s.lineHeight),
            pad: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].map(px),
            bg: s.backgroundColor, bgImage: s.backgroundImage, shadow: s.boxShadow, color: s.color, borderWidth: px(s.borderTopWidth), borderStyle: s.borderTopStyle, borderColor: s.borderTopColor,
            links: [...b.querySelectorAll('a')].map(a => { const t = getComputedStyle(a); return { color: t.color, underline: t.textDecorationLine } }),
            retry: [...b.querySelectorAll('button')].filter(x => /retry/i.test(x.textContent)).map(x => { const t = getComputedStyle(x); return { color: t.color, weight: t.fontWeight } }),
          }
        }),
        cards: [...g.querySelectorAll('[data-testid="chat-cards"] > *')].filter(e => e.getBoundingClientRect().height > 0).map(e => ({ text: e.textContent.trim().slice(0, 40), box: box(e) })),
        names: names.map(n => ({ text: n.textContent.trim(), box: box(n) })),
        avatars: avatars.map(a => box(a)),
        avatarImages: avatars.map(a => getComputedStyle(a).backgroundImage),
        times: times.map(t => { const s = getComputedStyle(t); return { text: t.textContent.trim(), box: box(t), fontSize: px(s.fontSize), color: s.color } }),
      }
    }),
  }
}

// The page around the thread (design 2a), read in one pass.
function readPage() {
  const px = v => parseFloat(v)
  const box = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, width: b.width, height: b.height } }
  const probe = (prop, token) => { const d = document.createElement('div'); d.style[prop] = token.startsWith('--') ? `var(${token})` : token; document.body.appendChild(d); const v = getComputedStyle(d)[prop]; d.remove(); return v }
  const q = sel => document.querySelector(sel)
  const header = q('[data-testid="chat-header"]'), scroller = q('[data-testid="chat-scroller"]'), composer = q('[data-testid="chat-composer"]')
  const nav = q('nav[aria-label="Primary"]')
  const disc = nav ? [...nav.querySelectorAll('button')].find(b => /^Chat/.test(b.getAttribute('aria-label') || '')) : null
  const clear = header ? [...header.querySelectorAll('button')].find(b => /clear/i.test(b.getAttribute('aria-label') || '')) : null
  const gear = header ? header.querySelector('button[aria-label="Profile and settings"]') : null
  const avatar = q('[data-testid="chat-header-avatar"]')
  const title = header?.querySelector('h2'), sub = header?.querySelector('p')
  const pill = composer?.querySelector('textarea')?.parentElement
  const groups = [...document.querySelectorAll('[data-testid="chat-group"]')]
  const cs = e => e ? getComputedStyle(e) : null
  return {
    viewport: { w: innerWidth, h: innerHeight },
    screen: box(q('[data-testid="chat-screen"]')), header: box(header), scroller: box(scroller), composer: box(composer), nav: box(nav), disc: box(disc),
    clear: box(clear), gear: box(gear), avatar: box(avatar), avatarGlow: cs(avatar)?.boxShadow ?? '',
    title: title ? { text: title.textContent.trim(), size: px(cs(title).fontSize), weight: cs(title).fontWeight } : null,
    sub: sub ? { text: sub.textContent.trim(), size: px(cs(sub).fontSize), color: cs(sub).color } : null,
    scrollbar: cs(scroller)?.scrollbarWidth ?? null,
    composerBg: cs(composer)?.backgroundColor ?? null, composerBorderTop: px(cs(composer)?.borderTopWidth ?? '0'),
    pillRadius: pill ? px(cs(pill).borderTopLeftRadius) : null,
    pillH: pill ? pill.getBoundingClientRect().height : null,
    strip: box(q('[data-testid="chat-context-strip"]')),
    live: q('[data-testid="chat-header-live"]')?.textContent.trim() ?? null,
    lastGroupBottom: groups.length ? groups[groups.length - 1].getBoundingClientRect().bottom : null,
    tokens: { deep: probe('backgroundColor', '--surface-deep'), muted: probe('color', '--muted-foreground') },
  }
}

console.log('\n[1] The thread is grouped the way the rules say')
const R = await call(read)
check('the real chat mounted the grouped thread', !!R.thread && R.groups.length >= 7, R.groups.length)
const days = R.rows.filter(r => r.kind === 'day').map(r => r.text)
check('a day pill where the day changes: "Yesterday", then "Today"', days[0] === 'Yesterday' && days[1] === 'Today', days)
const shape = R.groups.slice(0, 7).map(g => `${g.role}:${g.bubbles.length}${g.cards.length ? `+${g.cards.length}card` : ''}`)
const EXPECTED = ['assistant:1', 'user:1', 'assistant:1', 'user:2', 'assistant:2+1card', 'assistant:1', 'user:1']
check('groups, in order: two user messages 30s apart are ONE group; a card sits inside its coach group', JSON.stringify(shape) === JSON.stringify(EXPECTED), shape)
check('more than five minutes of silence starts a NEW group from the same sender', R.groups[4]?.role === 'assistant' && R.groups[5]?.role === 'assistant', shape)
const todayAt = R.rows.findIndex(r => r.kind === 'day' && r.text === 'Today')
const rowsBeforeToday = R.rows.slice(0, todayAt).filter(r => r.kind === 'group').length
check('the "Today" pill sits between yesterday\'s groups and today\'s', rowsBeforeToday === 2, rowsBeforeToday)

console.log('\n[2] Spacing: 6px inside a group, 24px between groups')
const inner = R.groups.flatMap(g => g.items.slice(1).map((it, k) => Math.round((it.box.top - g.items[k].box.bottom) * 10) / 10))
check('every bubble or card inside a group is 6px below the one before', inner.length >= 3 && inner.every(d => near(d, 6)), inner)
const rowGaps = R.rows.slice(1).map((r, k) => Math.round((r.box.top - R.rows[k].box.bottom) * 10) / 10)
check('every group and day pill is 24px from the next', rowGaps.length >= 8 && rowGaps.every(d => near(d, 24)), rowGaps)

console.log('\n[3] Alignment, width, type and colour')
const all = R.groups.flatMap(g => g.bubbles)
const users = all.filter(b => b.role === 'user'), coach = all.filter(b => b.role === 'assistant')
check('user bubbles sit against the right edge', users.length >= 4 && users.every(b => near(b.box.right, R.thread.right)), users.map(b => [b.box.right, R.thread.right]))
// RE-ANCHORED 31 Oct 2026 (2b): the avatar is in the group's header row now, so the bubbles start at the column's edge.
check('coach bubbles sit against the left edge, under their group\'s header row', coach.length >= 5 && coach.every(b => near(b.box.left, R.thread.left)), coach.map(b => b.box.left - R.thread.left))
const pct = b => Math.round(b.box.width / R.thread.width * 100)
check('no bubble passes its cap: yours 82% of the chat column, the coach\'s 88%', users.every(b => b.box.width <= R.thread.width * 0.82 + 1) && coach.every(b => b.box.width <= R.thread.width * 0.88 + 1), all.map(b => `${b.role[0]}${pct(b)}`))
check('...and a long one of EACH reaches its cap, so the cap is what stopped it', users.some(b => b.box.width >= R.thread.width * 0.80) && coach.some(b => b.box.width >= R.thread.width * 0.86), all.map(b => `${b.role[0]}${pct(b)}`))
// 2b: yours 15px on 1.45, the coach's 15px on 1.5.
check('body text 15px — yours on a 1.45 line, the coach\'s on 1.5', all.every(b => b.fontSize === 15 && near(b.lineHeight, b.role === 'user' ? 21.75 : 22.5, 0.5)), all.map(b => [b.role, b.fontSize, b.lineHeight]))
check('padding 10px 14px', all.every(b => b.pad.join() === '10,14,10,14'), all.map(b => b.pad))
// YOURS IS PLAIN (Ashley, 28 Sep 2026, from three options, once both bubbles
// were the same mint): the app's panel colour, its own text, and the hairline
// its panels use. Compared against probes of the same tokens, so it follows
// every theme.
check('your bubbles are the plain panel colour with its own text and a 1px hairline', users.length >= 4 && users.every(b => b.bg === R.tokens.card && b.color === R.tokens.onCard && b.borderWidth === 1 && b.borderStyle === 'solid' && b.borderColor === R.tokens.border), { users: users.map(b => [b.bg, b.color, b.borderWidth, b.borderColor]), tokens: R.tokens })
check('...so the two sides are different colours, not told apart by the side alone', users.every(b => b.bg !== R.tokens.coachFill) && coach.every(b => b.bg === R.tokens.coachFill && b.bg !== R.tokens.card), { users: users.map(b => b.bg), coach: coach.map(b => b.bg), card: R.tokens.card })
// A SOFT TINT, NOT THE BRIGHT MINT (Ashley, 16 Oct 2026, "the chat bubbles colour
// is too bright"; from three options, "soft tint"). It replaced her 27 Sep flat
// main colour: the card colour with a hint of the main colour, the card's own
// text, and a mint hairline. Compared against probes of the same mix, so it
// follows every theme and accent.
check('coach bubbles are the soft tint — not the bright main colour — with the card\'s own ink, no fade', coach.length >= 5 && coach.every(b => b.bg === R.tokens.coachFill && b.bg !== R.tokens.primary && b.bgImage === 'none' && b.color === R.tokens.onCard), { coach: coach.map(b => [b.bg, b.bgImage.slice(0, 40), b.color]), fill: R.tokens.coachFill, primary: R.tokens.primary, ink: R.tokens.onCard })
check('...with a 1px mint hairline, and none of the avatar\'s glow', coach.every(b => b.borderWidth === 1 && b.borderStyle === 'solid' && b.borderColor === R.tokens.coachEdge && b.shadow === 'none'), coach.map(b => [b.borderWidth, b.borderColor, b.shadow]))
check('...and your bubbles are flat, no gradient', users.every(b => b.bgImage === 'none'), users.map(b => b.bgImage))
const coachLinks = coach.flatMap(b => b.links), coachRetry = coach.flatMap(b => b.retry)
check('a link inside a coach bubble is the accent text, underlined', coachLinks.length >= 1 && coachLinks.every(l => l.color === R.tokens.primaryText && /underline/.test(l.underline)), coachLinks)
check('a "tap to retry" inside a coach bubble is the accent text, not amber', coachRetry.length >= 1 && coachRetry.every(r => r.color === R.tokens.primaryText && Number(r.weight) >= 500), coachRetry)

console.log('\n[4] Corners (2b): 20px all round, one 6px tail on the sender side of the last bubble')
const expectRadius = (role, pos) => {
  const tail = pos === 'last' || pos === 'single' ? 6 : 20
  return role === 'user' ? [20, 20, tail, 20] : [20, 20, 20, tail]
}
const wrong = all.filter(b => b.radius.join() !== expectRadius(b.role, b.position).join())
check('every bubble\'s corners match its place in the group', all.length >= 9 && wrong.length === 0, wrong.map(b => [b.role, b.position, b.radius]))
const positions = new Set(all.map(b => `${b.role}:${b.position}`))
check('...tested on firsts and lasts for BOTH senders, not only singles', ['user:first', 'user:last', 'assistant:first', 'assistant:last', 'user:single', 'assistant:single'].every(p => positions.has(p)), [...positions])
const cardGroup = R.groups[4]
check('a card between two coach bubbles does not count as a bubble: they are first and last', cardGroup?.bubbles.map(b => b.position).join() === 'first,last', cardGroup?.bubbles.map(b => b.position))

console.log('\n[5] The avatar and the time — once per group; the header names the coach')
const coachGroups = R.groups.filter(g => g.role === 'assistant'), userGroups = R.groups.filter(g => g.role === 'user')
// RE-ANCHORED 31 Oct 2026 (2b): a coach group OPENS with its avatar, name and time; still once per group. The
// name is "Trainer" (her 10 Oct ruling keeps the handoff's "COACH" off the screen); your groups carry none.
// 20 Nov 2026, his "Yes": the label says "Personal TrAIner", the header's one name.
check('every coach group carries its name once, "Personal TrAIner"; your groups none', coachGroups.length >= 4 && coachGroups.every(g => g.names.length === 1 && g.names[0].text === 'Personal TrAIner') && userGroups.every(g => g.names.length === 0), R.groups.map(g => g.names.map(n => n.text)))
check('every coach group has one 22px avatar, in the header row ABOVE its first bubble or card', coachGroups.every(g => g.avatars.length === 1 && near(g.avatars[0].width, 22) && g.avatars[0].bottom <= (g.items[0]?.box.top ?? -1)), coachGroups.map(g => [g.avatars.length, g.avatars[0]?.width, g.avatars[0]?.bottom, g.items[0]?.box.top]))
check('no user group has an avatar', userGroups.every(g => g.avatars.length === 0))
check('every group shows its time once: the coach\'s in its header row, yours under your last bubble', R.groups.slice(0, 7).every(g => g.times.length === 1 && (g.role === 'user' ? g.times[0].box.top >= g.items[g.items.length - 1]?.box.bottom : g.times[0].box.bottom <= (g.items[0]?.box.top ?? -1) && near(g.times[0].box.top + g.times[0].box.height / 2, g.avatars[0].top + g.avatars[0].height / 2, 3))), R.groups.map(g => [g.role, g.times.length]))
check('...small and muted (11-12px, the muted colour), and it reads as a time', R.groups.slice(0, 7).every(g => g.times[0] && g.times[0].fontSize >= 11 && g.times[0].fontSize <= 12 && g.times[0].color === R.tokens.muted && /^\d{1,2}:\d{2}\s?(AM|PM)$/.test(g.times[0].text)), R.groups.map(g => g.times[0]))

console.log('\n[6] A card belongs to the coach\'s group')
const card = cardGroup?.cards[0]
const before = cardGroup?.bubbles[0], after = cardGroup?.bubbles[1]
check('the card is between its two bubbles, inside the same group', !!card && before.box.bottom <= card.box.top && card.box.bottom <= after.box.top, { card, before: before?.box, after: after?.box })
check('...lined up with the coach\'s bubbles, and 6px from each', !!card && near(card.box.left, before.box.left) && near(card.box.top - before.box.bottom, 6) && near(after.box.top - card.box.bottom, 6), { left: [card?.box.left, before?.box.left], gaps: [card?.box.top - before?.box.bottom, after?.box.top - card?.box.bottom] })

console.log('\n[6b] The chat is the page (design 2a)')
await call(() => { const s = document.querySelector('[data-testid="chat-scroller"]'); if (s) s.scrollTop = s.scrollHeight; return true })
await wait(400)
const P = await call(readPage)
// RE-ANCHORED 31 Oct 2026 (2b): the header's top row is 64px (a 36px avatar, the names, the live line); the
// context strip, when it has a pill, sits inside the header under that row, so the header is the row plus the strip.
// RE-ANCHORED 20 Nov 2026 (his request): no context strip and no live line any more, so the header is its 64px row.
check('the header runs across the top of the screen: one 64px row, no context strip under it', !!P.header && near(P.header.top, 0) && near(P.header.width, P.viewport.w) && near(P.header.height, 64) && P.strip == null, { header: P.header, strip: P.strip })
check('...with one name, "Personal TrAIner" (22px, bold, no avatar beside it: the body look, 2 Jan 2027; his 20 Nov "just Personal TrAIner")',
  P.avatar == null && P.title?.text === 'Personal TrAIner' && P.title?.size === 22 && Number(P.title?.weight) >= 700 && P.sub == null,
  { avatar: P.avatar?.width, glow: P.avatarGlow, title: P.title, sub: P.sub })
check('...and no "Sees today\'s session" line', P.live == null, P.live)
check('...then the 40px clear button, then the settings gear, both in the header', !!P.clear && !!P.gear && near(P.clear.width, 40) && P.gear.left >= P.clear.right && P.clear.top >= P.header.top && P.gear.bottom <= P.header.bottom, { clear: P.clear, gear: P.gear })
check('the thread fills everything between the header and the composer', !!P.scroller && near(P.scroller.top, P.header?.bottom) && near(P.scroller.bottom, P.composer?.top), { header: P.header?.bottom, scroller: P.scroller, composer: P.composer?.top })
check('...with no scrollbar showing', P.scrollbar === 'none', P.scrollbar)
check('the composer sits straight on the tab bar — no gap, no overlap', !!P.composer && !!P.nav && near(P.composer.bottom, P.nav.top) && near(P.screen?.bottom, P.nav.top), { composer: P.composer?.bottom, nav: P.nav?.top, screen: P.screen?.bottom })
// 2b: the pill is 52px with a 26px radius (was 22).
check('...on the page itself, no band or line of its own, with the 52px glass pill (26px radius) inside', P.composerBg === 'rgba(0, 0, 0, 0)' && P.composerBorderTop === 0 && P.pillRadius === 26 && near(P.pillH, 52), { bg: P.composerBg, deep: P.tokens.deep, border: P.composerBorderTop, pill: P.pillRadius, h: P.pillH })
check('the tab bar\'s chat button lies flat (44px, inside the bar) and covers none of the composer', !!P.disc && near(P.disc.width, 44) && P.disc.top >= P.nav.top - 0.5 && P.disc.top >= P.composer.bottom - 0.5, { disc: P.disc, nav: P.nav?.top, composer: P.composer?.bottom })
check('the newest message sits above the composer', P.lastGroupBottom !== null && P.lastGroupBottom <= P.composer.top + 0.5, { last: P.lastGroupBottom, composer: P.composer?.top })

await call(() => { const s = document.querySelector('[data-testid="chat-thread"]')?.parentElement; if (s) s.scrollTop = 0; return true })
await wait(300)
await shoot('chat-bubbles')
await call(() => { document.querySelectorAll('[data-testid="chat-group"]')[4]?.scrollIntoView({ block: 'center' }); return true })
await wait(300)
await shoot('chat-bubbles-card')

console.log('\n[7] The typing dots join the coach\'s group')
await call(() => {
  const t = document.querySelector('textarea')
  const set = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set
  set.call(t, 'Thanks, will do.'); t.dispatchEvent(new Event('input', { bubbles: true }))
  return true
})
await wait(300)
await call(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); b?.click(); return !!b })
let typing = null
for (let i = 0; i < 20 && !typing; i++) {
  await wait(250)
  typing = await call(() => {
    const groups = [...document.querySelectorAll('[data-testid="chat-group"]')]
    const g = groups[groups.length - 1]
    const dots = g?.querySelector('[data-testid="chat-bubble"] .animate-bounce')
    if (!dots) return null
    return {
      role: g.dataset.role,
      names: g.querySelectorAll('[data-testid="chat-group-name"]').length,
      avatars: g.querySelectorAll('[data-testid="chat-avatar"]').length,
      times: g.querySelectorAll('[data-testid="chat-group-time"]').length,
      prevRole: groups[groups.length - 2]?.dataset.role,
      prevLast: groups[groups.length - 2]?.querySelector('[data-testid="chat-bubble"]:last-of-type')?.textContent.trim(),
      // Colours on the mint (27 Sep 2026), each against a probe painted from
      // the SAME token at the same strength, so the check follows the theme.
      bubbleImage: getComputedStyle(dots.closest('[data-testid="chat-bubble"]')).backgroundImage,
      bubbleBg: getComputedStyle(dots.closest('[data-testid="chat-bubble"]')).backgroundColor,
      dot: getComputedStyle(dots).backgroundColor,
      label: getComputedStyle(dots.parentElement.parentElement).color,
      want: (() => {
        const d = document.createElement('div'); document.body.appendChild(d)
        d.style.backgroundColor = 'color-mix(in oklab, var(--muted-foreground) 60%, transparent)'
        d.style.color = 'var(--muted-foreground)'
        d.style.borderTopColor = 'color-mix(in oklab, var(--primary) 14%, var(--card))'
        const cs = getComputedStyle(d), v = { dot: cs.backgroundColor, label: cs.color, primary: cs.borderTopColor }; d.remove(); return v
      })(),
    }
  })
}
await call(() => { const s = document.querySelector('[data-testid="chat-thread"]')?.parentElement; if (s) s.scrollTop = s.scrollHeight; return true })
await wait(200)
await shoot('chat-bubbles-typing')
check('while the coach is typing, the dots are a bubble in a COACH group with its avatar and name', typing?.role === 'assistant' && typing?.names === 1 && typing?.avatars === 1, typing)
check('...and the group shows no time until the reply lands', typing?.times === 0, typing)
check('the typing bubble is the soft tint too, its dots and "Thinking" in the quiet text colour', !!typing && typing.bubbleImage === 'none' && typing.bubbleBg === typing.want.primary && typing.dot === typing.want.dot && typing.label === typing.want.label, typing && { image: typing.bubbleImage?.slice(0, 50), bg: typing.bubbleBg, dot: typing.dot, label: typing.label, want: typing.want })
check('...and what she just sent is in the user group before it', typing?.prevRole === 'user', typing)
// "Jump to latest" appears when something new arrives while she is scrolled
// UP — so scroll up while the coach is typing, then let the reply land.
await call(() => { const s = document.querySelector('[data-testid="chat-scroller"]'); if (s) { s.scrollTop = 0; s.dispatchEvent(new Event('scroll')) } return true })
await wait(300)
await call(() => { window.__release?.(); return true })
let jump = null
for (let i = 0; i < 20 && !jump; i++) {
  await wait(250)
  jump = await call(() => {
    const b = [...document.querySelectorAll('button')].find(x => /Jump to latest/.test(x.textContent || ''))
    if (!b) return null
    const r = b.parentElement.getBoundingClientRect(), s = document.querySelector('[data-testid="chat-scroller"]').getBoundingClientRect(), c = document.querySelector('[data-testid="chat-composer"]').getBoundingClientRect()
    return { bottom: r.bottom, scrollerBottom: s.bottom, composerTop: c.top }
  })
}
await shoot('chat-bubbles-jump')
check('"Jump to latest" sits 12px above the bottom of the thread, clear of the composer', !!jump && near(jump.bottom, jump.scrollerBottom - 12) && jump.bottom <= jump.composerTop, jump)
await call(() => { [...document.querySelectorAll('button')].find(x => /Jump to latest/.test(x.textContent || ''))?.click(); return true })
let landed = null
for (let i = 0; i < 20 && !landed; i++) {
  await wait(300)
  landed = await call(() => {
    const groups = [...document.querySelectorAll('[data-testid="chat-group"]')]
    const g = groups[groups.length - 1]
    if (!g || !/Keep the rows light/.test(g.textContent)) return null
    return {
      role: g.dataset.role,
      bubbles: g.querySelectorAll('[data-testid="chat-bubble"]').length,
      dots: g.querySelectorAll('.animate-bounce').length,
      time: g.querySelector('[data-testid="chat-group-time"]')?.textContent.trim() ?? null,
      coachGroupsAtEnd: groups.slice(-2).map(x => x.dataset.role),
    }
  })
}
check('the reply takes the dots\' place in the same coach group — one bubble, no dots', landed?.role === 'assistant' && landed?.bubbles === 1 && landed?.dots === 0, landed)
check('...and now shows the time it arrived', typeof landed?.time === 'string' && /^\d{1,2}:\d{2}\s?(AM|PM)$/.test(landed.time), landed)
let chips = []
for (let i = 0; i < 20 && chips.length < 2; i++) {
  await wait(250)
  chips = await call(() => [...document.querySelectorAll('button')].filter(b => /^(Sounds good|What weight\?)$/.test((b.textContent || '').trim()))
    .map(b => { const s = getComputedStyle(b); const r = b.getBoundingClientRect(); return { h: r.height, minH: parseFloat(s.minHeight), padL: parseFloat(s.paddingLeft), border: parseFloat(s.borderTopWidth), right: r.right, vw: innerWidth } }))
}
// 2b: 15px sides, a violet hairline, one line each. RE-ANCHORED 8 Nov 2026 (QA round 3): "never wrapped" let a chip
// longer than the screen run off its edge; a chip that fits is still one 40px line, and none goes past the screen.
check('the reply\'s tap-to-answer chips are 40px tall with 15px sides, a 1px hairline, one line each, inside the screen', chips.length === 2 && chips.every(c => c.minH === 40 && c.h === 40 && c.padL === 15 && c.border === 1 && c.right <= c.vw), chips)
// FOUND HERE, 26 Sep 2026, NOT FIXED: tap "Jump to latest" while a reply is
// still arriving and the thread stops short when the reply's chips appear —
// the jump scrolls SMOOTHLY, the scroll handler reads "not near the bottom"
// part-way through, so the late chips are not followed (48px short,
// measured). Proven by switching the jump to instant: every check here then
// passes. It is a scroll HANDLER, which the design-2a brief put out of
// scope, so it is named in BACKLOG as its own task and deliberately not
// checked here until that fix is agreed. What IS checked: the send button.
let sendBox = null
for (let i = 0; i < 12 && !sendBox; i++) {
  await wait(250)
  sendBox = await call(() => {
    const c = document.querySelector('[data-testid="chat-composer"]').getBoundingClientRect()
    const s = document.querySelector('[data-testid="chat-composer"] [data-composer-lead]')?.getBoundingClientRect()
    return s ? { send: { left: s.left, right: s.right, top: s.top, bottom: s.bottom }, composer: { left: c.left, right: c.right, top: c.top, bottom: c.bottom } } : null
  })
}
check('the composer\'s one button (mic or send, her 6 Nov WhatsApp ruling) is inside the composer', !!sendBox && sendBox.send.left >= sendBox.composer.left && sendBox.send.right <= sendBox.composer.right && sendBox.send.top >= sendBox.composer.top && sendBox.send.bottom <= sendBox.composer.bottom, sendBox)
await wait(1500)
await wait(300)
await shoot('chat-bubbles-reply')

// THE LIGHT THEMES (19 Dec 2026, his "All 20, light and dark"): the app flags paper with data-canvas="light" beside the
// theme, and the accent's paper steps hang off that flag. Which themes are paper is READ off the stylesheet (the rule
// that gives them color-scheme: light), never listed here, so the driver sets the flag exactly where the store would.
await call(() => {
  window.__lightThemes = [...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules] } catch { return [] } })
    .filter(r => r.style && r.style.colorScheme === 'light')
    .flatMap(r => (r.selectorText || '').split(',').map(x => x.trim().match(/^\[data-theme="([a-z]+)"\]$/)?.[1]).filter(Boolean))
})
const lightThemes = await call(() => window.__lightThemes)
console.log(`      light themes read off the stylesheet: ${lightThemes.length} (${lightThemes.join(', ')})`)
check('the eleven light themes are found in the stylesheet (sanity check on the flag below)', lightThemes.length === 11, lightThemes)
console.log('\n[8] Readable in every kind of theme — the ink is the theme\'s own, never a fixed white')
// The request said white text on the main colour. Every theme and accent
// already names the ink that reads on its own main colour (--primary-
// foreground), and white on the default mint measures 1.5:1. So the bubble
// uses that ink, which IS white exactly where the app decided white reads.
//
// MEASURED ACROSS ALL 81 THEME x ACCENT PAIRS, 26 Sep 2026: 75 reach 4.5:1.
// The six that do not are coral and rose on the three light themes, where the
// app's OWN pair is white on a mid-tone fill (3.4-3.9:1) — the same pair every
// main button uses there. That is a token decision outside a layout change and
// is Ashley's to make; it is named here, not hidden, and held to the 3:1 floor
// so it cannot quietly get worse. GONE 16 Oct 2026 with the soft tint: the coach's text is the card's ink now.
// Every theme is dark since 27 Nov 2026 (Ashley: Nightshift plus four violet themes). One sample a theme, three with an
// accent that is not their own.
// Since 19 Dec 2026 two of his light palettes too, one on its own colours and one with an override.
const THEMES = [['nightshift', 'theme'], ['ruby', 'theme'], ['sapphire', 'sky'], ['emerald', 'rose'], ['amethyst', 'gold'], ['teal', 'theme'], ['golden', 'coral']]
const contrasts = []
for (const [theme, accent] of THEMES) {
  const c = await call((theme, accent) => {
    const el = document.documentElement
    el.setAttribute('data-theme', theme); el.setAttribute('data-accent', accent)
    if ((window.__lightThemes || []).includes(theme)) el.setAttribute('data-canvas', 'light'); else el.removeAttribute('data-canvas')
    // THROUGH A CANVAS (16 Oct 2026): a colour-mix computes to an oklab() string, and reading its digits as
    // 0-255 numbers called the soft tint near-black (1.2:1). The canvas gives sRGB whatever the browser reports.
    const toRGB = css => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3) }
    const lum = str => {
      const [r, g, b] = toRGB(str).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }
    const pick = role => document.querySelector(`[data-testid="chat-bubble"][data-role="${role}"]`)
    const u = pick('user'), a = pick('assistant')
    const cs = e => e ? getComputedStyle(e) : null
    return {
      theme: `${theme}/${accent}`,
      user: u ? Math.round(ratio(cs(u).color, cs(u).backgroundColor) * 10) / 10 : 0,
      coach: a ? Math.round(ratio(cs(a).color, cs(a).backgroundColor) * 10) / 10 : 0,
      coachInk: a ? cs(a).color : null,
    }
  }, theme, accent)
  contrasts.push(c)
  if (theme === 'ruby') { await wait(250); await shoot('chat-bubbles-ruby') }
}
console.log('      ' + contrasts.map(c => `${c.theme}: you ${c.user}:1, coach ${c.coach}:1`).join('\n      '))
// YOURS IS PLAIN since 28 Sep 2026, so the accent no longer touches it and the
// six named shortfalls below are the COACH's alone (its fill is the accent).
check('your bubbles read at 4.5:1 or better in every sample', contrasts.length === THEMES.length && THEMES.length >= 7 && contrasts.every(c => c.user >= 4.5), contrasts)
// Since the soft tint (16 Oct 2026) the coach's text is the card's own ink on a card-like fill, so the six
// named shortfalls of the bright mint (coral and rose on light themes) are gone: no exceptions.
check('the COACH\'s text reads at 4.5:1 or better in every sample too — no named exceptions any more', contrasts.length === THEMES.length && THEMES.length >= 7 && contrasts.every(c => c.coach >= 4.5), contrasts)

// THE COACH'S BUBBLE, READ IN EVERY THEME (27 Sep 2026). The reader measures
// whatever the bubble actually draws: a flat fill is one colour, and a fade —
// should one ever come back — is read at BOTH ends off the bubble's own
// computed stops, never off a copy written here. Colours go through a canvas
// to sRGB, because the browser can report a colour in oklab.
//
// HISTORY, so the numbers below mean something. Her brief first gave the
// bubble the avatar's fade; measured, its darker bottom and lighter top put
// long messages at 3.3:1 in Graphite, 4.0:1 in Midnight and 3.8:1 in Frost.
// From three options she chose the flat main colour, which reads in all nine
// themes on their own colours. The same flat fill is your bubble's, so across
// every accent it shares your bubble's six named shortfalls (coral and rose on
// the three light themes, the app's own colour pair).
const themeNames = await call(() => [...new Set([...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules] } catch { return [] } })
  .flatMap(r => (r.selectorText || '').split(',').map(x => x.trim().match(/^\[data-theme="([a-z]+)"\]$/)?.[1])).filter(Boolean))])
// "theme" is the theme's own colour (no override rule of its own), then every
// override the stylesheet defines.
const accentNames = await call(() => [...new Set(['theme', ...[...document.styleSheets].flatMap(sh => { try { return [...sh.cssRules] } catch { return [] } })
  .flatMap(r => (r.selectorText || '').split(',').map(x => x.trim().match(/\[data-accent="([a-z]+)"\]$/)?.[1])).filter(Boolean)])])
function readCoachInk(theme, accent) {
  const el = document.documentElement
  el.setAttribute('data-theme', theme); el.setAttribute('data-accent', accent)
  if ((window.__lightThemes || []).includes(theme)) el.setAttribute('data-canvas', 'light'); else el.removeAttribute('data-canvas')
  const toRGB = css => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3) }
  const probe = css => { const d = document.createElement('div'); d.style.backgroundColor = css; document.body.appendChild(d); const v = getComputedStyle(d).backgroundColor; d.remove(); return toRGB(v) }
  const lum = rgb => rgb.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return Math.round((x + 0.05) / (y + 0.05) * 100) / 100 }
  const bubble = document.querySelector('[data-testid="chat-bubble"][data-role="assistant"]')
  const mine = document.querySelector('[data-testid="chat-bubble"][data-role="user"]')
  const page = document.querySelector('[data-testid="chat-screen"]')
  if (!bubble || !mine || !page) return { theme, accent, top: 0, bottom: 0, pageTop: 0, pageBottom: 0, flat: false, sameAsYours: false, mine: 0, mineBg: '', mineInk: '', apart: 0, edge: 0, panel: 0, listen: 0 }
  const listenBtn = bubble.querySelector('[data-listen]')
  const over = (css, under) => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = under; x.fillRect(0, 0, 1, 1); x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3) }
  const cs = getComputedStyle(bubble)
  const ink = toRGB(cs.color), bg = toRGB(getComputedStyle(page).backgroundColor)
  const image = cs.backgroundImage
  const inner = (image.match(/^linear-gradient\((.*)\)$/) || [])[1] || ''
  const parts = []; let depth = 0, cur = ''
  for (const ch of inner) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { parts.push(cur.trim()); cur = '' } else cur += ch }
  if (cur.trim()) parts.push(cur.trim())
  const stops = parts.filter(t => !/deg|^to /.test(t)).map(t => t.replace(/\s+[\d.]+%$/, ''))
  const fill = toRGB(cs.backgroundColor)
  const top = stops.length >= 2 ? probe(stops[0]) : fill, bottom = stops.length >= 2 ? probe(stops[stops.length - 1]) : fill
  return {
    theme, accent,
    top: ratio(ink, top), bottom: ratio(ink, bottom),
    pageTop: ratio(bg, top), pageBottom: ratio(bg, bottom),
    flat: image === 'none',
    sameAsYours: image === 'none' && cs.backgroundColor === getComputedStyle(mine).backgroundColor && cs.color === getComputedStyle(mine).color,
    // YOURS (28 Sep 2026): its text on its own fill; how far its fill is from
    // the coach's; and its hairline and its fill against the page.
    // Its glass is lightest at the top: the panel's own first colour, held as well as the card under it.
    mine: Math.min(...[getComputedStyle(mine).backgroundColor, `color-mix(in srgb, var(--chart-2) ${document.documentElement.dataset.canvas === 'light' ? 6 : 20}%, var(--card))`].map(c => ratio(toRGB(getComputedStyle(mine).color), probe(c)))),
    mineBg: toRGB(getComputedStyle(mine).backgroundColor).join(), mineInk: toRGB(getComputedStyle(mine).color).join(),
    apart: ratio(fill, toRGB(getComputedStyle(mine).backgroundColor)),
    // THE COACH'S MINT HAIRLINE (16 Oct 2026): against the page, and against your hairline.
    coachEdge: ratio(toRGB(cs.borderTopColor), bg),
    edgesApart: ratio(toRGB(cs.borderTopColor), toRGB(getComputedStyle(mine).borderTopColor)),
    edge: ratio(toRGB(getComputedStyle(mine).borderTopColor), bg),
    panel: ratio(toRGB(getComputedStyle(mine).backgroundColor), bg),
    // THE LISTEN ICON (31 Oct 2026) sits on the page beside the bubble: its ink against the page, BLENDED onto the
    // page first — a see-through ink read on its own reports its full colour (found by a MISSED mutation).
    listen: listenBtn ? ratio(over(getComputedStyle(listenBtn).color, getComputedStyle(page).backgroundColor), bg) : 0,
  }
}
// The canvas conversion is itself checked first, on colours whose answer is
// known, so a browser that refused the colour could not pass as black text.
const toRgbSanity = await call(() => {
  const toRGB = css => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).join() }
  return [toRGB('rgb(10, 20, 30)'), toRGB('oklab(1 0 0)'), toRGB('color-mix(in oklab, rgb(0, 0, 0) 50%, white)')]
})
check('the colour reader turns rgb, oklab and a colour-mix into the right sRGB (sanity)', toRgbSanity[0] === '10,20,30' && toRgbSanity[1] === '255,255,255' && toRgbSanity[2] === '99,99,99', toRgbSanity)
const ownAccent = []
for (const theme of themeNames) ownAccent.push(await call(readCoachInk, theme, 'theme'))
console.log('      coach text on its bubble, each theme on its own colours: ' + ownAccent.map(x => `${x.theme} ${Math.min(x.top, x.bottom)}:1`).join(', '))
check('every theme there is was measured (31 in the stylesheet since 19 Dec 2026)', ownAccent.length >= 31, ownAccent.map(x => x.theme))
check('in every theme the coach bubble is one flat colour, and NOT the same as yours', ownAccent.length >= 5 && ownAccent.every(x => x.flat && !x.sameAsYours), ownAccent.map(x => [x.theme, x.flat, x.sameAsYours]))
console.log('      yours, each theme: ' + ownAccent.map(x => `${x.theme} text ${x.mine}:1, apart from the coach ${x.apart}:1, outline ${x.edge}:1, panel ${x.panel}:1 against the page`).join('\n        '))
check('the coach\'s text reads at 4.5:1 or better in EVERY theme on its own colours — no named exceptions', ownAccent.length >= 5 && ownAccent.every(x => Math.min(x.top, x.bottom) >= 4.5), ownAccent.map(x => [x.theme, Math.min(x.top, x.bottom)]))
// THE SOFT TINT IS MEANT TO BE QUIET (her 16 Oct 2026 ruling replaced the bright mint, whose 2.2:1 separation
// floor lived here). What says "the coach" now is the tint, its mint hairline, the side and the avatar. The
// hairline is held instead: just under the faintest measured on the day (1.22:1 against the page, 16 Oct 2026).
const COACH_EDGE_FLOOR = 1.2
console.log('      coach bubble against the page: ' + ownAccent.map(x => `${x.theme} fill ${Math.min(x.pageTop, x.pageBottom)}:1, hairline ${x.coachEdge}:1`).join(', '))
check(`in every theme the coach bubble's mint hairline stands off the page, ${COACH_EDGE_FLOOR}:1 or more`, ownAccent.length >= 5 && ownAccent.every(x => x.coachEdge >= COACH_EDGE_FLOOR), ownAccent.map(x => [x.theme, x.coachEdge]))
// THE ACCENT OVERRIDE: every theme with every accent. The bubble must stay the
// same flat colour as yours wherever she has taken the accent; the readability
// of each pair is printed, and it is your bubble's own figure.
const everyPair = []
for (const theme of themeNames) for (const accent of accentNames) everyPair.push(await call(readCoachInk, theme, accent))
const pairsOk = everyPair.filter(x => Math.min(x.top, x.bottom) >= 4.5).length
console.log(`      every theme x accent: ${pairsOk} of ${everyPair.length} reach 4.5:1; lowest ${Math.min(...everyPair.map(x => Math.min(x.top, x.bottom)))}:1`)
check('every theme with every accent was tried (279 pairs since 19 Dec 2026)', everyPair.length >= 279 && accentNames.length >= 9, [everyPair.length, accentNames])
check('...and in every one of them the coach bubble is flat and NOT the same as yours', everyPair.length >= 45 && everyPair.every(x => x.flat && !x.sameAsYours), everyPair.filter(x => !(x.flat && !x.sameAsYours)).map(x => `${x.theme}/${x.accent}`))
console.log(`      coach hairline across all ${everyPair.length} pairs: against the page lowest ${Math.min(...everyPair.map(x => x.coachEdge))}:1, against your hairline lowest ${Math.min(...everyPair.map(x => x.edgesApart))}:1 (${everyPair.slice().sort((a, b) => a.edgesApart - b.edgesApart).slice(0, 3).map(x => `${x.theme}/${x.accent} ${x.edgesApart}`).join(', ')})`)
console.log(`      yours across all ${everyPair.length} pairs: text lowest ${Math.min(...everyPair.map(x => x.mine))}:1; apart from the coach lowest ${Math.min(...everyPair.map(x => x.apart))}:1 (${everyPair.slice().sort((a, b) => a.apart - b.apart).slice(0, 3).map(x => `${x.theme}/${x.accent} ${x.apart}`).join(', ')})`)
// YOURS, IN EVERY PAIR (28 Sep 2026). Floors set just under the lowest measured
// that day, the SEPARATION_FLOOR convention: your fill against the coach's
// lowest 2.26:1 (gold on Linen; gold, a pale accent, on the three light
// themes is the closest pair), your hairline against the page lowest 1.32:1
// (Frost, the app's own panel hairline, as faint as every panel there).
// 16 Oct 2026: the soft tint sits close to your panel by design. Floor just under the closest measured that
// day (1.1:1, gold on Linen); the coach's fill is never your fill (checked above in every pair).
const APART_FLOOR = 1.08
const EDGE_FLOOR = 1.3
check('your text reads at 4.5:1 or better in every theme with every accent', everyPair.length >= 45 && everyPair.every(x => x.mine >= 4.5), everyPair.filter(x => x.mine < 4.5).map(x => `${x.theme}/${x.accent} ${x.mine}`))
check('...and the accent does not touch your bubble: one fill and one ink per theme', themeNames.every(t => new Set(everyPair.filter(x => x.theme === t).map(x => `${x.mineBg}|${x.mineInk}`)).size === 1), themeNames.map(t => [t, new Set(everyPair.filter(x => x.theme === t).map(x => x.mineBg)).size]))
check(`...your bubble and the coach's are never the same fill, ${APART_FLOOR}:1 apart or more in every pair`, everyPair.length >= 45 && everyPair.every(x => x.apart >= APART_FLOOR), everyPair.filter(x => x.apart < APART_FLOOR).map(x => `${x.theme}/${x.accent} ${x.apart}`))
// LISTEN (her 31 Oct 2026 ruling): an icon is a non-text control, so WCAG asks 3:1 against what it sits on. Measured
// in every pair; a missing button reads 0 and fails.
console.log(`      listen icon against the page across all ${everyPair.length} pairs: lowest ${Math.min(...everyPair.map(x => x.listen))}:1`)
check('the coach bubble\'s Listen icon reads at 3:1 or better against the page in every theme with every accent', everyPair.length >= 45 && everyPair.every(x => x.listen >= 3), everyPair.filter(x => x.listen < 3).map(x => `${x.theme}/${x.accent} ${x.listen}`))
check(`...and its hairline stands off the page, ${EDGE_FLOOR}:1 or more, in every theme`, ownAccent.length >= 5 && ownAccent.every(x => x.edge >= EDGE_FLOOR), ownAccent.map(x => [x.theme, x.edge]))
await call(() => { const el = document.documentElement; el.setAttribute('data-theme', 'nightshift'); el.setAttribute('data-accent', 'theme'); return true })

console.log('\n[9] A running timer\'s dock never covers the composer')
// A real stopwatch, started on the harness page, raises the REAL BottomDock
// — the dock that was reported covering the input from a gym floor.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?seed=groups&dock=1` })
let dock = null
for (let i = 0; i < 30 && !dock; i++) {
  await wait(400)
  dock = await call(() => {
    const d = [...document.querySelectorAll('div.fixed.z-50')].find(e => e.getBoundingClientRect().height > 0)
    const c = document.querySelector('[data-testid="chat-composer"]')
    if (!d || !c) return null
    const db = d.getBoundingClientRect(), cb = c.getBoundingClientRect(), nav = document.querySelector('nav[aria-label="Primary"]').getBoundingClientRect()
    return { dockTop: db.top, dockBottom: db.bottom, composerTop: cb.top, composerBottom: cb.bottom, navTop: nav.top }
  })
}
await shoot('chat-bubbles-dock')
check('with a timer running, the dock is up (sanity: this section is about something)', !!dock && dock.dockBottom <= dock.navTop, dock)
check('...and the composer sits directly on top of it, not underneath', !!dock && near(dock.composerBottom, dock.dockTop) && dock.composerTop < dock.dockTop, dock)

console.log('\n[10] On every other tab, the chat button is still the raised disc')
// ?seed=nudge puts the harness on Home with the chat off screen — the same
// tab bar component, asked the other half of the question.
await send('Page.navigate', { url: `http://127.0.0.1:${port}/?seed=nudge` })
let other = null
for (let i = 0; i < 20 && !other; i++) {
  await wait(300)
  other = await call(() => {
    const nav = document.querySelector('nav[aria-label="Primary"]')
    const disc = nav ? [...nav.querySelectorAll('button')].find(b => /^Chat/.test(b.getAttribute('aria-label') || '')) : null
    if (!disc) return null
    const d = disc.getBoundingClientRect(), n = nav.getBoundingClientRect()
    return { discWidth: d.width, discTop: d.top, navTop: n.top, current: disc.getAttribute('aria-current') }
  })
}
// Measured 26 Sep 2026: the raised disc's top sits 8px above the bar's (its
// -24px margin inside a centred 64px row). The first version of this check
// guessed "more than 10px" and failed on correct code.
// RE-ANCHORED 2 Jan 2027: the bar floats (the body look), and its disc is 52px inside it, as drawn.
check('off the chat, the disc is the larger one, 52px, whole inside the floating bar', !!other && near(other.discWidth, 52) && other.discTop >= other.navTop && other.current === null, other)

chrome.kill(); server.close()
console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} check(s) failed\n`); process.exit(1) }
console.log('The coach chat reads as grouped bubbles.\n')
