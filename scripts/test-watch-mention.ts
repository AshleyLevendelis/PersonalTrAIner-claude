// ---------------------------------------------------------------------------
// THE WATCH'S ONCE-A-DAY MENTION (his ruling 28 Nov 2026, "Mention it once, in its daily message"). The pure half
// (watch-mention.ts) and its wiring into the day's first unprompted message (ChatAssistant). Every check runs every
// time. What this cannot see: a real watch (the offers are Home's own, read from the phone's health store).
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { withWatchMention, watchMentionLine, carriesWatchMention, readWatchMentioned, rememberWatchMention, mayMentionToday } from '../src/lib/watch-mention'

let failures = 0, ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}
const mem: Record<string, string> = {}
;(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => (k in mem ? mem[k] : null), setItem: (k: string, v: string) => { mem[k] = v }, removeItem: (k: string) => { delete mem[k] },
}
const today = '2026-11-28'
const run = { id: 'w1', type: 'running', start: '2026-11-28T07:10:00', end: '2026-11-28T07:42:00' } as never
const walk = { id: 'w2', type: 'walking', start: '2026-11-27T18:00:00', end: '2026-11-27T18:25:00' } as never
const hello = "Hey Ash — legs today. Ready for it?"

console.log('\n1. Said once, in the day\'s first message, as a statement')
const one = withWatchMention(hello, [run], [], today)
check('the hello keeps its own words first', one.text.startsWith(hello), one.text)
check('...then names the workout the watch recorded', /\n\nYour watch recorded a 32 min run \(Today, 07:10\)\.$/.test(one.text), one.text)
check('...with no second question: the button asks', (one.text.match(/\?/g) ?? []).length === 1, one.text)
check('it hands back the ids it named', JSON.stringify(one.mention?.ids) === '["w1"]', one.mention)
const two = withWatchMention(hello, [run, walk], [], today)
check('two workouts: the first named and the rest counted', /Your watch recorded a 32 min run \(Today, 07:10\) and 1 more\.$/.test(two.text), two.text)
check('...and both ids handed back', JSON.stringify(two.mention?.ids) === '["w1","w2"]', two.mention)
check('a workout already mentioned is never said again', withWatchMention(hello, [run], ['w1'], today).mention === null && withWatchMention(hello, [run], ['w1'], today).text === hello)
check('...a new one beside it is', JSON.stringify(withWatchMention(hello, [run, walk], ['w1'], today).mention?.ids) === '["w2"]')
check('no offers: the message is untouched', withWatchMention(hello, [], [], today).text === hello)
check('the statement form drops only the trailing question', watchMentionLine('Your watch recorded a 5 min walk (Today, 09:00). Want to log them?') === 'Your watch recorded a 5 min walk (Today, 09:00).')

console.log('\n2. The phone remembers, and finds the message for its button')
rememberWatchMention('p1', ['w1'], 'Your watch recorded a 32 min run (Today, 07:10).', '2026-11-27')
rememberWatchMention('p1', ['w1', 'w2'], 'L2', today)
const st = readWatchMentioned('p1')
check('ids kept once each, across days', JSON.stringify(st.ids) === '["w1","w2"]', st)
check('another person\'s phone store is separate', readWatchMentioned('p2').ids.length === 0)
check('the button is drawn on the message carrying the line', carriesWatchMention('Hey — hi\n\nL2', st) && !carriesWatchMention('Hey — hi', st))
check('...and never with no line remembered', !carriesWatchMention('anything', { ids: [], line: null, day: null }))
check('ONCE A DAY: said today, no more today; tomorrow it may be said again', !mayMentionToday(st, today) && mayMentionToday(st, '2026-11-29') && mayMentionToday({ ids: [], line: null, day: null }, today))

console.log('\n3. Wired into the day\'s first unprompted message, both ways it can be the first')
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
const chat = strip(readFileSync('src/components/ChatAssistant.tsx', 'utf8'))
const app = strip(readFileSync('src/lib/coach-app.ts', 'utf8'))
check('the app\'s saved unprompted message (any kind) adds it after its words', /decorate: text => \{\s*if \(!mayMentionToday\(readWatchMentioned\(profileId\), activeSession\.date\)\) return \{ text, commit: \(\) => \{\} \}\s*const w = withWatchMention\(text, watchOffersRef\.current/.test(chat)
  && /const extra = speak\.decorate\?\.\(text\)\s*if \(extra\) text = extra\.text/.test(app))
check('...a row the reminders\' server wrote does not use it up (no "first unprompted" count)', !/firstToday/.test(chat + app))
check('...and remembers the ids and the day only once the row is saved', /commit: \(\) => \{ if \(w\.mention\) \{ rememberWatchMention\(profileId, w\.mention\.ids, w\.mention\.line, activeSession\.date\)/.test(chat)
  && app.indexOf('extra?.commit()') > app.indexOf("return quietResult('not_saved'") && app.indexOf("return quietResult('not_saved'") > 0)
check('...and the decision waits for the watch read', /const coachReady =[\s\S]{0,300}&& watchRead\b/.test(chat))
check('...which is read again on a new day (never yesterday\'s standing in)', /setWatchRead\(false\)\s*\n\s*readWatchOffers\(profile\.id, activeSession\.date\)/.test(chat))
check('the unsaved opener bubble never carries it', !/withWatchMention\(coach \?\? content/.test(chat))
check('the "Log it" button opens Home', /data-testid="chat-watch-log"[\s\S]{0,400}tabHash\('dashboard'\)/.test(chat))
check('...drawn only on the message carrying the line', /carriesWatchMention\(msg\.content, watchMentionStore\)/.test(chat))
check('no notification is sent for it (nothing outside the chat reads the module)', !/watch-mention/.test(readFileSync('supabase/functions/coach-reach-out/index.ts', 'utf8')))

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`${failures} check(s) failed`); process.exit(1) }
console.log('The watch is mentioned once, in the day\'s first message, with one tap to log it.')
