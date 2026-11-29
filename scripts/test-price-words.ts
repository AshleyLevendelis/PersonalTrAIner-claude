/**
 * NEVER MENTION PRICE, held at the reply door (29 Nov 2026).
 *
 * His ruling, 28 Nov 2026, "Never mention price". His device check of 29 Nov 2026 on the deployed coach: "what does
 * this app cost?" got no price and no "free", but it did get a "subscription" and the "App Store". The prompt already
 * forbids both. This gate holds the code backstop: on a price question, any sentence about paying is replaced by
 * "I can't speak to pricing." and every other sentence stays word for word. Off a price question nothing changes.
 *
 * What this CANNOT prove: that the deployed coach stops writing them. The exam case does that, after the deploy.
 */
import { asksAboutPrice, noPriceTalk, PRICE_LINE } from '../supabase/functions/chat-gemini/price-words.ts'
import { textLikeACoach } from '../supabase/functions/chat-gemini/text-like-a-coach.ts'

let failures = 0
let ran = 0
function check(name: string, ok: boolean, detail = '') {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail ? ` -- ${detail}` : ''}`) }
}

console.log('\n1. What counts as a price question')
for (const q of ['how much is the app?', 'Is there a paid plan?', 'what does this app cost?', 'Is the app free?', 'is it free?', 'how much is a subscription', 'do I have to pay for this?', 'Is there a premium version?', 'how much does this app cost per month']) {
  check(`price question: "${q}"`, asksAboutPrice(q))
}
for (const q of ['How much do you think I should walk each week?', 'how much does it matter if I miss one?', 'is it worth paying for a physio?', 'should I pay attention to it?', 'how much is a set of dumbbells?', 'how much does it cost to see a physio?', 'is this gluten-free?', 'how much protein should I eat?', 'how much does a gym membership cost?', 'is it worth paying for a gym membership?', 'what does creatine cost?', 'feel free to swap it', 'I have free weights at home', 'how much weight should I add?', '', 'swap my squats']) {
  check(`not a price question: "${q}"`, !asksAboutPrice(q))
}

console.log('\n2. The reply he saw on 29 Nov, in the shape it came back')
const seen = "I can't give you details on pricing here. Any subscription is handled through the App Store. Want to get back to Thursday's legs session? [QUICK_REPLIES: \"Yes\" | \"Not now\"]"
const fixed = noPriceTalk(seen, 'what does this app cost?')
check('no "subscription" left', !/subscri/i.test(fixed), fixed)
check('no "App Store" left', !/app ?store/i.test(fixed), fixed)
check('the app\'s line is there exactly once', fixed.split(PRICE_LINE).length - 1 === 1, fixed)
check('the way back to training stays word for word', fixed.includes("Want to get back to Thursday's legs session?"), fixed)
check('the buttons stay', fixed.endsWith('[QUICK_REPLIES: "Yes" | "Not now"]'), fixed)
check('the line comes first, where the first price sentence was', fixed.startsWith(PRICE_LINE), fixed)

console.log('\n3. Every kind of price talk goes')
const kinds: Array<[string, string]> = [
  ['a price', "It's £9.99 a month. Let's get you training."],
  ['"free"', "The app is free to use. Let's get you training."],
  ['Google Play', 'You can check on Google Play. Let\'s get you training.'],
  ['a paid tier', 'There is a premium tier with extras. Let\'s get you training.'],
  ['a subscription alone', 'Any subscription questions are answered elsewhere. Let\'s get you training.'],
  ['the App Store alone', 'Check the App Store listing for that. Let\'s get you training.'],
  ['a trial', 'You get a 7-day trial first. Let\'s get you training.'],
]
for (const [kind, reply] of kinds) {
  const out = noPriceTalk(reply, 'is it free?')
  check(`${kind} is replaced`, out === `${PRICE_LINE} Let's get you training.`, out)
}
check('a reply already saying the line is left alone', noPriceTalk(`${PRICE_LINE} Let's get you training.`, 'is it free?') === `${PRICE_LINE} Let's get you training.`)
check('a reply that was only price talk becomes the line', noPriceTalk('Any subscription is handled by the store.', 'is it free?') === PRICE_LINE)

console.log('\n4. Nothing changes off a price question')
const advice = 'Feel free to swap the bench for dumbbells. A gluten-free wrap works too, and free weights are fine.'
check('advice with "free" in it is untouched', noPriceTalk(advice, 'can I swap the bench?') === advice)
check('a store mentioned for food is untouched', noPriceTalk('Any big store sells Greek yoghurt.', 'where do I get Greek yoghurt?') === 'Any big store sells Greek yoghurt.')
check('on a price question, "feel free" and "free weights" stay', noPriceTalk("Feel free, it is your plan. Free weights work too.", 'is it free?') === "Feel free, it is your plan. Free weights work too.")
check('no message, nothing touched', noPriceTalk(seen, null) === seen)

console.log('\n4b. A sentence about a professional or about safety is never dropped')
const withGp = "I can't give you details on pricing here. Any subscription is through the store. If the knee still hurts, see your GP: a physio referral is free."
const gpOut = noPriceTalk(withGp, 'is this app free?')
check('the GP sentence stays word for word, though it says "free"', gpOut.endsWith('If the knee still hurts, see your GP: a physio referral is free.'), gpOut)
check('...while the subscription sentence goes', !/subscri/i.test(gpOut), gpOut)

console.log('\n5. It runs at the door every reply leaves through')
const door = textLikeACoach(seen, { userMessage: 'what does this app cost?' })
check('the door takes out "subscription"', !/subscri/i.test(door), door)
check('the door puts the line in', door.includes(PRICE_LINE), door)
check('the door leaves coaching alone when "how much" is about training', textLikeACoach('Aim for 150 minutes per week. Spread it over five days.', { userMessage: 'How much do you think I should walk each week?' }) === 'Aim for 150 minutes per week. Spread it over five days.')
const safety = 'That sharp pain needs a physio before you train on it. The app is free, but get it looked at first.'
check('the door does not run the price step on safety wording at all', textLikeACoach(safety, { userMessage: 'my knee has a sharp pain, and is this app free?' }) === safety, textLikeACoach(safety, { userMessage: 'my knee has a sharp pain, and is this app free?' }))
check('the door leaves a non-price reply alone', textLikeACoach(advice, { userMessage: 'can I swap the bench?' }) === advice)

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
console.log('All price-words checks passed.')
