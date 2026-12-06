// TAKE A LOGGED MEAL, FOOD OR WATER BACK OFF, FROM THE CHAT: which one his words mean, or what to ask (Batch 2 item 1,
// 4 Dec 2026). The browser half is verify:meal-log-card §5-7. Run with: npm run test:log-remove-chat
import { decideLogRemove } from '../src/lib/log-remove-chat'
import type { MealEventRecord } from '../src/lib/meal-store'
import type { WaterLogRow } from '../src/lib/water-store'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) } }
const ev = (slot: MealEventRecord['slot'], name: string, kcal: number, id: string, eventType: MealEventRecord['eventType'] = 'confirmed'): MealEventRecord => ({ profileId: 'p', date: '2026-12-04', slot, eventType, mealName: name, macros: { kcal, protein: 0, carbs: 0, fat: 0 }, source: 'chat', clientId: id, createdAt: id })
const EVENTS = [ev('breakfast', 'Overnight oats', 420, 'a'), ev('lunch', 'Chicken wrap', 520, 'b'), ev('snack', 'Protein shake', 180, 'c'), ev('snack', 'Banana', 100, 'd'), ev('dinner', 'Salmon and rice', 600, 'e', 'skipped')]
const W = (id: string, ml: number, at: string): WaterLogRow => ({ id, profile_id: 'p', date: '2026-12-04', amount_ml: ml, source: 'manual', client_id: null, created_at: `2026-12-04T${at}:00` })
const WATER = [W('w1', 250, '09:00'), W('w2', 500, '12:00'), W('w3', 250, '15:00')]
const meal = (item: string, said: string, events = EVENTS) => decideLogRemove({ what: 'meal', item, userSaid: said, events, water: [] })
const water = (item: string, said: string) => decideLogRemove({ what: 'water', item, userSaid: said, events: [], water: WATER })
const ids = (d: ReturnType<typeof meal>) => d.kind === 'meal' ? d.events.map(e => e.clientId) : d.kind === 'water' ? d.rows.map(r => r.id) : d.say

check('"take my lunch off": the lunch', JSON.stringify(ids(meal('lunch', "take my lunch off, I didn't eat it"))) === '["b"]')
check('"the protein shake": by its name', JSON.stringify(ids(meal('protein shake', 'remove the protein shake I logged'))) === '["c"]')
check('"my snack" with two snacks logged: asked which, both named', /^Which one: Snack: Protein shake · 180 kcal or Snack: Banana · 100 kcal\?$/.test(String(ids(meal('snack', 'delete my snack')))))
check('a food not on today\'s log: asked, never a card', /^I can't see that on today's log\./.test(String(ids(meal('pizza', 'remove the pizza')))))
check('a skipped meal is not a log to take off', /^I can't see dinner logged today\./.test(String(ids(meal('dinner', 'take my dinner off')))))
check('the same meal logged twice (a double tap): both copies, as the meal row takes off every copy', JSON.stringify(ids(meal('lunch', 'take my lunch off', [...EVENTS, ev('lunch', 'Chicken wrap', 520, 'b2')]))) === '["b","b2"]')
check('water by amount: "the 500 ml"', JSON.stringify(ids(water('500ml', 'take the 500ml water off'))) === '["w2"]')
check('water: "the last one"', JSON.stringify(ids(water('last', 'undo my last water'))) === '["w3"]')
check('water with no amount and several logged: asked which, each with its time', /^Which water entry: 250 ml of water at 09:00, 500 ml of water at 12:00 or 250 ml of water at 15:00\?$/.test(String(ids(water('', 'remove the water I logged')))))
check('water by an amount not logged: asked, naming what is', /^I can't see 750 ml logged today\./.test(String(ids(water('750 ml', 'take the 750 ml off')))))
check('nothing logged: said plainly', /^I can't see any meals logged today\.$/.test(String(ids(meal('lunch', 'take my lunch off', [])))))

// HIS WORDS DECIDE, the model's item only breaks a tie (the lead's review, 5 Dec 2026).
check('"take my dinner off" with the model\'s item "lunch": dinner, never lunch', JSON.stringify(ids(meal('lunch', 'take my dinner off', [...EVENTS, ev('dinner', 'Steak and chips', 700, 'f')]))) === '["f"]')
check('"lunch leftovers for dinner, take dinner off": the slot he named to take off', JSON.stringify(ids(meal('lunch', 'I had lunch leftovers for dinner, take dinner off', [...EVENTS, ev('dinner', 'Steak and chips', 700, 'f')]))) === '["f"]')
check('water: his 500 over the model\'s 250', JSON.stringify(ids(water('250 ml', 'take the 500 ml water off'))) === '["w2"]')
check('a food he named that is not logged, with one meal logged: asked, never that meal', /^I can't see that on today's log\./.test(String(ids(meal('pizza', 'remove the pizza', [ev('lunch', 'Chicken wrap', 520, 'b')])))))
check('the model\'s item breaks a tie his words leave ("my snack", the model says "banana")', JSON.stringify(ids(meal('banana', 'delete my snack'))) === '["d"]')
check('...but never names a dish he did not ("remove the pizza", the model says "banana"): asked', /^I can't see that on today's log\./.test(String(ids(meal('banana', 'remove the pizza')))))

check('"remove my dinner, it was lunch leftovers": the slot after the removal word, never the first slot named', JSON.stringify(ids(meal('', 'remove my dinner, it was lunch leftovers', [...EVENTS, ev('dinner', 'Steak and chips', 700, 'f')]))) === '["f"]')

// THE AI TESTERS' TAKE-BACKS (5 Dec 2026, Builder E13).
const TWICE = [...EVENTS, ev('lunch', 'Chicken wrap', 520, 'b2')]
check('"logged my lunch twice by accident, take one off": ONE copy (the latest) comes off, the other stays', JSON.stringify(ids(meal('lunch', 'I logged my lunch twice by accident, take one off', TWICE))) === '["b2"]')
const twiceLine = meal('lunch', 'I logged my lunch twice by accident, take one off', TWICE)
check('...and the card says the other stays', twiceLine.kind === 'meal' && /one of the 2 logged; the other stays/.test(twiceLine.line), twiceLine)
check('"remove the duplicate lunch": one copy', JSON.stringify(ids(meal('lunch', 'remove the duplicate lunch', TWICE))) === '["b2"]')
check('"undo the last 3 waters": the last three entries as logged, never an assumed amount', JSON.stringify(ids(water('', 'undo the last 3 waters'))) === '["w1","w2","w3"]')
const three = water('', 'undo the last 3 waters')
check('...the card names each amount and the real total (1000 ml, not 750)', three.kind === 'water' && /250 ml \+ 500 ml \+ 250 ml = 1000 ml/.test(three.line), three)
check('"take my last two waters off": the last two', JSON.stringify(ids(water('', 'take my last two waters off'))) === '["w2","w3"]')
check('"undo the last 5 waters" with three logged: asked, naming what is there', /^I can only see 3 water entries today: /.test(String(ids(water('', 'undo the last 5 waters')))))
check('"the 500 ml" is an amount, never a count', JSON.stringify(ids(water('', 'take the 500 ml off'))) === '["w2"]')

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
