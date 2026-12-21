// ---------------------------------------------------------------------------
// Gate: his fresh setup on the live app, 21 Dec 2026 (builder O1).
//
// What he saw, in order: a note the model wrote to itself on screen ("STILL UNKNOWN: mealsPerDay, ... (Wait, let me
// present gender)"); two questions in one turn; a headline with a bullet in front, over options for a different
// question; "13k steps a day" not taken as an activity answer and the question asked again; the section label and the
// count going wrong; the body boxes back empty; "Pregnant" offered to a man; a note saved twice.
//
// This holds the pure rules and the server's reply chain (mocked model). The screen half is
// verify:onboarding-live-dec21.
// ---------------------------------------------------------------------------
import { readFileSync } from 'node:fs'
import { cleanSetupReply } from '../src/lib/setup-reply-clean'
import { oneSetupQuestion } from '../src/lib/onboarding-one-question'
import { activityFromSteps, sameContextNote } from '../src/lib/onboarding-capture'
import { ONBOARDING_SLOTS, getSlotDef, offeredOptionsFor, pregnancyTickHidden } from '../src/lib/onboarding-slots'
import { splitQuestion } from '../src/lib/onboarding-question'
import { resolveReply, type GeminiLegResult, type SlotCatalogEntry } from '../supabase/functions/onboarding-chat/reply-resolver'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}
const KEYS = ONBOARDING_SLOTS.map(d => d.key)

const HIS = "Glad to hear your sleep and stress are in decent shape — that'll help recovery a lot. For your calorie targets, should I use the male or female formula? STILL UNKNOWN: mealsPerDay, dietaryPreferences, dislikedFoods, usualFoods. (Wait, let me present gender)."
const HIS_CLEAN = "Glad to hear your sleep and stress are in decent shape — that'll help recovery a lot. For your calorie targets, should I use the male or female formula?"

async function main() {
  console.log('\n1. A note the model wrote to itself never reaches him')
  {
    const c = cleanSetupReply(HIS, KEYS)
    check('his exact reply comes back as what the coach meant to say', c.text === HIS_CLEAN, c)
    check('...with nothing internal left in it', !/STILL|UNKNOWN|mealsPerDay|usualFoods|Wait|present gender|\(/.test(c.text), c.text)
    check('...and it is not mistaken for a reply that was all debris', !c.mostlyDebris, c)
    const label = cleanSetupReply('Nice one. SLOT CATALOG — fitnessGoal, trainingDays. What are we working towards?', KEYS)
    check('a section label with a dash goes too', label.text === 'Nice one. What are we working towards?', label.text)
    const loose = cleanSetupReply('Got it, next is mealsPerDay. How many meals a day works for you?', KEYS)
    check('a slot name left loose in a sentence goes', !/mealsPerDay/.test(loose.text) && /How many meals a day works for you\?$/.test(loose.text), loose.text)
    const note = cleanSetupReply('Lovely. (Note: user skipped days, present trainingDays) Which days can you train?', KEYS)
    check('a "(Note: ...)" in the middle goes', note.text === 'Lovely. Which days can you train?', note.text)
    for (const debris of ['STILL UNKNOWN: mealsPerDay, gender. (Wait, let me present gender)', '(present_slot gender)', 'mealsPerDay, dietaryPreferences']) {
      const d = cleanSetupReply(debris, KEYS)
      check(`a reply that is all debris is flagged for the app's own question: "${debris}"`, d.mostlyDebris, d)
    }
  }

  console.log('\n2. A clean reply passes untouched')
  {
    const CLEAN = [
      'Nice — four days works. How long have you got for a session?',
      "Love that (I do too). What's your goal?",
      'Three sessions a week at RPE 8 is plenty to start. Where will you be training?',
      'Muay Thai twice a week is serious work. How long have you been training it, and is it mostly technique or do you spar?',
      "That's the UK's favourite breakfast. How many meals a day works for you?",
      'Got it: 178 cm and 86 kg (no judgement here). For your calorie targets, should I use the male or female formula?',
      'Brilliant, that gives me a lot to work with.',
      'Thanks, Ashley! What should I call you, by the way, or is Ashley right?',
    ]
    for (const t of CLEAN) {
      const c = cleanSetupReply(t, KEYS)
      check(`untouched: "${t.slice(0, 60)}"`, c.text === t && !c.changed && !c.mostlyDebris, c)
    }
  }

  console.log('\n3. One question a turn')
  {
    const two = cleanSetupReply('For your calorie math, should I use the male or female formula? And to help shape recovery, how are your sleep and stress holding up at the moment?', KEYS)
    check('his two-question turn keeps the first question only', two.text === 'For your calorie math, should I use the male or female formula?' && two.questionsDropped === 1, two)
    const bullet = cleanSetupReply('• How are your sleep and stress at the moment?', KEYS)
    check('the bullet in front of a question goes', bullet.text === 'How are your sleep and stress at the moment?', bullet.text)
    check('...and the headline reader drops one too', splitQuestion('• How are your sleep and stress at the moment?')[1] === 'How are your sleep and stress at the moment?', splitQuestion('• How are your sleep and stress at the moment?'))
    const open = new Set(['mealsPerDay', 'dietaryPreferences', 'gender', 'recoveryCapacity'])
    const meals = 'Brilliant. So how many meals a day works for you, and do you have any dietary preferences or allergies I should know about?'
    const one = oneSetupQuestion(meals, open)
    check('his meals-and-diet sentence keeps the first question', one.text === 'Brilliant. So how many meals a day works for you?' && one.slot === 'mealsPerDay', one)
    const carded = oneSetupQuestion(meals, open, 'dietaryPreferences')
    check('...or the one the coach put the options under', carded.text === 'Brilliant. Do you have any dietary preferences or allergies I should know about?' && carded.slot === 'dietaryPreferences', carded)
    const uncut = oneSetupQuestion('What about meals a day and allergies?', open, 'dietaryPreferences', k => getSlotDef(k)!.question)
    check('a sentence that cannot be cut cleanly takes the app\'s own question', uncut.text === getSlotDef('dietaryPreferences')!.question, uncut)
    const single = oneSetupQuestion('How are your sleep and stress at the moment?', open)
    check('one question is left alone', single.text === 'How are your sleep and stress at the moment?' && !single.cut, single)
    const body = 'Decent sleep goes a long way. How old are you, and what are your current height and weight?'
    const bodyOne = oneSetupQuestion(body, new Set(['age', 'heightCm', 'weightKg', 'mealsPerDay']))
    check('date of birth, height and weight are ONE question (one card): never cut', bodyOne.text === body && !bodyOne.cut, bodyOne)
    const answered = oneSetupQuestion(meals, new Set(['mealsPerDay']))
    check('a question already answered does not count as the second one', !answered.cut, answered)
  }

  console.log('\n4. Daily steps answer "how active are your days?"')
  {
    const cases: Array<[string, ReturnType<typeof activityFromSteps>]> = [
      ['I do roughly 13k steps a day', 'active'], ['about 13,000 steps', 'active'], ['12,500 steps a day', 'active'],
      ['12,499 steps', 'moderate'], ['8000 steps a day', 'moderate'], ['7,500 steps', 'moderate'], ['7,499 steps', 'light'],
      ['6.5k steps', 'light'], ['5000 steps', 'light'], ['4,999 steps', 'sedentary'], ['4k steps', 'sedentary'],
      ['I want to hit 10k steps', undefined], ['70k steps a week', undefined], ['about 50k steps a week', undefined], ['10 steps', undefined], ['I walk a lot', undefined],
      ['my goal is 15k steps', undefined],
    ]
    for (const [t, want] of cases) check(`"${t}" -> ${want ?? 'not read'}`, activityFromSteps(t) === want, activityFromSteps(t))
  }

  console.log('\n5. One note, said twice, is kept once')
  {
    check('"13k" and "13,000" are the same note', sameContextNote({ displayText: 'averages around 13k steps a day' }, { displayText: 'averages around 13,000 steps a day' }))
    check('"13 thousand" and "about 13000" too', sameContextNote({ displayText: 'about 13 thousand steps a day' }, { displayText: '13000 steps a day' }))
    check('two different notes stay two', !sameContextNote({ displayText: 'works nights' }, { displayText: 'has two kids' }))
    check('a different number is a different note', !sameContextNote({ displayText: 'averages 13k steps a day' }, { displayText: 'averages 8k steps a day' }))
  }

  console.log('\n6. "Pregnant" is not offered once he has said male')
  {
    const inj = getSlotDef('injuries')!
    const has = (values: Record<string, unknown>) => (offeredOptionsFor(inj, values) ?? []).some(o => o.value === 'pregnancy')
    check('male: no Pregnant tick', !has({ gender: 'male', injuries: [] }))
    check('female: Pregnant is there', has({ gender: 'female', injuries: [] }))
    check('sex not known: Pregnant stays (a safety rule)', has({ injuries: [] }) && has({ gender: '', injuries: [] }))
    check('a tick already made is never hidden', has({ gender: 'male', injuries: ['pregnancy'] }) && !pregnancyTickHidden({ gender: 'male', injuries: ['pregnancy'] }))
    check('no values given: every option, as before', (offeredOptionsFor(inj) ?? []).some(o => o.value === 'pregnancy'))
  }

  console.log('\n7. The server\'s reply chain cleans every leg (mocked model)')
  {
    const catalog: SlotCatalogEntry[] = ONBOARDING_SLOTS.map(d => ({ key: d.key, question: d.question, control: d.control, required: d.required }))
    const run = async (first: string, calls: Array<{ name: string; args: Record<string, unknown> }>, later: GeminiLegResult[] = []) => {
      let legs = 0
      const out = await resolveReply({
        firstParts: [{ text: first }, ...calls.map(c => ({ functionCall: c }))],
        contents: [], catalog, remaining: ['gender', 'mealsPerDay'],
        callGemini: async () => { legs++; return later.shift() ?? { ok: true, parts: [] } },
      })
      return { ...out, legs }
    }
    const his = await run(HIS, [{ name: 'present_slot', args: { slot_key: 'gender' } }])
    check('his reply ships cleaned, with its chips, and no extra model call', his.reply === HIS_CLEAN && his.actions.some(a => a.args.slot_key === 'gender') && his.legs === 0, his)
    const debris = await run('STILL UNKNOWN: gender, mealsPerDay. (Wait, let me present gender)', [{ name: 'present_slot', args: { slot_key: 'gender' } }],
      [{ ok: true, parts: [{ text: 'should never be used' }] }])
    check('a reply that is all debris gets the app\'s own question for the slot, with no further model call',
      debris.reply.endsWith(getSlotDef('gender')!.question) && debris.legs === 0 && debris.actions.some(a => a.name === 'present_slot' && a.args.slot_key === 'gender'), debris)
    const two = await run('Nice. For your calorie math, should I use the male or female formula? And how is your sleep and stress?', [])
    check('a two-question reply ships with one', two.reply === 'Nice. For your calorie math, should I use the male or female formula?', two.reply)
    const clean = await run('Nice — four days works. How long have you got for a session?', [])
    check('a clean reply ships exactly as written', clean.reply === 'Nice — four days works. How long have you got for a session?', clean.reply)
  }

  console.log('\n8. The coach is no longer told to ask two things at once')
  {
    const src = readFileSync(new URL('../supabase/functions/onboarding-chat/index.ts', import.meta.url), 'utf8')
    check('no "GROUP WHAT BELONGS TOGETHER"', !/GROUP WHAT BELONGS TOGETHER/.test(src))
    check('no "when you group two asks in a turn"', !/group two asks/i.test(src))
    check('the label is said to be for the coach only', /STILL UNKNOWN — [^\n]*\n[^\n]*THE LABEL AND THE NAMES ABOVE ARE FOR YOU ONLY: never write this label, a slot name/.test(src))
  }

  console.log(`\n${ran} checks ran, ${failures} failed`)
  if (failures > 0) process.exit(1)
}
void main().catch(e => { console.error(e); process.exit(1) })
