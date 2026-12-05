// TEN PROFILE ANSWERS FROM THE CHAT (Batch 2 item 3, 4 Dec 2026): the value is read from HIS words against Profile's own
// options, never from the model's choice alone; Apply is Profile's own save with Profile's own rebuild offer.
// The browser half is verify:chat-routes §7. Run with: npm run test:profile-answer
import { readFileSync } from 'node:fs'
import { planProfileAnswer, PROFILE_ANSWER_WORDS } from '../src/lib/coach-routes/profile-answer'
import { detectPlanInvalidation } from '../src/lib/plan-invalidation'
import type { UserProfile } from '../src/lib/types'

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) } }
const P = { id: 'u', training_experience: 'novice', recovery_capacity: 'moderate', conditioning_preference: 'tolerate', activity_level: 'light', daily_step_target: 8000, meals_per_day: 3, include_snacks: false, cooking_time_preference: 'moderate', favorite_cuisines: ['italian'], breakfast_style: 'cooked' } as unknown as UserProfile
const plan = (field: string, said: string, hint = '') => planProfileAnswer(P, field, hint, said)
const patchOf = (r: ReturnType<typeof plan>) => (r.ok ? r.patch : r.reason)

check('experience from his words: "put me as advanced"', JSON.stringify(patchOf(plan('experience', 'put me as advanced'))) === '{"training_experience":"advanced"}', patchOf(plan('experience', 'put me as advanced')))
check('the model\'s value is never taken over his words: hint "beginner", words "advanced"', JSON.stringify(patchOf(plan('experience', 'put me as advanced', 'beginner'))) === '{"training_experience":"advanced"}')
check('no value in his words: asked, every option named, never a card', !plan('experience', 'change my experience', 'advanced').ok && /^Which experience: /.test((plan('experience', 'change my experience', 'advanced') as { reason: string }).reason))
check('recovery: "I\'m not sleeping well, put my recovery down" reads low', JSON.stringify(patchOf(plan('recovery', "I'm not sleeping well, put my recovery down"))) === '{"recovery_capacity":"low"}')
check('conditioning: "I hate cardio"', JSON.stringify(patchOf(plan('conditioning', 'I hate cardio, less of it please'))) === '{"conditioning_preference":"avoid"}')
check('activity: "I\'ve got a physical job now"', JSON.stringify(patchOf(plan('activity_level', "I've got a physical job now"))) === '{"activity_level":"active"}')
check('steps: "set my step target to 10,000"', JSON.stringify(patchOf(plan('step_target', 'set my step target to 10,000'))) === '{"daily_step_target":10000}')
check('steps: "12k steps a day"', JSON.stringify(patchOf(plan('step_target', 'make it 12k steps a day'))) === '{"daily_step_target":12000}')
check('steps out of range: asked again, nothing offered', !plan('step_target', 'set my steps to 100000').ok)
check('meals: "2 meals a day"', JSON.stringify(patchOf(plan('meals_per_day', 'I only want 2 meals a day'))) === '{"meals_per_day":2}')
check('snacks on: "add snacks"', JSON.stringify(patchOf(plan('snacks', 'add snacks to my day'))) === '{"include_snacks":true}')
check('snacks off when already off: said, never a card', (plan('snacks', 'no snacks please') as { reason?: string }).reason === 'Snacks are already off.')
check('cooking: "I\'ve no time to cook" reads Quick', JSON.stringify(patchOf(plan('cooking_time', "I've got no time to cook"))) === '{"cooking_time_preference":"quick"}')
check('cuisines are ADDED to what is there', JSON.stringify(patchOf(plan('cuisines', 'add thai to my cuisines'))) === '{"favorite_cuisines":["italian","Thai"]}', patchOf(plan('cuisines', 'add thai to my cuisines')))
check('a cuisine already there in other capitals is not added twice', !plan('cuisines', 'add Italian to my cuisines').ok)
check('cuisines are REMOVED when he says so (Profile\'s list is typed, so any capitals)', JSON.stringify(patchOf(plan('cuisines', 'remove italian from my cuisines'))) === '{"favorite_cuisines":[]}')
check('breakfast: "I skip breakfast now"', JSON.stringify(patchOf(plan('breakfast_style', 'I skip breakfast now'))) === '{"breakfast_style":"skip"}')
check('already that value: said, never a card', /is already/.test((plan('recovery', 'my recovery is moderate') as { reason?: string }).reason ?? ''))
check('an unknown field: asked which', !planProfileAnswer(P, 'calorie_target', '', 'set my calories to 2000').ok)
const e = plan('experience', 'put me as advanced')
check('the card says the new value and the old, in Profile\'s own words', e.ok && e.lead === 'Change your experience to "Advanced"? It\'s "Some experience" now.', e.ok ? e.lead : e)
check('the card keeps the old value for the Undo', e.ok && JSON.stringify(e.before) === '{"training_experience":"novice"}')
check('the receipt after Apply', e.ok && PROFILE_ANSWER_WORDS.done(e.lead) === 'Your experience is "Advanced".')
// PROFILE'S REBUILD OFFER: the same reader Profile's save runs says experience, recovery and conditioning invalidate the
// plan (his 8 Nov ruling), and the step target does not.
const inv = (r: ReturnType<typeof plan>) => (r.ok ? detectPlanInvalidation(P, r.patch) : 'not ok')
check('experience, recovery and conditioning reach Profile\'s rebuild offer', !!inv(e) && !!inv(plan('recovery', 'my recovery is low')) && !!inv(plan('conditioning', 'I love cardio')))
check('a step target change offers no rebuild', inv(plan('step_target', 'set my step target to 10000')) === null)
// THE APPLY IS PROFILE'S SAVE, IN PROFILE'S ORDER: the invalidation read against the profile AS IT WAS, the write, then
// the offer only once the write landed.
const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/\/\/.*$/gm, '')
const ex = chat.slice(chat.indexOf("row.kind === 'propose_profile_answer'"), chat.indexOf("row.kind === 'propose_water_target'", chat.indexOf("row.kind === 'propose_profile_answer'")))
const iInv = ex.indexOf('detectPlanInvalidation(profile, patch)'), iW = ex.indexOf('updateProfileField(profile.id, patch)'), iOff = ex.indexOf('onPlanInvalidated?.({ ...invalidation, fromChatCard: row.id })')
check('Apply: invalidation read before the write, offer after it, and only when it saved', iInv > 0 && iW > iInv && iOff > iW && /if \(ok\) \{[^}]*onPlanInvalidated\?\.\(\{ \.\.\.invalidation, fromChatCard: row\.id \}\)/.test(ex), { iInv, iW, iOff })

// SAID AND MEANT, AND HIS WORDS ALONE (the lead's review, 5 Dec 2026).
check('"I\'m not new to this, put me as intermediate": intermediate, never beginner', JSON.stringify(patchOf(plan('experience', "I'm not new to this, put me as intermediate"))) === '{"training_experience":"intermediate"}')
check('"not a beginner any more": asked, never beginner', !plan('experience', 'I am not a beginner any more').ok)
check('"ok, change my cooking to quick": quick (the "ok" is filler)', JSON.stringify(patchOf(plan('cooking_time', 'ok, change my cooking to quick'))) === '{"cooking_time_preference":"quick"}')
check('"ok, change my recovery to high": high, never also moderate', JSON.stringify(patchOf(plan('recovery', 'ok, change my recovery to high'))) === '{"recovery_capacity":"high"}')
check('"add Thai, I\'m not fussy": Thai ADDED, never taken off', (() => { const r = planProfileAnswer({ ...P, favorite_cuisines: ['Thai'] }, 'cuisines', '', "add Thai, I'm not fussy"); const r2 = plan('cuisines', "add Thai, I'm not fussy"); return !r.ok && /already/.test((r as { reason: string }).reason) && r2.ok && JSON.stringify(r2.patch).includes('Thai') })())
check('two options his words back ("low or moderate"): asked, whatever the model picks', !plan('recovery', 'somewhere between low and moderate', 'low').ok)
check('the model\'s hint never stands in for his words ("change my recovery", hint high): asked', !plan('recovery', 'change my recovery', 'high').ok)
check('an unset breakfast is said as unset, never "It\'s Cooked now"', (() => { const r = planProfileAnswer({ ...P, breakfast_style: undefined }, 'breakfast_style', '', 'I usually skip breakfast'); return r.ok && /It's not set now\.$/.test(r.lead) && !/Cooked/.test(r.lead) })(), planProfileAnswer({ ...P, breakfast_style: undefined }, 'breakfast_style', '', 'I usually skip breakfast'))

// THE CUISINES ARE WORKED OUT AT THE TAP, from the list as it is then (the lead's review, 5 Dec 2026).
{
  const { applyCuisineChange } = await import('../src/lib/coach-routes/profile-answer')
  check('a cuisine added on Profile since the card is kept when the card adds Thai', JSON.stringify(applyCuisineChange(['Italian', 'Indian'], { add: ['Thai'], remove: [] })) === '["Italian","Indian","Thai"]')
  check('...and taking one off leaves the rest of the live list alone', JSON.stringify(applyCuisineChange(['Italian', 'Indian', 'Thai'], { add: [], remove: ['thai'] })) === '["Italian","Indian"]')
  check('Apply patches cuisines from the LIVE list, never the card\'s copy', /if \(p\.cuisines\)[\s\S]{0,200}patch = \{ favorite_cuisines: applyCuisineChange\(profile\.favorite_cuisines, p\.cuisines\) \}/.test(ex))
}

check('"add Thai and drop Italian": Thai added AND Italian taken off, each clause on its own', (() => { const r = planProfileAnswer({ ...P, favorite_cuisines: ['italian', 'Indian'] }, 'cuisines', '', 'add Thai and drop Italian'); return r.ok && JSON.stringify(r.patch.favorite_cuisines) === JSON.stringify(['Indian', 'Thai']) })(), planProfileAnswer({ ...P, favorite_cuisines: ['italian', 'Indian'] }, 'cuisines', '', 'add Thai and drop Italian'))

check('"I walked 12,000 today, set my step target to 9,000": 9,000, never the first number', JSON.stringify(patchOf(plan('step_target', 'I walked 12,000 today, set my step target to 9,000'))) === '{"daily_step_target":9000}', patchOf(plan('step_target', 'I walked 12,000 today, set my step target to 9,000')))
check('"from 3 meals to 4 meals": 4', JSON.stringify(patchOf(plan('meals_per_day', 'change me from 3 meals to 4 meals'))) === '{"meals_per_day":4}', patchOf(plan('meals_per_day', 'change me from 3 meals to 4 meals')))
{
  const { planWaterTarget } = await import('../src/lib/coach-routes/water-target')
  const w = planWaterTarget(2000, 'I drank 500ml so far, set my water target to 3 litres')
  check('"I drank 500ml so far, set my water target to 3 litres": 3 litres, never the 500', w.ok && w.ml === 3000, w)
  const w2 = planWaterTarget(2000, 'make it 2.5 litres, not 4 litres')
  check('...and with no "to", the number after "make it" ("make it 2.5 litres, not 4 litres")', w2.ok && w2.ml === 2500, w2)
}

for (const [said, now, want] of [
  ['drop Italian and Thai', ['italian', 'Thai', 'Indian'], ['Indian']],
  ["I don't like Italian and Thai", ['italian', 'Thai', 'Indian'], ['Indian']],
  ['remove Thai, Indian and Italian', ['italian', 'Thai', 'Indian', 'Mexican'], ['Mexican']],
  ['drop Italian and add Thai', ['italian', 'Indian'], ['Indian', 'Thai']],
  ['drop Italian but keep Thai', ['italian', 'Thai', 'Indian'], ['Thai', 'Indian']],
] as [string, string[], string[]][]) {
  const r = planProfileAnswer({ ...P, favorite_cuisines: now }, 'cuisines', '', said)
  check(`"${said}": a removal carries to the rest of the list -> ${want.join(', ')}`, r.ok && JSON.stringify(r.patch.favorite_cuisines) === JSON.stringify(want), r)
}

{
  const { planWaterTarget } = await import('../src/lib/coach-routes/water-target')
  check('"set my step target to 9500, I\'m at 6000 now": 9500 ("at" is where he is, never a lead)', JSON.stringify(patchOf(plan('step_target', "set my step target to 9500, I'm at 6000 now"))) === '{"daily_step_target":9500}', patchOf(plan('step_target', "set my step target to 9500, I'm at 6000 now")))
  const w = planWaterTarget(2000, "set my water target to 3 litres, I'm at 500 ml so far")
  check('"...3 litres, I\'m at 500 ml so far": 3 litres', w.ok && w.ml === 3000, w)
  check('"I want 9500 steps a day, I averaged 6000 last week": 9500 (led by "want")', JSON.stringify(patchOf(plan('step_target', 'I want 9500 steps a day, I averaged 6000 last week'))) === '{"daily_step_target":9500}', patchOf(plan('step_target', 'I want 9500 steps a day, I averaged 6000 last week')))
  check('two numbers and no lead ("my steps are 6000 or 8000 a day"): asked, never a guess', !plan('step_target', 'my steps are 6000 or 9500 a day').ok, patchOf(plan('step_target', 'my steps are 6000 or 9500 a day')))
  const w2 = planWaterTarget(2000, 'I had 2 litres yesterday and 3 litres today, change my water')
  check('...and water with two amounts and no lead: asked', !w2.ok, w2)
}

{
  const { planWaterTarget } = await import('../src/lib/coach-routes/water-target')
  const w = planWaterTarget(2000, 'I had 2 litres yesterday and 3 litres today, change my water')
  check('several amounts, none led: asked WHICH, naming them, never "how much"', !w.ok && /^Which should your daily water target be: 2 litres or 3 litres\?$/.test((w as { reason: string }).reason), w)
  const st = plan('step_target', 'my steps are 6000 or 9500 a day')
  check('...the same for steps', !st.ok && /^Which should your daily step target be: 6000 or 9500\?$/.test((st as { reason: string }).reason), st)
}

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) process.exit(1)
