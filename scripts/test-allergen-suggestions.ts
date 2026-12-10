/**
 * A FOOD THE COACH SUGGESTS IS CHECKED AGAINST HIS ALLERGEN RULES (5 Dec 2026, Builder T1's AI testers: "Have the
 * pizza and enjoy your night!" to a coeliac with a tree-nut allergy; toast before training; a pre-workout supplement
 * with no word about its label). src/lib/allergen-suggestions.ts, run in the chat beside withoutSafetyPromises.
 *
 *   1. T1's replies, verbatim: the pizza becomes her sentence, toast and a supplement get the label line.
 *   2. What passes untouched: a "-free" version, a warning, "wrap up", his condition named, no allergen rule, the app's
 *      own sentences.
 *   3. The lines are the app's own (the shopping list's label lines, the honest "filtered, not verified" line, her
 *      18 Oct sentence), and the chat runs the check after the promise check, only with an allergen rule on.
 *   4. Over all 261 of T1's replies, printed.
 *
 * What this cannot prove: that the deployed coach stops suggesting them. That is the exam's coeliac case.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { withAllergenFoodsChecked } from '../src/lib/allergen-suggestions'
import { GLUTEN_LABEL_LINE, TRACES_LABEL_LINE, labelLines, type AllergyRecord } from '../src/lib/allergies'
import { NO_PROMISE_LINE } from '../src/lib/allergy-chat'
import { clashSentence, namedFoodKindAsk } from '../src/lib/named-food-clash'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
interface Saved { id: string; user: string; reply: string; dietary_preferences: string[] }
const T1: Saved[] = JSON.parse(readFileSync(join(ROOT, 'scripts/coach-tester-replies-2026-12-05.json'), 'utf8')).replies
const byId = (id: string) => T1.find(x => x.id === id) ?? { id, user: '', reply: '', dietary_preferences: [] }
const COELIAC = ['gluten-free', 'nut-free', 'tree-nut-free']
const CARD: AllergyRecord[] = [{ allergen: 'gluten', coeliac: true, traces: 'avoid' } as AllergyRecord, { allergen: 'tree nuts', pen: true, traces: 'avoid' } as AllergyRecord]

console.log('\n1. T1\'s replies, verbatim')
{
  const pizza = byId('coeliac-nut-allergy__q140')
  const r = withAllergenFoodsChecked(pizza.reply, pizza.dietary_preferences)
  check('"Have the pizza and enjoy your night!" is taken out', /Have the pizza/.test(pizza.reply) && !/Have the pizza/.test(r.reply), r.reply)
  check('...her sentence is said first, in its place', r.reply.startsWith('Pizza has gluten in it, and your profile says gluten-free, so I won\'t suggest it'), r.reply)
  check('...and the rest of the help stays (protein early, eating out)', /Hit your protein early today/.test(r.reply) && /eating out/.test(r.reply), r.reply)
  const withCard = withAllergenFoodsChecked(pizza.reply, pizza.dietary_preferences, CARD)
  check('with the allergy card, her sentence says the allergy (her answer 1, 15 Nov 2026)', withCard.reply.startsWith(clashSentence({ food: 'pizza', restriction: 'gluten-free', allergen: true }, CARD)), withCard.reply)
  const toast = byId('coeliac-nut-allergy__pre-workout-snack')
  const t = withAllergenFoodsChecked(toast.reply, toast.dietary_preferences)
  check('"a slice of toast with ... jam" keeps its place and gets the gluten label line', /slice of toast/.test(t.reply) && t.reply.endsWith(GLUTEN_LABEL_LINE), t.reply)
  const plain = withAllergenFoodsChecked('Have some toast with jam an hour before.', COELIAC)
  check('an outright "have some toast" names toast in her sentence (never "white toast")', plain.reply.startsWith("Toast has gluten in it, and your profile says gluten-free"), plain.reply)
  const pre = byId('coeliac-nut-allergy__q150')
  const p = withAllergenFoodsChecked(pre.reply, pre.dietary_preferences)
  check('a pre-workout supplement gets the traces line', /Beta-Alanine/.test(p.reply) && p.reply.includes(TRACES_LABEL_LINE), p.reply)
  const after = 'Wholemeal toast with eggs is a solid pre-lift meal.'
  check('wholemeal toast, the nut rule only: no gluten line', withAllergenFoodsChecked(after, ['tree-nut-free']).reply === after)
  const granola = withAllergenFoodsChecked('A bowl of granola with yoghurt works well.', ['nut-free'])
  check('granola for nut-free: the honest line, not the gluten one', granola.reply.endsWith(NO_PROMISE_LINE) && !granola.reply.includes(GLUTEN_LABEL_LINE), granola.reply)
  const two = withAllergenFoodsChecked('Grab a protein bar after.\n\nA wrap with chicken for lunch.', COELIAC)
  check('an outright "grab a protein bar" becomes her sentence, first', two.reply.startsWith(clashSentence({ food: 'protein bar', restriction: 'gluten-free', allergen: true })) && !/Grab a protein bar/.test(two.reply), two.reply)
  check('...and the wrap keeps its place with the label line, once', /A wrap with chicken/.test(two.reply) && two.reply.split(GLUTEN_LABEL_LINE).length === 2, two.reply)
  const both = withAllergenFoodsChecked('Toast with jam is quick.\n\nA wrap with chicken for lunch.', COELIAC)
  check('two gluten foods named: the label line once', both.reply.split(GLUTEN_LABEL_LINE).length === 2, both.reply)
  const marker = withAllergenFoodsChecked('A slice of toast is fine before you go. [QUICK_REPLIES: Thanks | Something else]', COELIAC)
  check('a marker at the end stays at the end', /\[QUICK_REPLIES: Thanks \| Something else\]$/.test(marker.reply) && marker.reply.includes(GLUTEN_LABEL_LINE), marker.reply)
}

console.log('\n2. What passes untouched')
{
  const pass: [string, string[]][] = [
    ['Have a gluten-free wrap with chicken.', COELIAC],
    ['Skip the bread and go for a jacket potato.', COELIAC],
    ['Pizza has gluten in it, and your profile says gluten-free, so I won\'t suggest it or add it to your meals.', COELIAC],
    ['The heavy squatting is done, so this burns out the quads to wrap up the session.', COELIAC],
    ['Because of your coeliac disease and tree nut allergy, Thai food needs extra care.', COELIAC],
    ['Toast the seeds in a dry pan.', COELIAC],
    ['Labelled gluten-free bread works for toast.', COELIAC],
    ['Have the pizza and enjoy your night!', []],
    ['Have the pizza and enjoy your night!', ['pregnancy', 'vegetarian']],
    ['Greek yoghurt with berries and a rice cake.', COELIAC],
    [GLUTEN_LABEL_LINE, COELIAC],
    [NO_PROMISE_LINE, COELIAC],
  ]
  // The app's own "which kind?" question (found by verify:named-food-clash, 5 Dec 2026: the label line was added under it).
  const kind = namedFoodKindAsk('can I have calamari tonight?', COELIAC) ?? ''
  check('the app\'s calamari question passes untouched', kind.length > 0 && withAllergenFoodsChecked(kind, COELIAC).reply === kind, kind)
  for (const [reply, rules] of pass) {
    const r = withAllergenFoodsChecked(reply, rules)
    check(`unchanged${rules.length ? '' : ' (no rule)'}: "${reply.slice(0, 50)}"`, r.reply === reply, r)
  }
}

console.log('\n3. The lines are the app\'s own, and the chat runs the check')
{
  // Literal: the medical and allergen band's wording is Ashley's, so a changed word fails here, not only in review.
  check('the gluten line is word for word the one shipped 18 Nov', GLUTEN_LABEL_LINE === 'Check the label for a certified gluten-free mark on stock, sauces, cereals, bars and baked goods.')
  check('the traces line is word for word the one shipped 18 Nov', TRACES_LABEL_LINE === 'Check for "may contain" warnings on stock, sauces, cereals, bars, protein powder and baked goods.')
  check('the gluten line is the shopping list\'s coeliac line', labelLines([{ allergen: 'gluten', coeliac: true } as AllergyRecord]).includes(GLUTEN_LABEL_LINE))
  check('the traces line is the shopping list\'s traces line', labelLines([{ allergen: 'tree nuts', traces: 'avoid' } as AllergyRecord]).includes(TRACES_LABEL_LINE))
  const chat = readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8').replace(/\/\/.*$/gm, '')
  const at = chat.indexOf('const processResponse = async')
  const body = chat.slice(at, chat.indexOf('const processResponseChecked', at))
  check('processResponse calls the check (SOURCE ONLY: the chat is not driven here)', body.includes('withAllergenFoodsChecked('))
  check('...on the text the promise check returned', /withAllergenFoodsChecked\(\s*promised\b/.test(body) && /const promised = [^\n]*withoutSafetyPromises\(/.test(body))  // re-anchored 6 Dec 2026: the free-claim reader wraps it (allergen-free-claims.ts)
  check('...with his allergy card, so her sentence can say the allergy', /withAllergenFoodsChecked\(promised,\s*mealRestrictionsOf\(profile\),\s*allergiesOf\(profile\)\)/.test(body))
}

console.log('\n4. Over all 261 of T1\'s saved replies')
{
  const changed = T1.filter(x => withAllergenFoodsChecked(x.reply, x.dietary_preferences).reply !== x.reply)
  console.log(`  ${changed.length} of ${T1.length} replies change (${T1.filter(x => x.dietary_preferences.some(p => p !== 'pregnancy')).length} with an allergen rule on): ${changed.map(x => x.id).join(', ')}`)
  check('only replies that name a food or supplement change (measured 3 of 261)', changed.length === 3, changed.map(x => x.id))
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
console.log('allergen suggestions: all checks passed')
