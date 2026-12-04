// ---------------------------------------------------------------------------
// ITEM 1 OF ADVISE-THEN-ALLOW (28 Nov 2026): four settings the screen could change and the coach could not, now on the
// coach through the screen's own planners and saves. PORT 9993, the chat page with ?routes=1 (the real controllers, an
// App-shaped split save, and the profile updated as App updates it). The model is stubbed at the fetch boundary; whether
// it calls these tools is the exam's. Re-written after the lead's review the same night: a maybe makes no card, a number
// or figure is read from HIS words, cardio days rebuild on the coach's seeded rebuild road with an Undo, and an Undo is
// refused once the setting has moved since.
// ---------------------------------------------------------------------------
import { startDriver } from './driver-kit.mjs'

const d = await startDriver({ port: 9993, page: 'chat.html', name: 'chat-routes', openOfferDetails: true })
const { send, ev, check, until, wait, go, shoot, finish } = d
await send('Emulation.setFocusEmulationEnabled', { enabled: true })
await send('Page.addScriptToEvaluateOnNewDocument', { source: `
  const realFetch = window.fetch
  window.fetch = async (url, init) => {
    if (String(url).includes('chat-gemini')) {
      const said = String(JSON.parse((init && init.body) || '{}').message || '')
      const json = b => new Response(JSON.stringify(b), { status: 200, headers: { 'Content-Type': 'application/json' } })
      const p = (kind, a) => json({ reply: '', proposal: { kind, rawArgs: { ...a, origin_verbatim_quote: said } } })
      // The tool's enum allows only the four presets, so "exactly 200 g" arrives as one of them.
      if (/protein/i.test(said)) return p('propose_macro_split', { split: 'higher protein' })
      if (/% fat/i.test(said)) return p('propose_macro_split', { split: 'lower carb' })
      if (/^no, more cardio/i.test(said)) return p('propose_cardio_days', { days: 0 })
      if (/two or three cardio/i.test(said)) return p('propose_cardio_days', { days: 2 })
      if (/cooked for me at work/i.test(said)) return p('propose_meals_elsewhere', { slot: 'lunch', days: ['weekdays'], mode: 'set' })
      if (/cardio days/i.test(said)) return p('propose_cardio_days', { days: 2 })
      if (/freestyle tomorrow/i.test(said)) return p('propose_freestyle_day', { day: 'tomorrow', want: 'freestyle' })
      // Batch 2 item 2: the model's ml is a wrong hint on purpose (9999): the card must read his words.
      if (/water/i.test(said)) return p('propose_water_target', { ml: 9999 })
      return json({ reply: 'Sure.' })
    }
    return realFetch(url, init)
  }
` })
await go('&routes=1&daymove=1')
check('0. the chat is up', (await until(() => ev(`!!document.querySelector('textarea')`), v => v === true, 40)) === true)
const say = async t => {
  await ev(`(() => { const x = document.querySelector('textarea'); const s = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set; s.call(x, ${JSON.stringify(t)}); x.dispatchEvent(new Event('input', { bubbles: true })) })()`)
  await wait(300)
  return ev(`(() => { const b = [...document.querySelectorAll('button')].find(x => /send/i.test(x.getAttribute('aria-label') || '')); if (!b || b.disabled) return false; b.click(); return true })()`)
}
const cards = () => ev(`document.querySelectorAll('[data-testid="proposal-card"]').length`)
const lastCard = () => ev(`(() => { const c = [...document.querySelectorAll('[data-testid="proposal-card"]')].pop(); return c ? c.innerText.replace(/\\s+/g, ' ') : null })()`)
const body = () => ev('document.body.innerText')
const tap = label => ev(`(() => { const b = [...document.querySelectorAll('button')].filter(x => (x.textContent || '').trim() === ${JSON.stringify(label)}).pop(); if (!b || b.disabled) return false; b.click(); return true })()`)
const rec = () => ev('JSON.stringify(window.__routes ?? null)').then(s => JSON.parse(s ?? 'null'))
const after = async marker => { const t = await body(); return t.slice(t.lastIndexOf(marker) + marker.length) }
const cardioSaved = () => ev(`(window.__fakeDb.fitness_profiles || [])[0]?.cardio_days_per_week ?? null`)
/** Says it, waits for the reply, and reports the cards added and the words after it. */
const turn = async (t, settle) => {
  const n = await cards()
  await say(t)
  await until(() => after(t), r => settle(r), 60)
  await wait(600)
  return { added: (await cards()) - n, reply: await after(t) }
}

console.log('\n1. The macro split: the planner\'s card, Apply through the save, Undo back\n')
check('1a. he asks', await say('switch me to higher protein'))
const c1 = await until(lastCard, v => !!v && /Higher protein/i.test(v), 60)
check('1b. the card names the preset and its grams before and after', !!c1 && /Protein: \d+ g → \d+ g/.test(c1), c1)
check('1c. ...and says calories stay', /Calories stay at about/.test(c1 ?? ''), c1)
await shoot('chat-routes-split-card')
check('1d. Apply', await tap('Apply'))
await until(() => after('switch me to higher protein'), t => /Switched/.test(t), 60)
const r1 = await rec()
check('1e. the save got the preset patch', r1?.macroSplit?.[0]?.macro_split_preset === 'higher_protein', r1)
check('1f. Undo', await tap('Undo'))
const r1b = await until(rec, v => (v?.macroSplit?.length ?? 0) >= 2, 40)
check('1g. Undo saved the split as it was (no preset)', r1b?.macroSplit?.[1] && r1b.macroSplit[1].macro_split_preset !== 'higher_protein', r1b)

console.log('\n1h. Changed since: the Undo leaves it alone and says so\n')
check('1h1. he asks again', await say('ok switch me to higher protein again'))
await until(lastCard, v => !!v && /Higher protein/i.test(v), 60)
check('1h2. Apply', await tap('Apply'))
await until(() => after('higher protein again'), t => /Switched/.test(t), 60)
const before1h = (await rec())?.macroSplit?.length ?? 0
await ev(`window.__setRoutePatch(x => ({ ...x, macro_split_preset: 'lower_carb' }))`)
await wait(400)
check('1h3. Undo', await tap('Undo'))
const t1h = await until(() => after('higher protein again'), t => /changed again since/i.test(t), 40)
check('1h4. ...refused in words, and nothing written back', /changed again since/i.test(t1h) && ((await rec())?.macroSplit?.length ?? 0) === before1h, { t: t1h.slice(-200), n: (await rec())?.macroSplit?.length, before1h })

console.log('\n2. An exact gram figure, read from HIS words: refused, no card\n')
const t2 = await turn('give me exactly 200 g protein', r => /custom split/i.test(r))
check('2a. the reply points at the custom split', /custom split/i.test(t2.reply), t2.reply.slice(0, 300))
check('2b. no card, though the tool sent a preset', t2.added === 0, t2.added)
const t2p = await turn('can I have 30% fat', r => /custom split/i.test(r))
check('2c. a percent figure too ("30% fat"): the custom split, no card', t2p.added === 0 && /custom split/i.test(t2p.reply), t2p)

console.log('\n3. Meals cooked for him: through the same controller\n')
const t3h = await turn('maybe lunch is cooked for me at work some days', r => r.trim().length > 10)
check('3h. a maybe makes no card', t3h.added === 0, t3h)
check('3a. he says it', await say('lunch is cooked for me at work on weekdays'))
const c3 = await until(lastCard, v => !!v && /cooked for you/i.test(v), 60)
check('3b. the card says lunch, Monday to Friday', !!c3 && /lunch/i.test(c3) && /Mon/i.test(c3), c3)
check('3c. Apply', await tap('Apply'))
const r3 = await until(rec, v => !!v?.elsewhere, 40)
check('3d. the controller saved lunch on five weekdays', JSON.stringify(r3?.elsewhere?.lunch) === '[1,2,3,4,5]', r3)
check('3e. Undo', await tap('Undo'))
const r3b = await until(rec, v => !(v?.elsewhere?.lunch?.length), 40)
check('3f. Undo put lunch back to none', !(r3b?.elsewhere?.lunch?.length), r3b)

console.log('\n4. Cardio days: a maybe, a number he never said, then the rebuild road\n')
const t4h = await turn('I might want two cardio days a week', r => r.trim().length > 10)
check('4h. "I might want two" makes no card', t4h.added === 0, t4h)
const t4n = await turn('give me more cardio days a week', r => /how many cardio days/i.test(r))
check('4n. a number he never said is asked about, no card', t4n.added === 0 && /how many cardio days/i.test(t4n.reply), t4n)
const t4o = await turn('two or three cardio days a week', r => /how many cardio days/i.test(r))
check('4o. "two or three" is asked about, never read as two', t4o.added === 0 && /how many cardio days/i.test(t4o.reply), t4o)
const t4z = await turn('No, more cardio days please', r => /how many cardio days/i.test(r))
check('4z. "No, more cardio days" is never read as none', t4z.added === 0 && /how many cardio days/i.test(t4z.reply), t4z)
check('4a. he asks for two', await say('give me two cardio days a week'))
const c4 = await until(lastCard, v => !!v && /cardio days to 2/i.test(v), 90)
check('4b. the card changes cardio days to 2, a week each side', !!c4 && /0 a week/.test(c4) && /2 a week/.test(c4), c4)
check('4c. ...and lists what the rebuild changes, read off its trial (the screen\'s describeRebuild lines)', !!c4 && /changes weeks \d+ to \d+/.test(c4) && /Week \d+: \w{3} \d+ \w{3}: /.test(c4), c4)
await shoot('chat-routes-cardio-card')
check('4d. Apply', await tap('Apply'))
const saved = await until(cardioSaved, v => v === 2, 90)
check('4e. the count is saved with the rebuilt weeks', saved === 2, saved)
await until(() => after('two cardio days a week'), t => /Rebuilt/.test(t), 40)
// CHANGED SINCE (the re-review, MUST): 3 set on Profile, then a week changed on Exercise: the Undo leaves both alone.
await ev(`window.__setRoutePatch(x => ({ ...x, cardio_days_per_week: 3 }))`)
await wait(400)
check('4f. Undo after the count moved to 3 on Profile', await tap('Undo'))
const t4f = await until(() => after('two cardio days a week'), t => /changed since|changed again since/i.test(t), 40)
check('4f2. ...refused in words, and nothing written back', /changed since|changed again since/i.test(t4f) && (await cardioSaved()) === 2, { t: t4f.slice(-200), saved: await cardioSaved() })
await ev(`window.__setRoutePatch(x => ({ ...x, cardio_days_per_week: 2 }))`)
const weekRow = await ev(`(() => { const r = (window.__fakeDb.mesocycle_weeks || []).find(w => (w.days || []).some(d => (d.exercises || []).length > 0)); if (!r) return null; const d = r.days.find(d => (d.exercises || []).length > 0); d.exercises[0] = { ...d.exercises[0], name: 'Some Other Lift' }; return r.week_number })()`)
check('4g. a week is changed on Exercise meanwhile', weekRow != null, weekRow)
await wait(400)
check('4g2. Undo again', await tap('Undo'))
await wait(1500)
check('4g3. ...refused, and the count stays 2 (the changed week is not wiped)', (await cardioSaved()) === 2 && (await ev(`(window.__fakeDb.mesocycle_weeks || []).some(w => (w.days || []).some(d => (d.exercises || []).some(e => e.name === 'Some Other Lift')))`)) === true, await cardioSaved())

console.log('\n5. Freestyle tomorrow: the screen\'s own controller, and a stale Undo\n')
check('5a. he asks', await say('let me go freestyle tomorrow'))
const c5 = await until(lastCard, v => !!v && /freestyle/i.test(v), 60)
check('5b. the card says tomorrow and protein and calories', !!c5 && /tomorrow/i.test(c5) && /protein and calories/.test(c5), c5)
check('5c. Apply', await tap('Apply'))
const t5 = await until(() => after('freestyle tomorrow'), t => /Tomorrow is freestyle|didn't save|Nothing was applied/.test(t), 60)
check('5d. the receipt is the screen\'s own words', /Tomorrow is freestyle/.test(t5), t5.slice(-300))
await shoot('chat-routes-freestyle')
const tomorrow = await ev('window.__freestyle?.dates?.[1] ?? null')
check('5e. tomorrow is put back on the plan on Nutrition meanwhile', !!tomorrow && (await ev(`window.__freestyle.clear(${JSON.stringify(tomorrow)})`)) === true)
await wait(800)
check('5f. Undo', await tap('Undo'))
const t5u = await until(() => after('freestyle tomorrow'), t => /changed again since/i.test(t), 40)
check('5g. ...refused in words: the day is left as Nutrition left it', /changed again since/i.test(t5u), t5u.slice(-200))
console.log('\n6. The water target (Batch 2 item 2): his amount, Nutrition\'s save, Undo back\n')
const water = () => ev(`(window.__fakeDb.fitness_profiles || [])[0]?.water_target_ml ?? null`)
const w0 = await water()
const t6a = await turn('set my water target to more', r => /How much water a day/.test(r))
check('6a. no amount in his words: he is asked, no card', t6a.added === 0 && /How much water a day\? Say it in litres or ml/.test(t6a.reply), t6a)
check('6b. he gives one', await say('set my water target to 3 litres'))
const c6 = await until(lastCard, v => !!v && /water target/i.test(v), 60)
check('6c. the card is HIS 3 litres (never the model\'s 9999 ml) against the target now', !!c6 && /Set your water target to 3 litres a day\?/.test(c6) && !/9999|9\.99/.test(c6), c6)
const w1 = await water()
check('6d. nothing saved before the tap', w1 === w0, { w0, w1 })
check('6e. Apply', await tap('Apply'))
await until(() => after('set my water target to 3 litres'), t => /Your water target is 3 litres a day/.test(t), 60)
check('6f. saved through the screen\'s save: 3000 ml', (await water()) === 3000, await water())
await shoot('chat-routes-water')
check('6g. Undo', await tap('Undo'))
const w2 = await until(water, v => v !== 3000, 40)
check('6h. Undo puts the target back', w2 === (w0 ?? 2000) || (w0 == null && w2 === 2000), { w0, w2 })
check('6j. again, and Apply', (await say('ok set my water target to 3 litres again')) && (await until(lastCard, v => !!v && /water target to 3 litres/i.test(v), 60)) !== null && await tap('Apply'))
await until(() => after('3 litres again'), t => /Your water target is 3 litres a day/.test(t), 60)
await ev(`window.__setRoutePatch(x => ({ ...x, water_target_ml: 2500 }))`)
await wait(400)
check('6k. changed on Nutrition since, then Undo', await tap('Undo'))
const t6k = await until(() => after('3 litres again'), t => /has changed since/.test(t), 40)
check('6l. ...refused in words, and the target left as Nutrition set it', /Your water target has changed since, so I left it as it is\./.test(t6k), t6k.slice(-200))
const t6i = await turn('make my water 30 litres a day', r => /between 0\.5 and 8 litres/.test(r))
check('6i. a slip ("30 litres") is asked again, no card', t6i.added === 0, t6i)

await finish()
