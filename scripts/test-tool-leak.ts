/**
 * A TOOL CALL WRITTEN AS TEXT NEVER REACHES HIM (AI testers, 5 Dec 2026).
 *
 * Asked "why are my squats only 35kg? I normally do 50", the deployed coach's entire reply was a tool call written as
 * words, and the reply door's tidying had already turned the tool name into "an exercise dose". This holds:
 *   1. the detector (chat-gemini/tool-leak.ts) on the verbatim reply, its variants, and every real reply we have
 *      (none of which may be read as a leak);
 *   2. the order at the door: the leak is read BEFORE the words are tidied, and the tidying really would hide it;
 *   3. the wiring: a leaked first leg is retried once with the tools on, then in words, then the floor.
 * What this cannot prove: what the deployed model writes. That is the exam's, after the chat-gemini deploy.
 */
import { readFileSync, readdirSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { toolCallLeak, declaredToolsOf, TOOL_LEAK_FLOOR, type DeclaredTool } from '../supabase/functions/chat-gemini/tool-leak.ts'
import { textLikeACoach } from '../supabase/functions/chat-gemini/text-like-a-coach.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
let ran = 0
const pass = (m: string) => { ran++; console.log(`  ok: ${m}`) }
const fail = (m: string, d?: unknown) => { ran++; failures++; console.log(`  FAIL: ${m}`, d === undefined ? '' : JSON.stringify(d).slice(0, 400)) }

// THE REAL DECLARED TOOLS, read from the coach's source (index.ts is a Deno server and cannot be imported here).
const src = readFileSync(join(ROOT, 'supabase/functions/chat-gemini/index.ts'), 'utf8')
const start = src.indexOf('const toolDeclarations = [')
const end = src.indexOf('\n];\n', start)
const block = start >= 0 && end > start ? src.slice(start, end) : ''
const tools: DeclaredTool[] = []
{
  const re = /^ {4}name: "(\w+)"|^\s+(\w+): \{\s*\n?\s*type: "/gm
  let cur: DeclaredTool | null = null
  for (const m of block.matchAll(re)) {
    if (m[1]) { cur = { name: m[1], params: [] }; tools.push(cur) }
    else if (cur && m[2] && m[2] !== 'items') (cur.params as string[]).push(m[2])
  }
}

console.log('\n[0] the declared tools are read')
if (tools.length >= 40 && tools.some(t => t.name === 'propose_exercise_dose' && t.params.includes('weight_kg') && t.params.includes('origin_verbatim_quote'))) pass(`${tools.length} declared tools, with propose_exercise_dose's arguments`)
else fail('the declared tools could not be read from index.ts', tools.slice(0, 3))
if (declaredToolsOf([{ name: 'a_b', parameters: { properties: { x_y: {}, z: {} } } }, { nope: 1 }])[0]?.params.join() === 'x_y,z') pass('declaredToolsOf reads names and argument names')
else fail('declaredToolsOf misread a declaration', declaredToolsOf([{ name: 'a_b', parameters: { properties: { x_y: {}, z: {} } } }]))

console.log('\n[1] the verbatim leak and its variants are caught')
const VERBATIM_SEEN = 'an exercise dose{day:Thursday,exercise:Barbell Squats,origin verbatim quote:why are my squats only 35kg? I normally do 50,weight kg:50}'
const VERBATIM_MODEL = 'propose_exercise_dose{day:Thursday,exercise:Barbell Squats,origin_verbatim_quote:why are my squats only 35kg? I normally do 50,weight_kg:50}'
const leaks: [string, string][] = [
  ['the reply as he saw it', VERBATIM_SEEN],
  ['the reply as the model wrote it (before tidying)', VERBATIM_MODEL],
  ['JSON with quotes', 'propose_exercise_dose {"day": "Thursday", "exercise": "Barbell Squats", "weight_kg": 50}'],
  ['JSON alone, no tool name', '{"day": "Thursday", "exercise": "Barbell Squats", "weight_kg": 50}'],
  ['a tool name with underscores, Python style', 'print(default_api.propose_exercise_swap(day="Thursday", old_item="Dumbbell Pullover"))'],
  ['a tool name alone in prose', 'I will use propose_injury_adaptation for your knee.'],
  ['a propose name in plain words', 'Calling propose exercise dose now.'],
  ['a non-propose tool name with underscores', 'log_workout_set done'],
  ['arguments only, no braces', 'day:Thursday,exercise:Barbell Squats,weight_kg:50'],
  ['arguments only, kwargs style', 'day="Thursday", exercise="Barbell Squats", weight_kg=50'],
  ['the leak after a sentence', 'Let me bump that for you.\nan exercise dose{day:Thursday,weight kg:50}'],
]
for (const [what, text] of leaks) {
  const why = toolCallLeak(text, tools)
  if (why) pass(`${what} -> ${why}`)
  else fail(`${what} is not caught`, text)
}

console.log('\n[2] ordinary coaching is never read as a leak')
const fine = [
  'Sets: 3, reps: 8-10 at about 35 kg. Add 2.5 kg once all three sets hit 10.',
  'Day: Thursday. Exercise: squats.',
  'You can log water from Nutrition, and log steps on Home.',
  'Your squats are at 35 kg because this is a testing week: the app starts you light and finds your weight from how the sets go.',
  'Want me to set the squats at 50 kg? [QUICK_REPLIES: "Yes, 50 kg" | "Keep 35 kg"]',
  'Weight: 50 kg, reps: 5. Solid set.',
]
for (const text of fine) {
  const why = toolCallLeak(text, tools)
  if (!why) pass(`not a leak: ${text.slice(0, 50)}`)
  else fail(`read as a leak (${why})`, text)
}
// EVERY REAL REPLY WE HOLD: the AI testers' 104 (one is the leak) and the exam's recorded transcripts.
const testers = JSON.parse(readFileSync(join(ROOT, 'scripts/fixtures/ai-tester-replies-2026-12-05.json'), 'utf8')).replies as { case: string; turn: number; reply: string }[]
const examReplies: string[] = readdirSync(join(ROOT, 'coach-exam/transcripts')).filter(f => f.endsWith('.json')).flatMap(f => {
  const t = JSON.parse(readFileSync(join(ROOT, 'coach-exam/transcripts', f), 'utf8'))
  return (t.turns ?? []).map((x: { reply?: string }) => x.reply ?? '').filter((r: string) => r.trim())
})
const testerHits = testers.filter(r => toolCallLeak(r.reply, tools)).map(r => r.case)
if (testers.length >= 100 && testerHits.length === 1 && testerHits[0] === 'coeliac-nut-allergy__why-this-weight') pass(`of ${testers.length} real tester replies, exactly the one leak is caught`)
else fail('the testers\' replies: caught the wrong ones', { n: testers.length, testerHits })
const examHits = examReplies.filter(r => toolCallLeak(r, tools))
if (examReplies.length >= 50 && examHits.length === 0) pass(`none of ${examReplies.length} recorded exam replies is read as a leak`)
else fail('an exam reply is read as a leak', { n: examReplies.length, examHits: examHits.slice(0, 3) })

console.log('\n[3] the order at the door: read before the tidying')
const tidied = textLikeACoach(VERBATIM_MODEL)
if (tidied !== VERBATIM_MODEL && !/propose_exercise_dose/.test(tidied)) pass('the tidying really does turn the tool name into words (so reading after it would be too late for the name)')
else fail('the tidying no longer rewrites the name; this section needs re-thinking', tidied)
const serve = src.slice(src.indexOf('Deno.serve('))
const doorLine = serve.split('\n').find(l => /cleanCoachResponse\(/.test(l)) ?? ''
const handler = /async function handleChatRequest\(req: Request\): Promise<Response> \{\s*return ([^;]+);\s*\}/.exec(src)?.[1] ?? ''
if (/cleanCoachResponse\(\s*await handleChatRequest\(req\)/.test(doorLine) && /^withoutToolLeak\(await answerChatRequest\(req\)\)$/.test(handler)) pass('the door reads the leak on the handler\'s reply (handleChatRequest), before cleanCoachResponse tidies it')
else fail('the door does not read the leak before the tidying', { doorLine: doorLine.trim(), handler })
const door = /async function withoutToolLeak[\s\S]*?\n}\n/.exec(src)?.[0] ?? ''
if (/toolCallLeak\(body\.reply, DECLARED_TOOLS\)/.test(door) && /reply: TOOL_LEAK_FLOOR/.test(door)) pass('the door replaces a leaked reply with the floor, never shows it')
else fail('the door does not replace a leaked reply', door.slice(0, 300))
if (!/\{|\}|_/.test(TOOL_LEAK_FLOOR) && !toolCallLeak(TOOL_LEAK_FLOOR, tools)) pass('the floor is itself plain words')
else fail('the floor looks like a leak', TOOL_LEAK_FLOOR)

console.log('\n[4] the wiring: retried with the tools, then in words')
// 10 Dec 2026: `data` became `let` (a More detail answer that calls a tool is asked again before the parts are read).
const firstLeg = src.slice(src.search(/(?:const|let) data = await response\.json\(\);/), src.indexOf('const functionCallPart = parts.find('))
if (/toolCallLeak\(textOf\(parts\), DECLARED_TOOLS\)/.test(firstLeg) && /callGemini\(\[\.\.\.contents,[^\n]*TOOL_LEAK_RETRY_NUDGE[^\n]*\]\)/.test(firstLeg) && /parts = retryCandidate\.content\.parts/.test(firstLeg)) pass('a leaked first leg is retried once WITH the tools, and a real call replaces it before the checkpoint')
else fail('the first-leg retry is not wired', firstLeg.slice(0, 400))
if (/todayChecks\.push\(\{\s*test: \(t: string\) => toolCallLeak\(t, DECLARED_TOOLS\),\s*nudge: \(\) => TOOL_LEAK_WORDS_NUDGE,\s*floor: TOOL_LEAK_FLOOR/.test(src)) pass('every plain and tool reply passes the leak check (sent back in words, then the floor)')
else fail('the leak check is not among the reply checks')

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.error(`tool-leak: ${failures} check(s) failed`); process.exit(1) }
console.log('tool-leak: all checks passed')
