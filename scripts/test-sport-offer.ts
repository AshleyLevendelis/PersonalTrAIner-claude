// A regular sport said with its days is offered as other training, never only a memory (device test W5, 29 Nov 2026).
import { readFileSync } from 'fs'
import { sportToOffer, sportIsOtherTraining, alreadyNoted } from '../src/lib/sport-offer'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) }
}
const mt = { name: 'Muay Thai', intensity: 0.8, days: ['Tuesday'], movement_demands: [] }

console.log('§1 what is offered')
const a = sportToOffer('I do Muay Thai on Tuesdays and Thursdays', [])
check('1a. "I do Muay Thai on Tuesdays and Thursdays" → Muay Thai, Tue and Thu', a?.name === 'Muay Thai' && a.days.join() === 'Tuesday,Thursday', a)
check('1b. "I play football every Saturday" → Football', sportToOffer('I play football every Saturday', [])?.name === 'Football')
check('1c. a time of day is carried', sportToOffer('I do muay thai tue and thu evenings', [])?.timeOfDay === 'evening')
console.log('§2 what is not')
check('2a. hedged: "I might start boxing on Mondays"', sportToOffer('I might start boxing on Mondays', []) === null)
check('2b. one event: "I\'ve got a football match on Saturday"', sportToOffer("I've got a football match on Saturday", []) === null)
check('2c. one event: "I play football next Saturday"', sportToOffer('I play football next Saturday', []) === null)
check('2d. one occasion: "I\'m doing muay thai this evening"', sportToOffer("I'm doing muay thai this evening", []) === null)
check('2e. no habit in his words: "Muay Thai Tuesday and Thursday"', sportToOffer('Muay Thai Tuesday and Thursday', []) === null)
check('2f. already recorded under that name', sportToOffer('I do Muay Thai on Tuesdays and Thursdays', [mt]) === null)
check('2g. a past habit: "I used to do jiu jitsu on Wednesdays"', sportToOffer('I used to do jiu jitsu on Wednesdays', []) === null)
check('2h. a hedge the setup reader lets through: "I\'ll probably do boxing on Mondays"', sportToOffer("I'll probably do boxing on Mondays", []) === null)
check('2i. one occasion beside a habit verb: "I do boxing on Monday, tonight I mean"', sportToOffer('I do boxing on Monday, tonight I mean', []) === null)
// …and the reader does find a sport in both, so 2h and 2i bind on the checks above rather than on the reader.
check('2j. (the two would be offered without those checks)', !!sportToOffer("I do boxing on Mondays", []) && !!sportToOffer('I do boxing on Monday', []))
console.log('§3 the note it would have been')
check('3a. offered → no note', sportIsOtherTraining('I do Muay Thai on Tuesdays and Thursdays', []))
check('3b. already other training → no note', sportIsOtherTraining('I do Muay Thai on Tuesdays and Thursdays', [mt]))
check('3c. one event stays a note', !sportIsOtherTraining("I've got a football match on Saturday", []))
check('3d. a hedge stays a note, even when recorded', !sportIsOtherTraining('I might stop muay thai on Tuesdays', [mt]))
check('3e. not a sport stays a note', !sportIsOtherTraining('I work night shifts', []))
console.log('§4 a note kept once')
const kept = [{ display_text: 'Works night shifts', raw_phrase: 'I work night shifts' }]
check('4a. same words, other case and stops', alreadyNoted({ displayText: 'works night shifts.', rawPhrase: 'x' }, kept))
check('4b. same quote, different label', alreadyNoted({ displayText: 'Night worker', rawPhrase: 'I work night shifts!' }, kept))
check('4c. a different note is kept', !alreadyNoted({ displayText: 'Has two kids', rawPhrase: 'I have two kids' }, kept))
check('4d. an empty quote never matches an empty stored quote', !alreadyNoted({ displayText: 'New', rawPhrase: '' }, [{ display_text: 'Old', raw_phrase: '' }]))
console.log('§5 the chat calls them')
const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/\/\/.*$/gm, '')
check('5a. the save handler holds an offerable sport, and skips a recorded sport and a repeat', /if \(sportToOffer\(rawPhrase, profile\.concurrent_activities\)\) \{ heldSportNote\.current = \{ rawPhrase, displayText \}; return \{ text: '' \} \}/.test(chat) && /sportIsOtherTraining\(rawPhrase, profile\.concurrent_activities\) \|\| alreadyNoted\(/.test(chat))
check('5a2. ...and the held note is saved after the turn unless the card was made (S4)', /sportCard = await offerFromApp\('propose_concurrent_activity'/.test(chat) && /if \(pendingAction\?\.kind === 'propose_concurrent_activity'\) sportCard = true/.test(chat) && /if \(held && !sportCard && profile\.id && !alreadyNoted\(\{ displayText: held\.displayText, rawPhrase: held\.rawPhrase \}/.test(chat) && /return true\n\s*\} catch \{[^}]*return false \}/.test(chat))
check('5b. the app offers the card from sportToOffer, through the rebuild trial', /sportToOffer\(userText, profile\.concurrent_activities\)[\s\S]{0,600}finishRebuildCard\('propose_concurrent_activity'[\s\S]{0,300}offerFromApp\('propose_concurrent_activity'/.test(chat))
check('5c. an app offer keeps the pre-image Undo needs', /preImage: built\.preImage, diff: built\.diff \}\)/.test(chat))

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.log(`${failures} failed`); process.exit(1) }
console.log('PASS')
