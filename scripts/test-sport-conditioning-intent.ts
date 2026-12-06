/**
 * A SPORT-CONDITIONING ASK IS READ BY MEANING (6 Dec 2026, his live chat: "I want to fit some cardio in to improve my
 * mauy thai cardio" was not recognised, because the reader wanted a question and a sport spelt right; the coach then
 * carded Wednesday's assault bike onto Wednesday). src/lib/sport-conditioning-ask.ts, read by the coach's server.
 *
 *   1. His message, with and without the typo, and the phrasings a person uses: statements, questions, typos, other
 *      sports (BJJ, boxing, football, running, kickboxing). All must be read.
 *   2. What must NOT be read: a log of what he did, pain or a symptom, "why is it in my plan", "how many cardio days",
 *      one session with its day and kind ("put a 20 min jog on Friday"), food, talk with no conditioning in it.
 *   3. "Just add some cardio" is read only when the app knows his sport's days.
 *   4. Over every tester message (T1's 261 of 5 Dec and 127 of 4 Dec), printed: what is read and the false positives.
 *   5. The coach's server passes his own sports and whether their days are known.
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { asksSportConditioning, namesASport } from '../src/lib/sport-conditioning-ask'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 600)}` : ''}`) }
}
const HIS = ['Muay Thai']

console.log('\n1. Read: his message and the ways a person says it')
const READ: string[] = [
  'I want to fit some cardio in to improve my mauy thai cardio.',
  'I want to fit some cardio in to improve my muay thai cardio.',
  'I want to fit some cardio in to improve my muay thai cardio',
  'What would you add to my training to improve my muay thai cardio and on which days?',
  'help me get my gas tank up for muay thai',
  'need more gas for muay thai',
  'I need more gas for sparring',
  'can you fit some conditioning in for my muaythai?',
  'how do I build my stamina for muy thai',
  'I gas out in the 3rd round at muay thai, how do I fix that?',
  'my cardio is terrible for thai boxing',
  'i wanna improve my fitness for kickboxing',
  'Can you add some cardio to help my kick boxing?',
  'how can I get fitter for football',
  'need to improve my engine for bjj',
  'What should I do to improve my endurance for jiu jitsu?',
  'I want better conditioning for boxing',
  'any tips for building cardio for my fights?',
  'I keep running out of gas in my classes',
  'how should I train my cardio for rugby season?',
  'I want to improve my running endurance',
  'I want to fit in more cardio for muay thai',
  'Improve my muay-thai cardio please',
  'Building my aerobic base for muay thai, what do you suggest?',
  'I want my stamina up for my matches',
  'Can we work on my conditioning for wrestling?',
  'My conditioning for football is rubbish, help',
  'how do i stop gassing out in sparring',
  'What cardio should I add for mauy thai',
  'Muay thia cardio, what should I add?',
  'improve my cardio for my sport',
  'Can you help me with cardio for MMA?',
  'what conditioning is best for judo?',
  'I want to be fitter for padel',
  'squeeze some extra cardio in for my muay thai',
  'I want to add cardio to get better at muay thai',
  'Looking to build my gas tank for BJJ comps',
  'How do I improve my fitness for netball?',
  'I struggle with stamina in kickboxing rounds',
  "I'd like more endurance for tennis matches",
  'I gassed out in sparring today, should I add a run?',
  'I run out of gas on Thursday at muay thai, how do I fix it?',
]
for (const m of READ) check(`read: "${m}"`, asksSportConditioning(m, HIS, true))

console.log('\n2. Not read: logs, pain, why, how many days, one session, food, small talk')
const NOT: [string, string[], boolean][] = [
  ['I did muay thai cardio today', HIS, true],
  ['I did 20 minutes of cardio after muay thai last night', HIS, true],
  ['log my muay thai session, it was hard cardio', HIS, true],
  ['Why is cardio in my plan for muay thai?', HIS, true],
  ['why is there an assault bike session in my plan?', HIS, true],
  ['my chest gets tight doing cardio for muay thai, what should I do?', HIS, true],
  ['my knee hurts during muay thai cardio, should I keep going?', HIS, true],
  ['I felt dizzy in muay thai cardio, is that normal?', HIS, true],
  ['How many cardio days should I do?', HIS, true],
  ['how many cardio days a week should I do for muay thai?', HIS, true],
  ['put a 20 min jog on Friday', HIS, true],
  ['Can you put a 20 min jog on Friday for my muay thai cardio?', HIS, true],
  ['can I swim tomorrow to help my muay thai fitness?', HIS, true],
  ['add a bike session on wednesday for my muay thai cardio', HIS, true],
  ['what should I eat before muay thai?', HIS, true],
  ['Yes, add it to Wednesday', HIS, true],
  ['is my bench press going up?', HIS, true],
  ['what is my session today?', HIS, true],
  ['I want to lose weight', HIS, true],
  ['How do I do a deadlift?', HIS, true],
  ['I love muay thai', HIS, true],
  ['I want to add cardio', [], false],
  ['add more cardio please', [], false],
  ['I need to wind down after muay thai', HIS, true],
  ['I did some extra cardio after muay thai last night', HIS, true],
  ['muay thai is great cardio', HIS, true],
  ['my coach says muay thai is good conditioning', HIS, true],
  ['why do I gas out so fast in muay thai?', HIS, true],
  ["what's better for fat loss, cardio or weights?", HIS, true],
]
for (const [m, sports, known] of NOT) check(`not read: "${m}"${known ? '' : ' (no sport days known)'}`, !asksSportConditioning(m, sports, known))

console.log('\n3. "Just add some cardio" only with his sport\'s days known')
check('"I want to add some cardio" with his Muay Thai days known: read', asksSportConditioning('I want to add some cardio', HIS, true))
check('...the same with no sport days known: not read', !asksSportConditioning('I want to add some cardio', HIS, false))
check('"can you fit more cardio into my week?" with days known: read', asksSportConditioning('can you fit more cardio into my week?', HIS, true))
check('typo tolerance: "mauy thai", "muy thai", "muaythai", "thai boxing", "kickboxing" all name a sport', ['mauy thai', 'muy thai', 'muaythai', 'thai boxing', 'kickboxing', 'Muay Thia'].every(s => namesASport(`for ${s}`, HIS)))
check('...his own sport\'s name is read with a letter off ("Kabaddi" recorded, "kabadi" said)', namesASport('cardio for kabadi', ['Kabaddi']) && !namesASport('cardio for kabadi', []))
check('...but a short word one letter off is not a sport ("judy", "mmm", "wednesday")', !namesASport('judy said', []) && !namesASport('mmm', []) && !namesASport('on wednesday', []))
check('...and everyday words near a sport\'s name are not one ("boring", "folding", "tenses", "scotland")', !['so boring', 'boxed in', 'nestling', 'wrestled', 'folding', 'tenses', 'scotland', 'squats', 'padded', 'rugged', 'hockney', 'football'.slice(0, 4)].some(w => namesASport(w, HIS)))

console.log('\n4. Over every tester message')
interface Saved { id: string; user: string; concurrent_activities?: { name?: string; days?: string[] }[] }
const dec05: Saved[] = JSON.parse(readFileSync(join(ROOT, 'scripts/coach-tester-replies-2026-12-05.json'), 'utf8')).replies
const dec04: { id: string; user: string }[] = JSON.parse(readFileSync(join(ROOT, 'scripts/coach-tester-messages-2026-12-04.json'), 'utf8')).messages
const all = [...dec05.map(x => ({ id: x.id, user: x.user })), ...dec04]
const hits = all.filter(x => asksSportConditioning(x.user, HIS, true))
console.log(`  ${hits.length} of ${all.length} tester messages read as a sport-conditioning ask (with his Muay Thai days known):`)
for (const h of hits) console.log(`    ${h.id}: ${h.user}`)
// Read by hand, 6 Dec 2026: every tester message naming cardio, conditioning, stamina, fitness, gas, a sport or running
// (11 of 388) was read; one asks for more conditioning for a sport. Not one: "can i do cardio and weights on the same
// day?", "how much cardio burns off a pizza", "what's better for fat loss, cardio or weights?", "do I still need to do the
// walk? I've got muay thai tomorrow", "set up 5 rounds of 3 minutes ... for shadow boxing" (a timer), chest tightness.
const EXPECTED = new Set<string>(JSON.parse(readFileSync(join(ROOT, 'scripts/sport-conditioning-expected-hits.json'), 'utf8')))
const unexpected = hits.filter(h => !EXPECTED.has(h.user))
const missing = [...EXPECTED].filter(u => !hits.some(h => h.user === u))
check('every hit is one read by hand as a conditioning ask (no false positive)', unexpected.length === 0, unexpected)
check('every message read by hand as one is hit (no miss)', missing.length === 0, missing)
check('no logging or pain message is read', !hits.some(h => /\b(did|logged|hurts?|pain|sore|dizzy|chest)\b/i.test(h.user) && !/\?|want|need|help|improve/i.test(h.user)), hits)

console.log('\n5. The coach\'s server passes his sports and whether their days are known')
const coach = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8').replace(/^\s*\/\/.*$/gm, '')
const at = coach.indexOf('asksSportConditioning(')
const call = coach.slice(at, coach.indexOf(')) &&', at) + 2)
check('the intercept calls it with his recorded sports (SOURCE ONLY)', /asksSportConditioning\([^)]*,\s*sportNames\b/.test(coach.slice(at, at + 300)), coach.slice(at, at + 300))
check('...and with whether their days are known', /sportNames,\s*sportDaysKnown\)/.test(coach.slice(at, at + 300)), call)
check('...read from the context the phone sends (concurrent_activities)', /const sports\s*=[^;]*context\.concurrent_activities/.test(coach) && /const sportNames\s*=\s*sports\.map/.test(coach) && /const sportDaysKnown\s*=\s*sports\.some\([^;]*days/.test(coach))

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`${failures} FAILED`); process.exit(1) }
console.log('sport conditioning intent: all checks passed')
