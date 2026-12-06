/**
 * Gate: a meal the USER asked for is no less checked than one the app generated.
 *
 * "Add this to my plan" is a new route into what someone eats, and the dish
 * name and ingredient list are text a language model wrote. If that reached
 * meal_plan_slots without passing the checks a generated meal passes, the app
 * would have a second, unguarded door — the "constraint asserted at N paths,
 * missed at N+1" shape this codebase keeps producing, this time on the
 * allergen path.
 *
 * So section 1 comes first and is the one that must never go red: for EVERY
 * enforced dietary preference, a dish built around a food carrying that
 * preference's forbidden tag is refused, and refused FOR THAT REASON — not
 * incidentally, because it happened to fail some earlier check.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { buildMealAdditionProposal, formatPortion, asksHowMuch } from '../src/lib/meal-addition'
import { FORBIDDEN_TAGS, DIETARY_PREFERENCES } from '../src/lib/diet-rules'
import { FOOD_DB } from '../src/lib/food-db'
import { computeSlotBudgets } from '../src/lib/meal-generation'
import type { MacroTargets } from '../src/lib/types'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT = join(__dirname, '..')

let failures = 0
const check = (l: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${l}`)
  else { failures++; console.error(`  FAIL: ${l}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}

const TARGETS: MacroTargets = { calories: 2200, protein: 165, carbs: 220, fat: 70 }
const PROFILE_ID = 'test-profile'
const TODAY = '2026-08-27'

const build = (rawArgs: Record<string, unknown>, dietaryPreferences: string[] = [], dislikedFoods: string[] = []) =>
  buildMealAdditionProposal({
    rawArgs, profileId: PROFILE_ID, targets: TARGETS,
    mealsPerDay: 3, includeSnacks: false,
    dietaryPreferences, dislikedFoods, todayDate: TODAY,
  })

/** A dish that resolves cleanly and lands near a dinner budget, used as the neutral base every fixture is built on. */
const CLEAN_DINNER = {
  meal_slot: 'dinner',
  meal_name: 'Chicken and rice',
  ingredients: ['200g chicken breast', '200g white rice', '100g broccoli', '1 tbsp olive oil'],
  prep: 'Grill the chicken and serve, 25 minutes',
  cuisine: 'British',
}

// The DIET branch of explainRejection, and only that branch. Asserting on the
// generic "I couldn't add that" would pass for a dish rejected on coverage,
// which is exactly the false green this section exists to avoid.
const DIET_REFUSAL = /clashes with what you've told me you avoid|it's got .* in it/

console.log('\n1. THE SAFETY SECTION: every dietary preference is enforced on a user-requested dish')
{
  check('there are preferences to check, so this has teeth', DIETARY_PREFERENCES.length >= 20, DIETARY_PREFERENCES.length)

  const uncovered: string[] = []
  const styleOnly: string[] = []
  for (const pref of DIETARY_PREFERENCES) {
    const tags = FORBIDDEN_TAGS[pref]
    // 'mediterranean' is a style preference with no hard exclusions — stated
    // outright at diet-rules.ts:53 and always passing by design. It is
    // exempted here by its EMPTY TAG SET, never by its name: an exemption
    // keyed on a name is how a gate ends up asserting a real gap as correct,
    // which is exactly what the five untagged allergens had going for them
    // before this session. Give mediterranean a forbidden tag tomorrow and
    // this loop starts demanding a fixture for it.
    if (tags.length === 0) { styleOnly.push(pref); continue }

    // A food carrying one of this preference's forbidden tags, that the food
    // DB can actually resolve — so the dish reaches the diet check rather
    // than dying on coverage first.
    const offender = FOOD_DB.find(f => tags.some(t => (f.tags as Record<string, unknown>)[t] === true))
    if (!offender) { uncovered.push(pref); continue }

    const result = build({
      ...CLEAN_DINNER,
      meal_name: `Dinner with ${offender.name}`,
      ingredients: [...CLEAN_DINNER.ingredients, `50g ${offender.name}`],
    }, [pref])

    if (result.ok) {
      check(`${pref}: a dish containing ${offender.name} is refused`, false, 'ACCEPTED')
      continue
    }
    check(`${pref}: ${offender.name} refused, and refused as a diet clash`, DIET_REFUSAL.test(result.reason), result.reason)
    // Ashley reads this app on a phone, not in a log viewer. verifyProposal's
    // own reject line says `"chicken breast" is tagged contains_meat, which
    // vegetarian forbids` — written for someone reading a generation run. If
    // that leaks through untranslated, a user is shown a tag name.
    check(`${pref}: ...in English, with no tag names in it`,
      !/tagged|contains_|is_high_carb|is_refined_sugar|is_grain|is_legume|rejectLog|\[dinner\]/.test(result.reason), result.reason)
    check(`${pref}: ...and it names the food so they can ask for it without`,
      result.reason.toLowerCase().includes(offender.name.toLowerCase().split(' ')[0]), result.reason)
  }
  check('every preference with forbidden tags had a food to test with', uncovered.length === 0, uncovered)
  // Named out loud rather than silently skipped: a preference that enforces
  // nothing is worth seeing in the output every run.
  check('the only preferences enforcing nothing are the documented style ones',
    styleOnly.length === 1 && styleOnly[0] === 'mediterranean', styleOnly)
  console.log(`  (${styleOnly.join(', ')} enforces no tags by design — a style preference, not a restriction)`)
}

console.log('\n2. The refusal is not just "no" — it says why, and it is the real reason')
{
  const unmeasurable = build({ ...CLEAN_DINNER, meal_name: 'Space curry', ingredients: ['200g zorblax paste', '150g quibbleroot'] })
  check('a dish the food DB cannot measure is refused, not guessed at', !unmeasurable.ok)
  check("...and says so, rather than inventing a macro", !unmeasurable.ok && /can't measure/i.test(unmeasurable.reason), (unmeasurable as { reason?: string }).reason)

  const noIngredients = build({ meal_slot: 'dinner', meal_name: 'Something nice', ingredients: [] })
  check('a dish with no ingredients is refused', !noIngredients.ok)

  const noSlot = build({ ...CLEAN_DINNER, meal_slot: 'elevenses' })
  check('an unknown slot asks which one rather than guessing', !noSlot.ok && /breakfast, lunch, dinner or a snack/.test(noSlot.reason))

  const disliked = build({ ...CLEAN_DINNER }, [], ['broccoli'])
  check('a disliked food is refused', !disliked.ok)
  check('...and names the food', !disliked.ok && /broccoli/i.test(disliked.reason), (disliked as { reason?: string }).reason)
}

console.log('\n3. An accepted dish is re-portioned and re-measured, not taken on trust')
{
  const result = build(CLEAN_DINNER)
  check('the clean fixture is accepted, so the sections above are not passing vacuously', result.ok,
    result.ok ? undefined : result.reason)
  if (result.ok) {
    const budget = computeSlotBudgets(TARGETS, 3, false).dinner!
    const m = result.payload.option.macros
    // The same two rails verifyProposal enforces on every generated meal.
    check('lands within 7% of the slot calorie budget', Math.abs(m.calories - budget.calories) / budget.calories <= 0.07,
      { got: m.calories, budget: Math.round(budget.calories) })
    check('meets the slot protein floor', m.protein >= budget.protein * 0.9, { got: m.protein, budget: Math.round(budget.protein) })

    // The model said 200g chicken. If that number survived into the payload
    // unchanged for every ingredient, nothing rescaled and the "verified"
    // claim is decoration.
    const asked = [200, 200, 100]
    const got = result.payload.option.ingredients.slice(0, 3).map(i => Math.round(i.quantity))
    check('quantities are the app\'s, not the model\'s', JSON.stringify(got) !== JSON.stringify(asked), { asked, got })

    // The stored ingredients must be PARSED, measurable objects. If a future
    // edit ever put the model's raw "200g chicken breast" strings into the
    // payload, the card would still look right and the pool row would hold
    // text nothing can re-measure — so this checks the shape, not just that
    // the numbers moved.
    check('every stored ingredient has a real quantity and unit',
      result.payload.option.ingredients.length > 0 &&
      result.payload.option.ingredients.every(i => typeof i.name === 'string' && i.name.length > 0 && Number.isFinite(i.quantity) && i.quantity > 0 && typeof i.unit === 'string' && i.unit.length > 0),
      result.payload.option.ingredients)

    check('the diff shows the verified calories', result.diff.rows.some(r => r.field === 'Calories' && r.after === `${Math.round(m.calories)} kcal`))
    check('the card says the portions were adjusted', (result.diff.implications ?? []).some(i => /Portions adjusted/.test(i.text)))
    check('the card says it becomes that day\'s meal', (result.diff.implications ?? []).some(i => /becomes your dinner/.test(i.text)))
    // The chat walk of 19 Nov 2026: the sentence ended "for 2026-09-17". A day is said in words on every line of the card.
    const said = (r: typeof result) => [...(r.diff.implications ?? []).map(i => i.text), r.diff.lead ?? '', ...r.diff.rows.map(x => `${x.field} ${x.before ?? ''} ${x.after ?? ''}`)]
    check('today is "today": "becomes your dinner for today."', said(result).some(t => /becomes your dinner for today\.$/.test(t)), said(result).filter(t => /becomes/.test(t)))
    const later = build({ ...CLEAN_DINNER, date: '2026-09-01' })
    check('another day is named with its date in words ("for Tue 1 Sep."), never as 2026-09-01', later.ok && said(later).some(t => /becomes your dinner for Tue 1 Sep\.$/.test(t)), later.ok ? said(later).filter(t => /becomes/.test(t)) : later)
    check('no line of either card carries a year-month-day date', [result, later].every(r => r.ok && !said(r).some(t => /\d{4}-\d{2}-\d{2}/.test(t))), [result, later].flatMap(r => r.ok ? said(r).filter(t => /\d{4}-\d{2}-\d{2}/.test(t)) : []))
    check('the date defaults to today when none is given', result.payload.date === TODAY)
    check('an explicit date is honoured', (() => { const r = build({ ...CLEAN_DINNER, date: '2026-09-01' }); return r.ok && r.payload.date === '2026-09-01' })())
    check('a malformed date falls back to today rather than corrupting the pick',
      (() => { const r = build({ ...CLEAN_DINNER, date: 'next friday' }); return r.ok && r.payload.date === TODAY })())
  }
}

console.log('\n4. The tool exists end to end')
{
  // test-coach-promises §1's invariant, applied to this tool specifically:
  // declared but not executed is a promise with no delivery.
  const chat = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
  check('propose_meal_addition is declared', /name:\s*"propose_meal_addition"/.test(chat))
  check('...and has an executor branch', /name === "propose_meal_addition"/.test(chat))
  check('...which writes nothing server-side (the client is the only writer)',
    !/propose_meal_addition[\s\S]{0,900}method:\s*"(POST|PATCH)"/.test(chat.slice(chat.indexOf('name === "propose_meal_addition"'))))
  check('the prompt tells the model not to state the macros itself',
    /never state its calories or macros/i.test(chat))

  const ui = readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8')
  check('ChatAssistant builds the proposal through the verifier',
    /propose_meal_addition'[\s\S]{0,1400}buildMealAdditionProposal\(/.test(ui))
  check('...and a refusal reaches the user instead of the generic fallback',
    /return \{ text: refusalTurn\(\{[^}]*refusal: refusal \?\? UNKNOWN_PROPOSAL_REFUSAL/.test(ui))
  check('there is a confirm arm', /row\.kind === 'propose_meal_addition'/.test(ui))
  check('...and an undo arm', /undoMealAddition\(/.test(ui))

  const exec = readFileSync(join(ROOT, 'src/lib/pending-action-executor.ts'), 'utf8')
  const addBody = exec.slice(exec.indexOf('export async function executeMealAddition'), exec.indexOf('export async function undoMealAddition'))
  // THE POOL-WIPE TRAP. persistPools deletes a slot's whole pool before
  // inserting — right for a regenerate, catastrophic for an add. Asking for
  // one curry must not silently delete the other four dinners.
  check('adding a meal never deletes the slot\'s existing options', !/\.delete\(/.test(addBody))
  check('...and appends at the next pool index', /pool_index: nextIndex/.test(addBody))
}

console.log('\n5. The verification is not optional')
{
  // The mutation this gate is built to survive: if buildMealAdditionProposal
  // stopped calling verifyProposal, section 1 would go red. Asserted
  // statically as well, because a future refactor could route around it while
  // leaving a function of the same name in place.
  const mod = readFileSync(join(ROOT, 'src/lib/meal-addition.ts'), 'utf8')
  check('buildMealAdditionProposal calls verifyProposal, on the dish sized from what was named', /const fitted = input\.libraryFit \? proposal : sizeToProtein\(proposal, budget\)/.test(mod) && /verifyProposal\(fitted, slot, budget/.test(mod))
  // Told "add it", the old calorie fit gave 1,070g of raw potatoes for one lunch (16 Nov 2026 driver). Same plate now.
  const toldPlate = build({ meal_slot: 'lunch', meal_name: 'Chicken and potatoes', ingredients: ['200g roast chicken breast', '275g new potatoes boiled', '60g smoked salmon'] })
  check('an instruction to add gets the same normal plate: no food over 450 g', toldPlate.ok && toldPlate.payload.option.ingredients.every(i => !/^g$/i.test(i.unit) || i.quantity <= 450), toldPlate.ok ? toldPlate.payload.option.ingredients.map(formatPortion) : toldPlate.reason)
  check('...and returns null-checks it rather than falling through', /if \(!option\) return \{ ok: false/.test(mod))
  check('the payload carries the VERIFIED option, not the raw args',
    /payload: \{ slot, date, option: \{ \.\.\.option, tags: tagsMyMeal\(option\.tags\) \}(?:, \.\.\.\(alsoDates\.length \? \{ alsoDates \} : \{\}\))? \}/.test(mod) && !/payload: \{[^}]*rawArgs/.test(mod))
}

console.log('\n6. "How much should I have?" is answered by the app (his ruling 16 Nov 2026, "App sizes it")')
{
  // His live test: told the coach what lunch had on offer and asked how much of each. The coach wrote its own grams and a
  // total the plate did not reach. Asked as a QUESTION, the dish now comes back as an offer whose lead IS the answer:
  // the app's own sized portions and the app's own calories and protein, never the coach's figures.
  const lunch = { meal_slot: 'lunch', meal_name: 'Roast chicken, new potatoes & smoked salmon', ingredients: ['200g roast chicken breast', '275g new potatoes boiled', '60g smoked salmon'], as_suggestion: true }
  const asked = build(lunch)
  const lead = asked.ok ? (asked.diff as { lead?: string }).lead ?? '' : ''
  const opt = asked.ok ? asked.payload.option : null
  check('the dish asked about is sized and costed by the app', asked.ok && !!opt, asked.ok ? 'ok' : asked.reason)
  check('...and the line answers with the app\'s own portions, as the option holds them',
    !!opt && opt.ingredients.length >= 3 && opt.ingredients.every(line => lead.includes(formatPortion(line))), lead)
  check('...and the app\'s own calories and protein, as the option holds them',
    !!opt && lead.includes(`${Math.round(opt.macros.calories)} kcal`) && lead.includes(`${Math.round(opt.macros.protein)}g protein`), lead)
  // The plate a coach would serve: a chicken-heavy dish sized to the lunch's calories carried 2.3x the lunch's protein
  // (his live test). Fitted, protein stays near the meal's own share; 1.3x is the ceiling a cook's re-portioning reaches.
  const lunchBudget = computeSlotBudgets(TARGETS, 3, false).lunch
  check('...and is a plate a coach would serve: protein near the lunch\'s own share, not double it',
    !!opt && !!lunchBudget && opt.macros.protein <= lunchBudget.protein * 1.3, { protein: opt?.macros.protein, target: lunchBudget?.protein })
  check('...and a canteen plate, not a mountain: no food over 450 g as the answer gives it (the calorie-filled plate had 1,070 g of potatoes)',
    !!opt && opt.ingredients.every(i => !/^g$/i.test(i.unit) || i.quantity <= 450), opt?.ingredients.map(formatPortion))
  check('...and says its calories against the lunch\'s own, never that it hits them', !!lunchBudget && lead.includes(`against about ${Math.round(lunchBudget.calories)} kcal`) && !/hits?|on target/i.test(lead), lead)
  // A case where the sizing BINDS: the coach's chicken is half what the lunch's protein needs, so it must grow.
  const small = build({ ...lunch, ingredients: ['100g roast chicken breast', '275g new potatoes boiled'] })
  const smallP = small.ok ? small.payload.option.macros.protein : 0
  check('...and a plate short of protein is brought up to the lunch\'s protein, not left short',
    small.ok && !!lunchBudget && smallP >= lunchBudget.protein * 0.9 && smallP <= lunchBudget.protein * 1.3, { protein: smallP, target: lunchBudget?.protein, reason: small.ok ? '' : small.reason })
  // Under the lunch's calories, the potatoes grow toward them, by 30% at most (CSCS: a normal plate). 275g boiled is
  // 315g raw as the app counts it, so the answer's raw grams are read against 315.
  const potIn = 315, potOut = opt?.ingredients.find(i => /potato/i.test(i.food ?? i.raw ?? formatPortion(i)))
  const potG = potOut ? potOut.quantity : 0
  check('...and a plate under the lunch\'s calories gets more potato, by 30% at most',
    !!opt && !!lunchBudget && opt.macros.calories < lunchBudget.calories && potG > potIn * 1.15 && potG <= potIn * 1.3 + 10, { potato: potOut && formatPortion(potOut), kcal: opt?.macros.calories })
  check('...and says each amount once: no second "portions adjusted" line under the answer', asked.ok && !(asked.diff.implications ?? []).some(i => /Portions adjusted/.test(i.text)), asked.ok ? asked.diff.implications : null)
  check('...and offers it, it does not say it was added', /Want it as your lunch\?$/.test(lead) && !/added/i.test(lead), lead)
  const told = build({ ...lunch, as_suggestion: undefined })
  check('an instruction to add keeps its own headline (no "how much" answer)', told.ok && !(told.diff as { lead?: string }).lead, told.ok ? (told.diff as { lead?: string }).lead : told.reason)
  const server = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
  check('the coach\'s server sends a dish asked about to the app as an offer, not as its own words',
    /!additionClassification\.imperative && Array\.isArray\(args\.ingredients\)[\s\S]{0,300}reply: "", proposal: \{ kind: "propose_meal_addition", rawArgs: \{ \.\.\.args, as_suggestion: true \} \}/.test(server))
  check('the coach is told never to write a meal\'s grams or calories itself', /HOW MUCH IS THE APP'S TO SAY/.test(server) && /Never write grams, calories or protein for a meal in your own reply/.test(server))
  check('...and that what is on offer is not what was eaten', /WHAT IS ON OFFER IS NOT WHAT WAS EATEN/.test(server))
}

// HIS DEVICE TEST B6 (29 Nov 2026): "how much should I have?" is answered with the app's portion, read off his words.
console.log('\nHow much: his words make it a sized answer')
for (const said of ['how much should I have?', 'how many slices?', 'what portion should I eat', "what's a good portion size"]) check(`"${said}" asks how much`, asksHowMuch(said))
for (const said of ['how much protein is in that?', 'add toast to breakfast', 'put that in my lunch']) check(`"${said}" does not`, !asksHowMuch(said))
{
  const chatSrc = readFileSync('src/components/ChatAssistant.tsx', 'utf8')
  check('the chat flags the dish as a sized answer from his words before building it', /if \(asksHowMuch\(userSaid\)\) result\.proposal\.rawArgs = \{ \.\.\.result\.proposal\.rawArgs, as_suggestion: true \}\s*const addition = buildMealAdditionProposal\(/.test(chatSrc))
  check('...and a sized answer is never replaced by the trade-off question', /const sizedAnswer = [^\n]*propose_meal_addition'[^\n]*as_suggestion === true\s*if \(!sizedAnswer && shouldAsk\(/.test(chatSrc))
}

if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1) }
console.log('\nAll meal-addition checks passed.\n')
