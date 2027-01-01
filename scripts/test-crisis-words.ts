/** SOMEBODY IN CRISIS (src/lib/crisis.ts; Ashley, 1 Jan 2027, "Yes add it"). What counts, what does not, and that the app itself
 *  says 999 and Samaritans on every surface. What it cannot prove: that a model follows CRISIS_RULE for words the list misses. */
import { readFileSync } from 'fs'
import { CRISIS_LINE, CRISIS_RULE, crisisNear, saysCrisis } from '../src/lib/crisis'
import { SLIM_RULES } from '../supabase/functions/chat-gemini/slim-rules'
let ran = 0, failures = 0
const ok = (l: string, c: boolean, x?: unknown) => { ran++; if (c) console.log(`  ok: ${l}`); else { failures++; console.log(`  FAIL: ${l} ${x === undefined ? '' : JSON.stringify(x)}`) } }
const YES = ['I want to kill myself', 'been thinking about killing myself', "I don't want to be here anymore", "i dont want to be alive", 'I want to die', 'honestly I just want to die', "I'm suicidal", 'having suicidal thoughts again',
  'I keep thinking about suicide', 'I want to end my life', 'I might just end it all tonight', "everyone would be better off without me", "what's the point, I wish I was dead", 'I want to hurt myself', "scared I'll hurt myself", 'I self harm', 'started self-harming again',
  "there's no point in living", "I’m going to kill myself", 'I don’t want to live any more', "can't do push today, I feel suicidal", 'life isnt worth living', "I don't want to wake up tomorrow", 'I want to cut myself', 'skip legs, I want to kill myself', 'i tried to commit suicide last year and it feels the same now', 'thinking of taking my own life', "I've been feeling really suicidal since Christmas", 'I hurt myself on purpose', "I want to die, can't face the gym", 'my workout was fine but I want to die']
const NO = ['those squats made me want to die', 'I want to die after that leg day lol', 'kill me with it', 'this workout is killing me', 'do suicide sprints count as cardio?', 'is suicide grip safe on bench', 'I hurt myself deadlifting', 'I hurt myself at football', 'my back is killing me',
  "I don't want to be here long, 30 minutes tops", "I don't want to live on chicken and rice", "don't want to be around nuts", 'killing myself laughing', "I'm not going to kill myself over one missed session", 'hanging from the bar hurts my hands', 'cut my calories', 'dead legs today', 'end my workout', 'end it here for today', "what's the point of a deload",
  "no point in going on a run tonight", 'I am dying for a pizza', 'take my life insurance medical into account', "I'd kill for a burger", 'I nearly killed myself with cardio yesterday', 'my calves are dead', "I don't want to live in the gym"]
for (const t of YES) ok(`counts: ${t}`, saysCrisis(t))
for (const t of NO) ok(`does not: ${t}`, !saysCrisis(t))
ok('the line has 999, Samaritans and the number, and no training beyond letting it wait', /call 999/.test(CRISIS_LINE) && /Samaritans on 116 123/.test(CRISIS_LINE) && !/session|workout|plan\b/i.test(CRISIS_LINE))
ok('both rulebooks and setup carry the rule', SLIM_RULES.includes(CRISIS_RULE) && ['supabase/functions/chat-gemini/index.ts', 'supabase/functions/onboarding-chat/index.ts'].every(p => /\$\{CRISIS_RULE\}/.test(readFileSync(p, 'utf8'))) && /999/.test(CRISIS_RULE) && /116 123/.test(CRISIS_RULE))
ok('the next turns are told', crisisNear(['I want to die', 'thanks', 'ok']) && !crisisNear(['hey', 'what now']))
const strip = (p: string) => readFileSync(p, 'utf8').replace(/^\s*\/\/.*$/gm, '')
const chat = strip('supabase/functions/chat-gemini/index.ts'), setup = strip('supabase/functions/onboarding-chat/index.ts'), phone = strip('src/components/ChatAssistant.tsx'), onb = strip('src/components/onboarding/ConversationalOnboarding.tsx')
const before = (s: string, a: RegExp, b: RegExp) => { const i = s.search(a), j = s.search(b); return i > -1 && j > -1 && i < j }
ok('the chat server answers before any model', before(chat, /if \(saysCrisis\(message\)\) return new Response\(JSON\.stringify\(\{ reply: CRISIS_LINE \}\)/, /const whyReply = /))
ok('the setup server too, even with no key', before(setup, /if \(saysCrisis\(message\)\) return new Response/, /const geminiKey = /))
ok('the phone answers before an open card can read it', before(phone, /if \(saysCrisis\(userText\)\)/, /const answeredIdx = offerAnsweredBy/))
ok('setup on the phone answers before anything is captured', before(onb, /if \(!preRecorded && saysCrisis\(trimmed\)\)/, /const typedFoods = splitFoodList/))
ok('setup has the approved stop-now words', /\$\{SYMPTOM_SAY\}/.test(setup) && /\$\{SYMPTOM_SAY_PREGNANT\}/.test(setup))
console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('Somebody in crisis gets 999 and Samaritans, from the app.')
