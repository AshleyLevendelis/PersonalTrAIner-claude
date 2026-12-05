// verify:memory-add — A MEMORY ADDED BY HAND (tidy-up item 10, his ruling 4 Dec 2026, "Build as recommended"). Only
// the coach could add one. On the real ProfileScreen (profile.html): What it remembers has a box; a line typed there is
// saved in his words as a note (the kind that shapes how the coach talks, never the plan), listed with Edit and Delete,
// and something that belongs in a row the plan or meals follow is pointed to that row, never refused.
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9423, page: 'profile.html', name: 'memory-add', timeoutMs: 150_000 })
const { ev, check, wait, go, until, shoot, finish } = d

const notes = () => ev(`(window.__fakeDb?.user_context_facts ?? []).filter(r => r.status === 'active').map(r => r.display_text + '|' + r.source)`)
const type = v => ev(`(() => { const n = document.querySelector('[data-testid="memory-add-input"]'); if (!n) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(n, ${JSON.stringify(v)}); n.dispatchEvent(new Event('input', { bubbles: true })); return true })()`)
const save = () => ev(`(() => { const b = document.querySelector('[data-testid="memory-add-save"]'); if (!b || b.disabled) return false; b.click(); return true })()`)
const note = () => ev(`document.querySelector('[data-testid="memory-add-note"]')?.textContent ?? null`)

await go('')
await until(() => ev(`!!document.querySelector('[data-testid="open-profile"]')`), v => v === true, 120)
await ev(`document.querySelector('[data-testid="open-profile"]')?.click()`)
await until(() => ev(`!!document.querySelector('[data-profile-row="What it remembers"]')`), v => v === true, 60)
await ev(`document.querySelector('[data-profile-row="What it remembers"]')?.click()`)
await until(() => ev(`!!document.querySelector('[data-testid="memory-add-input"]')`), v => v === true, 30)

console.log('\n  1. A NOTE IN HIS OWN WORDS')
const before = (await notes()) ?? []
check('1a. the box says what goes in it', (await ev(`document.querySelector('[data-testid="memory-add-input"]')?.placeholder`)) === 'Something your trainer should know')
check('1b. an empty box saves nothing', (await save()) === false)
await type('I train fasted in the mornings')
await wait(150)
await save()
await until(note, v => !!v, 20)
const after = (await notes()) ?? []
check('1c. saved as one note, in his words, marked as typed by hand', after.length === before.length + 1 && after.includes('I train fasted in the mornings|manual'), { before, after })
check('1d. it says it is saved and what it does', /^Saved\. Your Personal TrAIner reads it before every reply\.$/.test((await note()) ?? ''), await note())
const listed = await until(() => ev(`!!document.querySelector('[aria-label="Edit note: I train fasted in the mornings"]')`), v => v === true, 20)
check('1e. ...and it is listed below, with Edit and Delete', listed === true && (await ev(`document.querySelector('[aria-label="Edit note: I train fasted in the mornings"]')?.parentElement?.querySelectorAll('button').length`)) === 2)
check('1f. the box is empty again', (await ev(`document.querySelector('[data-testid="memory-add-input"]')?.value`)) === '')
await shoot('memory-add-1-saved')

console.log('\n  2. AN ALLERGY IS KEPT, AND POINTED TO ITS ROW')
await type("I'm allergic to peanuts")
await wait(150)
await save()
await until(note, v => /Allergies/.test(v ?? ''), 20)
check('2a. still saved as his note (never refused)', ((await notes()) ?? []).includes("I'm allergic to peanuts|manual"))
check('2b. ...and told it also goes on Allergies, so meals follow it', /An allergy also goes on Profile, Food, Allergies, so your meals follow it\./.test((await note()) ?? ''), await note())
await shoot('memory-add-2-allergy')

console.log('\n  3. A NOTE ABOUT PAIN IS TRIAGED FIRST (the lead\'s review, 5 Dec 2026; his 15 Sep ruling)')
const n3 = ((await notes()) ?? []).length
await type('my knee hurts when I squat')
await wait(150)
await save()
const asked = await until(() => ev(`[...document.querySelectorAll('[data-testid="memory-hurt"] [data-hurt-kind]')].map(b => b.getAttribute('data-hurt-kind')).join()`), v => v === 'niggle,lasting,red_flag', 20)
check('3a. the app\'s three answers are asked, and nothing is saved yet', asked === 'niggle,lasting,red_flag' && ((await notes()) ?? []).length === n3, { asked })
await ev(`document.querySelector('[data-testid="memory-hurt"] [data-hurt-kind="red_flag"]')?.click()`)
await until(note, v => /physio/.test(v ?? ''), 20)
await wait(300)
check('3b. sharp, one-sided or worse: the red-flag advice, and NOTHING saved', /worth getting looked at/.test((await note()) ?? '') && ((await notes()) ?? []).length === n3, { note: await note(), n: ((await notes()) ?? []).length })
const n3b = ((await notes()) ?? []).length
await type('I get chest tightness when I run')
await wait(150)
await save()
await until(note, v => /physio|looked at/.test(v ?? ''), 20)
check('3b2. a symptom the chat knows (red-flag.ts) gets the advice at once, no question, nothing saved', /worth getting looked at/.test((await note()) ?? '') && !(await ev(`!!document.querySelector('[data-testid="memory-hurt"]')`)) && ((await notes()) ?? []).length === n3b, await note())
await shoot('memory-add-3-red-flag')
await type('my lower back has been sore for months')
await wait(150)
await save()
await until(() => ev(`!!document.querySelector('[data-testid="memory-hurt"]')`), v => v === true, 20)
await ev(`document.querySelector('[data-testid="memory-hurt"] [data-hurt-kind="lasting"]')?.click()`)
await until(note, v => /^Saved\./.test(v ?? ''), 20)
check('3c. been there a while: saved, and pointed to Injuries & health', ((await notes()) ?? []).includes('my lower back has been sore for months|manual') && /Injuries & health/.test((await note()) ?? ''), await note())

console.log('\n  4. A SAVE THAT WORKED IS NEVER CALLED A FAILURE WHEN ONLY THE LIST FAILS TO REFRESH')
const n4 = ((await notes()) ?? []).length
await ev(`window.__memoryReloadFailed = false; window.__failRead = t => { if (t === 'user_context_facts') { window.__memoryReloadFailed = true; return true } return false }`)
await type('I prefer training before work')
await wait(150)
await save()
await until(note, v => !!v, 20)
// The list's re-read runs after the save; give it time to fail before the failure is lifted (verify the fixture
// binds: the old code then said "That didn't save").
await until(() => ev(`!!window.__memoryReloadFailed`), v => v === true, 20)
await wait(300)
await ev(`window.__failRead = undefined`)
check('4-. the fixture binds: the list\'s re-read did fail', !!(await ev(`window.__memoryReloadFailed`)))
check('4a. it is saved once, and the line says Saved (the list will show it later)', ((await notes()) ?? []).filter(x => x === 'I prefer training before work|manual').length === 1 && /^Saved\./.test((await note()) ?? '') && !/didn't save/.test((await note()) ?? ''), { note: await note(), n4, now: ((await notes()) ?? []).length })
check('4b. the box is empty, so a second tap cannot save it twice', (await ev(`document.querySelector('[data-testid="memory-add-input"]')?.value`)) === '' && (await save()) === false)

await finish('verify:memory-add passed: a memory added by hand, kept in his words, and an allergy pointed to its row.')
