/**
 * THE CARDIO CARD AND THE TYPED YES (6 Dec 2026, his live chat). "I want to fit some cardio in to improve my mauy thai
 * cardio" got a card putting Wednesday's assault bike rounds on Wednesday, "replacing" itself, with a reason that left
 * out his classes; "Yes, add it to Wednesday" then got a second "Want me to put...?" card beside a "Scheduled" receipt.
 *
 *   1. The same session on the same day is never offered (src/lib/cardio-card-checks.ts): "already on your plan", and
 *      with a sport the app's conditioning week instead. A different dose he asked for is a CHANGE, said as one.
 *   2. A hard session next to one of his classes says so (advise, then allow).
 *   3. A typed yes that only restates the open card ("Yes, add it to Wednesday") is that card's Apply; a yes that
 *      names another day or changes something is the coach's (src/lib/confirmation-reply.ts).
 *   4. Wiring in the chat (SOURCE ONLY: the chat is not driven here): the refusal comes before any card is built; a
 *      sport-conditioning ask never becomes one carded session; one offer is one card on screen; a typed yes under the
 *      conditioning answer is its own card; a bare yes answers the newest offer.
 */
import { offerAnsweredBy } from '../src/lib/chat-reply'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { activityKey, alreadyPlannedLine, hardNextToClass, sameSessionOnDay } from '../src/lib/cardio-card-checks'
import { classifyConfirmationReply } from '../src/lib/confirmation-reply'
import { withoutOfferWords } from '../src/lib/offer-text'
import type { ConcurrentActivity } from '../src/lib/types'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 500)}` : ''}`) }
}
const MT = [{ name: 'Muay Thai', intensity: 0.85, days: ['Tuesday', 'Thursday'], movement_demands: ['striking'] }] as unknown as ConcurrentActivity[]

console.log('\n1. The same session on the same day')
{
  const bike = { activity: 'Assault Bike Rounds', duration: 16, targetRpe: 8 }
  check('"Assault Bike Rounds" on a day holding "Assault Bike Rounds" is the same session', sameSessionOnDay(bike, 'Assault Bike Rounds', 'I want to fit some cardio in to improve my mauy thai cardio.').same === true)
  check('...whatever it is called ("assault bike", "Assault bike intervals")', sameSessionOnDay(bike, 'assault bike', 'yes').same && sameSessionOnDay(bike, 'Assault bike intervals', 'yes').same)
  check('...and it is not a change when his words ask for none', JSON.stringify(sameSessionOnDay(bike, 'Assault Bike Rounds', 'Yes, add it to Wednesday')) === JSON.stringify({ same: true, change: false }))
  check('a different dose he asked for is a change ("make it 30 minutes", "harder")', ['make it 30 minutes', 'can Wednesday be longer', 'harder please'].every(w => JSON.stringify(sameSessionOnDay(bike, 'Assault Bike', w)) === JSON.stringify({ same: true, change: true })))
  check('a different activity on that day is not the same session (a row, a run)', !sameSessionOnDay(bike, 'Row', 'yes').same && !sameSessionOnDay(bike, 'Easy run', 'yes').same)
  check('a rest day holds nothing to repeat', !sameSessionOnDay(null, 'Assault Bike Rounds', 'yes').same && !sameSessionOnDay(undefined, 'Run', 'yes').same)
  check('the key keeps what the activity is and drops what it is shaped like', activityKey('Assault Bike Rounds') === 'assault bike' && activityKey('Easy run') === 'run' && activityKey('Rower session') === 'rower')
  check('the line says it is already there and nothing is added', alreadyPlannedLine('Wednesday', 'Assault Bike Rounds · 16 min · Hard') === 'Wednesday already has Assault Bike Rounds · 16 min · Hard on your plan, so there\'s nothing to add.')
}

console.log('\n2. A hard session next to a class says so')
{
  check('hard on Wednesday, Muay Thai on Thursday: the class next day is named', /Muay Thai is the next day \(Thursday\)/.test(hardNextToClass('Wednesday', 8, MT) ?? ''), hardNextToClass('Wednesday', 8, MT))
  check('hard on Friday, Muay Thai on Thursday: the class the day before is named', /Muay Thai is the day before \(Thursday\)/.test(hardNextToClass('Friday', 8, MT) ?? ''))
  check('hard on a class day: a second hard session that day', /second hard session that day/.test(hardNextToClass('Tuesday', 7, MT) ?? ''))
  check('effort 7 is hard (the line binds at 7, not 8)', hardNextToClass('Wednesday', 7, MT) !== null && hardNextToClass('Wednesday', 6, MT) === null)
  check('an easy session next to a class says nothing', hardNextToClass('Wednesday', 4, MT) === null)
  check('hard on Saturday, away from his classes: nothing', hardNextToClass('Saturday', 8, MT) === null)
  check('a Sunday class is next to Monday (the week wraps)', /next day \(Sunday\)/.test(hardNextToClass('Saturday', 8, [{ name: 'Football', intensity: 0.85, days: ['Sunday'], movement_demands: ['running'] }] as unknown as ConcurrentActivity[]) ?? '') && /day before \(Sunday\)/.test(hardNextToClass('Monday', 8, [{ name: 'Football', intensity: 0.85, days: ['Sunday'], movement_demands: ['running'] }] as unknown as ConcurrentActivity[]) ?? ''))
  const mondayClass = [{ name: 'BJJ', intensity: 0.85, days: ['Monday', 'Wednesday'], movement_demands: ['grappling'] }] as unknown as ConcurrentActivity[]
  check('hard on Sunday, a class on Monday: the next day wraps into the new week', /BJJ is the next day \(Monday\)/.test(hardNextToClass('Sunday', 8, mondayClass) ?? ''), hardNextToClass('Sunday', 8, mondayClass))
  check('a light hobby once a week is not a class to warn about', hardNextToClass('Wednesday', 8, [{ name: 'Yoga', intensity: 0.3, days: ['Thursday'], movement_demands: [] }] as unknown as ConcurrentActivity[]) === null)
  check('no sport: nothing', hardNextToClass('Wednesday', 9, []) === null && hardNextToClass('Wednesday', 9, null) === null)
}

console.log('\n3. A typed yes that restates the card is the card\'s Apply')
{
  const card = "Want me to put Assault Bike Rounds · 16 min · Hard on Wednesday?\nWednesday Assault Bike Rounds · 16 min · Hard"
  check('"Yes, add it to Wednesday" under a Wednesday card confirms it', classifyConfirmationReply('Yes, add it to Wednesday', card) === 'confirm')
  check('...and so do "yeah put it in please", "ok add it to my plan", "yes thanks"', ['yeah put it in please', 'ok add it to my plan', 'yes thanks', 'Yes, add it'].every(t => classifyConfirmationReply(t, card) === 'confirm'))
  check('a day the card does not name is the coach\'s ("Yes, add it to Friday")', classifyConfirmationReply('Yes, add it to Friday', card) === 'ambiguous')
  check('...and with no card words, a day is never assumed', classifyConfirmationReply('Yes, add it to Wednesday') === 'ambiguous')
  check('a yes that changes something is the coach\'s', ['Yes but make it 30 minutes', 'yes, on the rower instead', 'yes and add a run on Friday'].every(t => classifyConfirmationReply(t, card) === 'ambiguous'))
  check('thanks without a yes is never a tap ("perfect, thank you", "great thanks")', ['perfect, thank you', 'great thanks', 'nice one'].every(t => classifyConfirmationReply(t, card) === 'ambiguous'))
  check('the old whole-message answers are unchanged', ['Yes', 'yeah', 'ok.', 'do it'].every(t => classifyConfirmationReply(t, card) === 'confirm') && ['No', 'not now'].every(t => classifyConfirmationReply(t, card) === 'decline'))
  check('a long reply stays the coach\'s', classifyConfirmationReply('yes add it to the plan and to the plan and to my plan please thanks', card) === 'ambiguous')
}

console.log('\n4. Wiring in the chat (SOURCE ONLY)')
{
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const chat = strip(readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8'))
  const build = chat.slice(chat.indexOf('const buildCardioSessionProposal = '), chat.indexOf('const buildConditioningWeekProposal = '))
  const sameAt = build.indexOf('sameSessionOnDay(day.plannedActivity, activity, userSaid)')
  const returnAt = build.indexOf('scopeKey: `${profile.id}:propose_cardio_session:${day.day}')
  check('the card builder refuses the same session before it builds a card', sameAt > 0 && returnAt > sameAt && /if \(same\.same && !same\.change\) \{[\s\S]{0,400}return \{ refusal:/.test(build))
  check('...offering the app\'s conditioning week when he has a sport', /hasSport \? `\$\{there\}\\n\\n\$\{conditioningTurn\(profile, weekShapeFrom\(week\)\)\}` : there/.test(build))
  check('...and a change says it changes the session already there', /same\.same \? `This changes the \$\{day\.focus\.toLowerCase\(\)\} already on/.test(build))
  check('...and a hard session next to a class carries its line', /hardNextToClass\(day\.day, targetRpe, profile\.concurrent_activities\)/.test(build))
  const branchAt = chat.indexOf("result.proposal.kind === 'propose_cardio_session' && result.proposal.rawArgs && sportConditioningAsk(userSaid)")
  const plainAt = chat.indexOf("result.proposal.kind === 'propose_cardio_session' && result.proposal.rawArgs) {")
  check('a sport-conditioning ask is answered with the week, never one carded session (before the card branch)', branchAt > 0 && plainAt > branchAt && /refusal = conditioningTurn\(profile, weekShapeFrom/.test(chat.slice(branchAt, plainAt)))
  check('...read with his own sports and whether their days are known', /asksSportConditioning\(said \?\? '', sports\.map\(a => a\.name \?\? ''\)\.filter\(Boolean\), sports\.some\(a => \(a\.days \?\? \[\]\)\.length > 0\)\)/.test(chat))
  const created = chat.indexOf('const pendingAction: ChatPendingActionView = { id: row.id, kind: row.kind, status: row.status')
  check('one offer is one card: an older message holding the same row loses its buttons and its question', created > 0 && /setMessages\(prev => prev\.map\(m => m\.pendingAction\?\.id === row\.id \? \{ \.\.\.m, pendingAction: undefined, shownContent: withoutOfferWords\(/.test(chat.slice(created, created + 800)))
  check('a typed yes is read against the open card\'s own words', /classifyConfirmationReply\(userText, open\.pendingAction \?/.test(chat))
  check('a typed yes under the conditioning answer builds its card', /classifyConfirmationReply\(userText, lastCoach\.content\) === 'confirm'/.test(chat) && /lastChips\.some\(isConditioningAdd\)/.test(chat))
  check('a bare yes answers the newest offer, never an older card above the conditioning answer', offerAnsweredBy([{ role: 'assistant', content: 'Want me to?', pendingAction: { status: 'pending' } }, { role: 'assistant', content: 'A week of conditioning.' }], null) === -1)
  const coach = strip(readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8'))
  check('the coach is told its card\'s reason counts his classes', /the reason counts their classes as well as their lifts/.test(coach))
}

console.log('\n5. An applied card stops asking')
{
  const offer = 'Want me to put Bike · 20 min · Easy on Thursday?'
  check('a bubble that was only the question is empty once applied', withoutOfferWords(offer, offer) === '')
  check('...an answer written above the offer stays', withoutOfferWords(`Yes, an easy spin helps.\n\n${offer}`, offer) === 'Yes, an easy spin helps.')
  check('...words that do not end with the offer are left whole', withoutOfferWords('Done, that is on Thursday now.', offer) === 'Done, that is on Thursday now.')
  check('...and no offer words means nothing is taken', withoutOfferWords(offer, '') === offer)
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  const chat = strip(readFileSync(join(ROOT, 'src/components/ChatAssistant.tsx'), 'utf8'))
  check('an applied card\'s bubble shows its words without the question (SOURCE ONLY)', /status !== 'failed' && m\.pendingAction \? \{ shownContent: withoutOfferWords\(m\.content, describeProposalClientSide\(m\.pendingAction\)\) \}/.test(chat))
  check('...the bubble draws shownContent first, content for the coach', /text=\{linkifyBareUrls\(stripStreamingTags\([^}]*msg\.shownContent \?\? msg\.content/.test(chat) && /!!\(m\.shownContent \?\? m\.content\)/.test(chat))
  check('...and a coach turn left with nothing is not drawn (no empty header)', /row\.items\.every\(\(\{ message: m \}\) => m\.shownContent === '' && !m\.pendingAction && !m\.receipt/.test(chat))
}

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
console.log('cardio card checks: all checks passed')
