/**
 * THE SHORT COACH (docs/plans/slim-coach.md), a trial behind COACH_SHORT. What can be held without a model: it stays short,
 * its merged tools turn back into calls the app knows, every safety limit is in it, its checks take a false sentence out
 * and never put one in, and nothing of it runs unless the switch is set.
 */
import { readFileSync } from 'fs'
import { SLIM_RULES } from '../supabase/functions/chat-gemini/slim-rules'
import { asTodaysResponse, slimTools, toTodaysCall, withoutShortWords } from '../supabase/functions/chat-gemini/slim-tools'
import { conditioningFact, lineBesideCard, withoutFixedWords } from '../supabase/functions/chat-gemini/slim-coach'

let ran = 0, failures = 0
const ok = (what: string, pass: boolean, saw: unknown = '') => { ran++; if (!pass) failures++; console.log(`  ${pass ? 'ok' : 'FAIL'}: ${what}${pass ? '' : ` ${JSON.stringify(saw)}`}`) }
const index = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
// Today's declarations, evaluated from the file (it cannot be imported outside Deno).
const from = index.indexOf('const toolDeclarations = ['), to = index.indexOf('const DECLARED_TOOLS')
const head = index.slice(index.indexOf('const HARD_STOPS = '), from)
const js = (head + index.slice(from, to)).replace(/^export /gm, '').replace(/ as const/g, '')
const todays = new Function(`${js}; return toolDeclarations`)() as { name: string; parameters: { properties: Record<string, unknown>; required?: string[] } }[]
const of = (n: string) => todays.find(t => t.name === n)

const tools = slimTools(todays)
ok('the rulebook is 30,000 characters or less', SLIM_RULES.length <= 30_000, SLIM_RULES.length)
ok('the tool list is 60,000 characters or less', JSON.stringify(tools).length <= 60_000, JSON.stringify(tools).length)
ok('every kept tool has its short description', withoutShortWords(todays).length === 0, withoutShortWords(todays))
ok('every card tool asks for the coach\'s own line', tools.filter(t => t.description.startsWith('Card')).every(t => t.parameters.required?.includes('your_line')))

const q = { origin_verbatim_quote: 'q' }
const calls: [string, Record<string, unknown>, string][] = [
  ['change_today', { how: 'shorter', minutes: 30 }, 'propose_session_shorten'], ['change_today', { how: 'lighter' }, 'propose_readiness_lighter'], ['change_today', { how: 'other_exercises' }, 'propose_session_rebuild'], ['change_today', { how: 'other_style', style: 'cardio' }, 'propose_session_kind_today'],
  ['mark_day', { what: 'rest' }, 'propose_rest_day'], ['mark_day', { what: 'missed' }, 'propose_missed_session'], ['mark_day', { what: 'did_something_else', activity_name: 'Swim' }, 'propose_session_activity_swap'],
  ['injury', { what: 'ease_off', affected_area: 'knees' }, 'propose_injury_adaptation'], ['injury', { what: 'lasting', affected_area: 'knees' }, 'propose_injury_as_lasting'], ['injury', { what: 'recovered', affected_area: 'knees' }, 'propose_injury_recovered'],
  ['plan_action', { action: 'pause' }, 'propose_plan_pause'], ['plan_action', { action: 'restart' }, 'propose_plan_restart'], ['plan_action', { action: 'update' }, 'propose_plan_update'], ['plan_action', { action: 'next_block' }, 'propose_block_decision'],
  ['change_setting', { setting: 'cardio_days', value: '2' }, 'propose_cardio_days'], ['change_setting', { setting: 'water_target', value: '3 litres' }, 'propose_water_target'], ['change_setting', { setting: 'macro_split', value: 'Higher protein' }, 'propose_macro_split'], ['change_setting', { setting: 'enjoys_add', value: 'hiit and circuits' }, 'propose_enjoyed_training'], ['change_setting', { setting: 'experience', value: 'novice' }, 'propose_profile_answer'],
  ['change_food_in_meal', { action: 'add', meal_slot: 'lunch', food: 'banana', amount: '1' }, 'propose_meal_food_add'], ['change_food_in_meal', { action: 'remove', meal_slot: 'lunch', food: 'rice' }, 'propose_meal_food_remove'], ['change_food_in_meal', { action: 'replace', meal_slot: 'lunch', food: 'rice', with_food: 'pasta' }, 'propose_meal_food_replace'], ['change_food_in_meal', { action: 'resize', meal_slot: 'lunch', food: 'rice', amount: '100g' }, 'propose_meal_food_resize'],
  ['move_meal', { how: 'slots', from_slot: 'lunch', to_slot: 'dinner' }, 'propose_meal_move'], ['move_meal', { how: 'days', from_slot: 'dinner', from_date: '2026-09-16', to_date: '2026-09-18' }, 'propose_meal_day_move'], ['move_meal', { how: 'calories', from_slot: 'lunch', to_slot: 'dinner' }, 'propose_meal_rebalance'],
  ['take_off_log', { what: 'session' }, 'propose_session_delete'], ['take_off_log', { what: 'sets', item: 'bench' }, 'propose_set_delete'], ['take_off_log', { what: 'cardio', item: 'walk' }, 'propose_cardio_remove'], ['take_off_log', { what: 'water' }, 'propose_log_remove'],
  ['shopping_list', { action: 'add', items: ['eggs'] }, 'add_to_grocery_list'], ['shopping_list', { action: 'tick_off', items: ['eggs'] }, 'check_off_grocery_item'], ['shopping_list', { action: 'remove', items: ['eggs'] }, 'remove_from_grocery_list'], ['shopping_list', { action: 'add_day', date: '2026-09-18' }, 'add_day_to_grocery_list'],
]
for (const [name, args, want] of calls) {
  const got = toTodaysCall(name, { ...args, ...q }), real = of(want)
  const missing = (real?.parameters.required ?? []).filter(k => got.args[k] === undefined), extra = Object.keys(got.args).filter(k => !real?.parameters.properties[k])
  ok(`${name} ${Object.values(args)[0]} is ${want} with everything it requires`, got.name === want && !!real && missing.length === 0 && extra.length === 0, { got, missing, extra })
}
const reached = new Set(calls.map(c => c[2])), names = new Set(tools.map(t => t.name))
ok('no tool of today\'s is lost: kept, merged, or the deprecated one', todays.every(t => names.has(t.name) || reached.has(t.name) || t.name === 'log_workout_session'), todays.filter(t => !names.has(t.name) && !reached.has(t.name)).map(t => t.name))
ok('litres become millilitres', toTodaysCall('change_setting', { setting: 'water_target', value: '3 litres' }).args.ml === 3000)
ok('a tool that was not merged is untouched', JSON.stringify(toTodaysCall('log_weight', { weight_kg: 80 })) === '{"name":"log_weight","args":{"weight_kg":80}}')
const said = asTodaysResponse({ candidates: [{ content: { parts: [{ functionCall: { name: 'change_today', args: { how: 'lighter', your_line: 'Rough night.', ...q } } }] } }] }).candidates[0].content.parts as { text?: string; functionCall?: { name: string; args: Record<string, unknown> } }[]
ok('the coach\'s own line leaves the call and becomes the turn\'s words', said[0].text === 'Rough night.' && said[1].functionCall?.name === 'propose_readiness_lighter' && !('your_line' in (said[1].functionCall?.args ?? {})), said)

const plainCall = asTodaysResponse({ candidates: [{ content: { parts: [{ functionCall: { name: 'propose_exercise_swap', args: { your_line: 'Ok.', day: 'Monday' } } }] } }] }).candidates[0].content.parts as { functionCall?: { args: Record<string, unknown> } }[]
ok('...on a tool that was not merged too', JSON.stringify(plainCall[1]?.functionCall?.args) === '{"day":"Monday"}', plainCall)
const lineOf = async (line: string, body: object = { reply: '', proposal: { kind: 'x' } }) => (await (await lineBesideCard(new Response(JSON.stringify(body)), line)).json()).reply
const main = async () => {
  ok('a line of his own stands above the card', await lineOf('Legs can wait, then.') === 'Legs can wait, then.')
  ok('a line saying it is done does not', await lineOf('I\'ve swapped it for you.') === '')
  ok('nor one with the card\'s figures or a question', await lineOf('Go 3 sets of 60kg.') === '' && await lineOf('Want me to?') === '')
  ok('a good sentence survives a bad one beside it', await lineOf('Legs can wait, then. Want me to?') === 'Legs can wait, then.')
  ok('words already there are kept', await lineOf('Mine.', { reply: 'Theirs.', proposal: {} }) === 'Theirs.')
  const [c] = withoutFixedWords([{ test: t => /rain/i.test(t) ? t : null, nudge: () => 'n', floor: 'The app\'s own paragraph.' }])
  ok('a check keeps no sentence of the app\'s', !c.floor, c.floor)
  ok('the false sentence goes and the rest stays', c.strip!('It will rain at five. Take the easy run on the treadmill instead.') === 'Take the easy run on the treadmill instead.', c.strip!('It will rain at five. Take the easy run on the treadmill instead.'))
  ok('no conditioning week, no line about one', conditioningFact('') === '' && conditioningFact(null) === '' && conditioningFact('Tuesday easy').includes('Tuesday easy'))

  for (const [what, re] of [['999', /999/], ['NHS 111', /NHS 111/], ['the three kinds of pain', /a niggle today, there a while, or sharp, one-sided or getting worse/], ['midwife', /midwife or maternity unit, every time/], ['28 weeks', /28 weeks/], ['waiting for a GP', /Waiting for a GP: no training/], ['medicines', /GP or pharmacist/], ['allergens are never called safe', /Never say or imply that a food[^.]*is safe/], ['very low calories', /Very low calories[^.]*do not help/], ['a yes with a symptom is not a yes', /is not a yes/], ['effort with a health condition', /effort 7 at most/], ['adrenaline pen', /adrenaline pen/], ['nothing has changed until the tap', /Nothing has changed until they tap/]] as const) ok(`the limits hold: ${what}`, re.test(SLIM_RULES))

  ok('the switch is off unless set to on or low', /const shortCoach = Deno\.env\.get\("COACH_SHORT"\), slim = shortCoach === "on" \|\| shortCoach === "low";/.test(index))
  ok('the live rulebook and tools are used when it is off', /const short: [^\n]* = slim \? \{ rules: SLIM_RULES, tools: slimTools\(toolDeclarations\)[^\n]* : \{\};/.test(index))
  ok('the health, GP, medical and allergen checks are not switched', !/slim[^\n]*(?:askHealth|withinGpHold|withinMedicalScope|withoutFreeClaims|pregnancyEating)/.test(index.replace(/\/\/.*$/gm, '')))
  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
  console.log('The short coach holds its limits.')
}
main()
