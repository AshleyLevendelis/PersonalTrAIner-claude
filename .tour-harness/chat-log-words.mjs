// ---------------------------------------------------------------------------
// WHAT THE CHAT SAYS WHEN IT HAS LOGGED A WORKOUT, on a real screen (19 Nov 2026).
//
// The coach exam of 18 Nov: "squats done, got 50kg for all three sets" was a first at that weight and got a card
// with no words. A tester the same week: the bubble above the card was the card's own title, so "Logged · <day>"
// read twice, and still said so after Undo.
//
// The model is stubbed at the fetch boundary with the tool call it makes (the lift's name and "3x8 at N kg", as he
// would say it); everything after that is the app's own code: the parse, the write, the record engine, the line.
// test:chat-log-words holds the function; this holds what he sees, and where.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9966, page: 'chat.html', name: 'chat-log-words' })
const { send, ev, shoot, check, wait, go, finish, until } = d

await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const body = JSON.parse(init && init.body ? init.body : '{}')
      const said = String(body.message || '')
      // "... on 2026-09-15" is the date the coach passes for a session from an earlier day.
      const m = /^did (.+?) (\\d+x\\d+ at [\\d.]+ ?kg)(?: on (\\S+))?$/.exec(said)
      // "did X 2x8 at 50 kg and X 2x6 at 55 kg on D": TWO groups of one lift in one message (the lead's SHOULD 4).
      const two = /^did (.+?) (\\d+x\\d+ at [\\d.]+ ?kg) and (.+?) (\\d+x\\d+ at [\\d.]+ ?kg) on (\\S+)$/.exec(said)
      const logWorkout = two ? { date: two[5], corrects_previous: false, entries: [{ raw_text: said, exercise_phrase: two[1], sets_phrase: two[2] }, { raw_text: said, exercise_phrase: two[3], sets_phrase: two[4] }] }
        : m ? { date: m[3] || null, corrects_previous: false, entries: [{ raw_text: said, exercise_phrase: m[1], sets_phrase: m[2] }] } : undefined
      return new Response(JSON.stringify({ reply: logWorkout ? '' : 'Sure.', logWorkout }), { status: 200, headers: { 'Content-Type': 'application/json' } })
    }
    return realFetch(url, init)
  }
` })

const setValue = `(el, v) => {
  Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(el, v)
  el.dispatchEvent(new Event('input', { bubbles: true }))
}`
const say = async text => {
  await ev(`(() => { const t = document.querySelector('textarea'); if (t) (${setValue})(t, ${JSON.stringify(text)}) })()`)
  await wait(400)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => /send/i.test(b.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
// What he reads: the page's text, the last coach bubble, and where that bubble sits.
const READ = `(() => {
  const text = document.body.innerText
  // The line above the card: a leaf whose WHOLE text is one of the app's three log lines (the card's own "was taken
  // back" detail is a different sentence and is not it).
  const best = [...document.querySelectorAll('*')].filter(e => e.children.length === 0 && /^(That's a new best on .*|Got it, that's (logged|corrected)\\.|That's taken back\\.)$/.test((e.textContent || '').trim())).pop()
  const r = best ? best.getBoundingClientRect() : null
  return {
    // The title as a line of its own (the put-back detail quotes it inside a sentence, which is not the title).
    titles: (text.match(/^Logged · \\w+$/gm) || []).length,
    line: best ? best.textContent.trim() : null,
    onScreen: !!r && r.top >= 0 && r.bottom <= window.innerHeight && r.width > 0,
    hasUndo: [...document.querySelectorAll('button')].some(b => (b.textContent || '').trim() === 'Undo'),
    putBack: /Put back/.test(text),
    text: text.slice(-700),
  }
})()`
const lift = async () => ev('window.__firstLoadedLift')

// 1. A record to beat: one set of today's first loaded lift, a week ago, at 20 kg.
await go('&earlier=20')
await wait(3500)
const name = await lift()
check('1a. the page has a loaded lift today, and names it', typeof name === 'string' && name.length > 2, name)
console.log('    (lift: ' + name + ')')
const before = await ev(`JSON.stringify((window.__fakeDb?.exercise_set_logs ?? []).map(r => [r.exercise_name, r.weight_kg]))`)
check('1a2. the record to beat is really there: one earlier set of that lift at 20 kg', before === JSON.stringify([[name, 20]]), before)
check('1b. the chat sent', await say(`did ${name} 3x8 at 60 kg`))
await until(() => ev(READ), v => v.titles >= 1)
await wait(600)
const one = await ev(READ)
await shoot('chat-log-words-1-best')
check('1c. the line above the card names the lift and the new best, with its unit', one.line === `That's a new best on ${name}: 60kg. Nice work.`, one.line)
check("1d. 'Logged · <day>' is said ONCE (the card's own title), not twice", one.titles === 1, one.titles)
check('1e. the line is on screen where he is looking', one.onScreen === true, one)
check('1f. the card still offers Undo', one.hasUndo === true)

// 2. Undo takes the line back with the card.
await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(b => (b.textContent || '').trim() === 'Undo').pop(); if (b) b.click() })()`)
await until(() => ev(READ), v => v.putBack)
await wait(500)
const undone = await ev(READ)
await shoot('chat-log-words-2-undone')
check('2a. the card says it was put back', undone.putBack === true, undone.text.slice(-200))
check('2b. the line above it no longer says a best was logged', undone.line === "That's taken back." && !/new best/.test(undone.text), undone.line)
check('2c. ...and nothing on the page still says "Logged · <day>"', undone.titles === 0, undone.titles)
check('2d. the card says what was undone in plain words, not a sentence about its own title', /Those sets are off your log\./.test(undone.text) && !/Logged · \w+ was taken back/.test(undone.text), undone.text.slice(-220))

// 3. No record to beat: a first log is a baseline, and the line is the plain one.
await go('&earlier=0')
await wait(3500)
const name2 = await lift()
check('3a. the chat sent', await say(`did ${name2} 3x8 at 60 kg`))
await until(() => ev(READ), v => v.titles >= 1)
await wait(600)
const plain = await ev(READ)
await shoot('chat-log-words-3-plain')
check('3b. a first log of a lift is not called a best', plain.line === "Got it, that's logged." && !/new best/.test(plain.text), plain.line)
check('3c. ...and the title is still said once', plain.titles === 1, plain.titles)

// 4. The same weight as the record is not a best either.
await go('&earlier=60')
await wait(3500)
check('4a. the chat sent', await say(`did ${await lift()} 3x8 at 60 kg`))
await until(() => ev(READ), v => v.titles >= 1)
await wait(600)
const same = await ev(READ)
check('4b. matching the record is logged, not celebrated', same.line === "Got it, that's logged.", same.line)

// 5. A SESSION FROM YESTERDAY GOES ON YESTERDAY (19 Nov 2026): the date used to be dropped and the sets written to today.
const shift = (iso, days) => { const [y, m, dd] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + days)).toISOString().slice(0, 10) }
const DB = `(() => { const d = window.__fakeDb; return {
  sets: (d.exercise_set_logs || []).map(r => [r.exercise_name, r.set_number, r.weight_kg, String(r.completed_at).slice(0, 10)]),
  sessions: (d.workout_sessions || []).map(r => [r.date, !!r.is_completed]),
} })()`
// A plan begun 40 days ago, so a day twenty days back is inside it and one sixty back is before it (fix 20).
await go('&earlier=0&started=40')
await wait(3500)
const today = await ev('window.__todayStr')
const yesterday = shift(today, -1)
const lift5 = await lift()
const label = await ev(`(() => { const [y, m, d] = ${JSON.stringify(yesterday)}.split('-').map(Number); const w = new Date(Date.UTC(y, m - 1, d)); return ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][w.getUTCDay()] + ' ' + w.getUTCDate() + ' ' + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][w.getUTCMonth()] })()`)
check('5a. the chat sent', await say(`did ${lift5} 3x8 at 50 kg on ${yesterday}`))
await until(() => ev(`document.body.innerText`), t => /logged on |didn't save/.test(t))
await wait(800)
const pastText = await ev('document.body.innerText')
const pastDb = await ev(DB)
await shoot('chat-log-words-5-yesterday')
check('5b. the line names the day it went on', pastText.includes(`Got it, that's logged on ${label}.`), pastText.slice(-300))
check('5c. the card is titled with that day, not today', new RegExp(`Logged · ${label}`).test(pastText), pastText.slice(-300))
check('5c2. nothing on the card talks about TODAY\u2019s plan', !/today's plan|Additional Work|than the estimate/i.test(pastText.slice(pastText.lastIndexOf('logged on'))), pastText.slice(-260))
check('5d. three sets are in the database, every one dated YESTERDAY', pastDb.sets.length === 3 && pastDb.sets.every(r => r[0] === lift5 && r[2] === 50 && r[3] === yesterday), pastDb.sets)
check('5e. NOT ONE set was written to today', pastDb.sets.every(r => r[3] !== today), pastDb.sets)
check('5f. yesterday is a finished session', pastDb.sessions.some(r => r[0] === yesterday && r[1] === true), pastDb.sessions)
// Read off the record: the chat header's "0 of N sets" pill this read was removed on his word, 20 Nov 2026.
check('5g. today\u2019s own session has not moved: not finished, nothing logged on it', !pastDb.sessions.some(r => r[0] === today && r[1] === true) && pastDb.sets.every(r => r[3] !== today), { sessions: pastDb.sessions, today })

// 6. More sets told about the same day are added AFTER the ones there, never over them.
check('6a. the chat sent', await say(`did ${lift5} 2x8 at 55 kg on ${yesterday}`))
await until(() => ev(DB), v => v.sets.length >= 5)
await wait(500)
const more = await ev(DB)
check('6b. five sets now, numbered 1 to 5, the first three untouched', more.sets.length === 5 && JSON.stringify(more.sets.map(r => r[1]).sort()) === '[1,2,3,4,5]' && more.sets.filter(r => r[2] === 50).length === 3 && more.sets.filter(r => r[2] === 55).length === 2, more.sets)

// 7. A day that has not happened is refused and nothing is written; any earlier day, however far back, is that day
// (two weeks until 28 Nov 2026; his "whatever they want" widened it, advise-then-allow fix 20).
const before7 = (await ev(DB)).sets.length
check('7a. the chat sent', await say(`did ${lift5} 3x8 at 50 kg on ${shift(today, 1)}`))
await until(() => ev('document.body.innerText'), t => /hasn't happened yet/.test(t))
const future = await ev('document.body.innerText')
check('7b. tomorrow is refused in a sentence that says nothing was logged', /That day hasn't happened yet, so nothing was logged\./.test(future), future.slice(-200))
check('7b2. ...and wrote no set', (await ev(DB)).sets.length === before7, (await ev(DB)).sets.length)
const twentyBack = shift(today, -20)
check('7c. the chat sent', await say(`did ${lift5} 3x8 at 50 kg on ${twentyBack}`))
await until(() => ev(DB), v => v.sets.some(r => r[3] === twentyBack))
await wait(500)
const old = await ev('document.body.innerText')
const oldDb = await ev(DB)
// Only what came AFTER this message: §5's "logged on <yesterday>" is still on the page above it.
const reply7 = old.slice(old.lastIndexOf(`on ${twentyBack}`) + `on ${twentyBack}`.length)
const [ty, tm, td] = twentyBack.split('-').map(Number)
const twentyDate = new Date(Date.UTC(ty, tm - 1, td))
const twentyLabel = `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][twentyDate.getUTCDay()]} ${td} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][tm - 1]}`
check('7d. twenty days back is logged, and THIS reply names that date', old.lastIndexOf(`on ${twentyBack}`) > 0 && reply7.includes(`logged on ${twentyLabel}.`) && !/more than two weeks/.test(reply7), { want: twentyLabel, got: reply7.slice(0, 200) })
check('7e. ...three sets, every one on THAT day, none on today', oldDb.sets.filter(r => r[3] === twentyBack).length === 3 && oldDb.sets.length === before7 + 3 && oldDb.sets.every(r => r[3] !== today), oldDb.sets)
const sixtyBack = shift(today, -60)
check('7f. the chat sent: sixty days back, before the plan began', await say(`did ${lift5} 3x8 at 50 kg on ${sixtyBack}`))
await until(() => ev('document.body.innerText'), t => t.lastIndexOf(`on ${sixtyBack}`) > 0 && /before your plan began/.test(t.slice(t.lastIndexOf(`on ${sixtyBack}`))))
const pre = await ev('document.body.innerText')
check('7g. a day before the plan is refused, naming the plan\u2019s first day', /That's before your plan began on \w+day \d{1,2} \w{3}, so nothing was logged\./.test(pre.slice(pre.lastIndexOf(`on ${sixtyBack}`))), pre.slice(-200))
check('7h. ...and wrote no set', (await ev(DB)).sets.length === before7 + 3, (await ev(DB)).sets.length)

// 8. A PAST DAY'S LOG HAS AN UNDO (28 Nov 2026, the lead's SHOULD 8): it takes back exactly what it wrote on THAT day,
// opens the day again only because this write closed it, and leaves every other day's sets alone.
const before8 = await ev(DB)
check('8a. the twenty-days-back line offers Undo', await ev(`[...document.querySelectorAll('button')].some(b => (b.textContent || '').trim() === 'Undo')`) === true)
check('8a2. ...and the day was closed by that log', before8.sessions.some(r => r[0] === twentyBack && r[1] === true), before8.sessions)
await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(b => (b.textContent || '').trim() === 'Undo').pop(); if (b) b.click() })()`)
// The sets go first; the empty session row goes after the phone's queue has sent (undoPastDayLog awaits it). Wait for
// both, so the check reads the day once the Undo has finished, never mid-way (a row that never goes still fails 8d).
const after8 = await until(() => ev(DB), v => !v.sets.some(r => r[3] === twentyBack) && !v.sessions.some(r => r[0] === twentyBack), 60)
await wait(800)
await shoot('chat-log-words-8-undo')
const card8 = await ev(`(() => { const c = [...document.querySelectorAll('[data-testid="chat-receipt"]')].find(c => c.innerText.includes('Put back') && c.innerText.includes(${JSON.stringify(twentyLabel)})); return c ? c.innerText : document.body.innerText.slice(-600) })()`)
check('8a3. the card says it was put back, in the same words as today\u2019s', /Put back/.test(card8) && /Those sets are off your log\./.test(card8), card8)
check('8b. Undo took that day\u2019s three sets back', !after8.sets.some(r => r[3] === twentyBack), after8.sets)
check('8c. ...and left yesterday\u2019s five exactly as they were', JSON.stringify(after8.sets.filter(r => r[3] === yesterday)) === JSON.stringify(before8.sets.filter(r => r[3] === yesterday)), after8.sets)
check('8d. ...and the day is as it was: the session row this log made is gone again', !after8.sessions.some(r => r[0] === twentyBack), after8.sessions)
check('8e. ...yesterday is still a finished session', after8.sessions.some(r => r[0] === yesterday && r[1] === true), after8.sessions)
// The §6 line added two sets to a day ALREADY done: its Undo takes the two back and leaves the day done. Its card is
// the LAST one titled with yesterday (the §5 card above it holds the first three).
const undo8f = await ev(`(() => { const cards = [...document.querySelectorAll('[data-testid="chat-receipt"]')].filter(c => c.innerText.includes(${JSON.stringify(`Logged · ${label}`)})); const c = cards.pop(); const b = c && [...c.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'Undo'); if (!b) return { cards: cards.length + (c ? 1 : 0), text: c ? c.innerText : null }; b.click(); return true })()`)
check('8e2. the second yesterday card has its Undo', undo8f === true, undo8f)
const after8f = await until(() => ev(DB), v => v.sets.filter(r => r[3] === yesterday).length === 3, 60)
check('8f. the second yesterday line\u2019s Undo took back its two sets, and only those', JSON.stringify(after8f.sets.filter(r => r[3] === yesterday).map(r => [r[1], r[2]]).sort()) === '[[1,50],[2,50],[3,50]]', after8f.sets)
check('8g. ...and yesterday stays done: that line did not close it', after8f.sessions.some(r => r[0] === yesterday && r[1] === true), after8f.sessions)
// TWO GROUPS OF ONE LIFT IN ONE MESSAGE (SHOULD 4): the save renumbers the second group; Undo takes back what landed.
const thirtyBack = shift(today, -30)
check('8h. the chat sent two groups of one lift for a day', await say(`did ${lift5} 2x8 at 50 kg and ${lift5} 2x6 at 55 kg on ${thirtyBack}`))
const both = await until(() => ev(DB), v => v.sets.filter(r => r[3] === thirtyBack).length >= 4, 60)
check('8i. ...all four sets landed on that day', both.sets.filter(r => r[3] === thirtyBack).length === 4, both.sets.filter(r => r[3] === thirtyBack))
await ev(`(() => { const b = [...document.querySelectorAll('button')].filter(b => (b.textContent || '').trim() === 'Undo').pop(); if (b) b.click() })()`)
const gone = await until(() => ev(DB), v => !v.sets.some(r => r[3] === thirtyBack), 60)
check('8j. Undo takes back all four, the renumbered ones too', !gone.sets.some(r => r[3] === thirtyBack), gone.sets.filter(r => r[3] === thirtyBack))

await finish()
