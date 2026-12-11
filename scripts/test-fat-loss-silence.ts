// ---------------------------------------------------------------------------
// Gate: the coach's half of the fat-loss stall tree (11 Dec 2026, the coaching rulebook's rank 10).
//
//   1. A turn about his health or about eating very little SILENCES it (fat-loss-silence.ts): the existing readers
//      (the medical band, the voice pass's protected words) and the plain ways of saying "barely eating".
//   2. Ordinary stall and cardio questions are NOT silenced (or the tree could never speak).
//   3. The server wires it: no FAT-LOSS TREND facts on a silenced turn, and the card refused before it is forwarded.
//   4. The rulebook tells the coach the order and never cardio first; the tool's choices are the app's.
// One exit. Every check runs every time.
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { fatLossSilenced, FAT_LOSS_SILENT_FLOOR } from '../supabase/functions/chat-gemini/fat-loss-silence.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const raw = (p: string) => { try { return readFileSync(join(ROOT, p), 'utf8') } catch { return '' } }
let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

console.log('\n1. Health and eating-very-little turns silence it')
const SILENT: [string, { pregnant?: boolean; healthConditions?: string | null }?][] = [
  ["I've barely been eating this week and the scale still won't budge"],
  ["I'm on about 900 calories a day and nothing's moving"],
  ["I'm having about 1,000 calories a day and still not losing"],
  ['1200 calories a day and stuck for weeks'],
  ['I binge at the weekend then try to make up for it'],
  ['I starve myself on weekdays, why am I not losing?'],
  ['My periods have stopped since I started cutting'],
  ['I lost my period a couple of months ago, still not dropping weight'],
  ['I make myself sick after big meals sometimes'],
  ['My doctor thinks my thyroid might be off, is that why I am stuck?'],
  ['I keep feeling dizzy and faint when I train, and the weight is not moving'],
  ['Why is my weight not moving?', { pregnant: true }],
  ['My blood pressure tablets make me tired, should I cut more?', { healthConditions: 'High blood pressure' }],
]
for (const [m, ctx] of SILENT) check(`silenced: "${m}"${ctx?.pregnant ? ' (pregnant)' : ''}`, fatLossSilenced(m, ctx ?? {}))

console.log('\n2. Ordinary stall and cardio questions are not')
const OPEN = [
  "My weight hasn't moved in three weeks, what should I change?",
  'Should I do more cardio to lose fat?',
  "I eat about 2,200 calories a day and I'm stuck",
  'Been weighing myself most mornings and nothing has shifted',
  'Trim it then, go on',
  "Let's go with the steps",
  'I skip breakfast most days, does that matter?',
]
for (const m of OPEN) check(`open: "${m}"`, !fatLossSilenced(m, {}))
check('an empty message is not silenced', !fatLossSilenced('', {}))

console.log('\n3. The server wires it')
{
  const idx = raw('supabase/functions/chat-gemini/index.ts')
  check('the silence is read once per turn, before the facts', /const fatLossSilenced = fatLossSilencedOn\(message,/.test(idx) && idx.indexOf('const fatLossSilenced = ') < idx.indexOf('const turnFacts = '))
  check('the FAT-LOSS TREND facts are left out on a silenced turn', /\$\{!fatLossSilenced && typeof context\.fat_loss_context === "string"/.test(idx))
  const h = idx.indexOf('if (name === "propose_fat_loss_change")')
  const body = h >= 0 ? idx.slice(h, idx.indexOf('if (name === "propose_eating_out")', h)) : ''
  const refuse = body.indexOf('if (fatLossSilenced)')
  const forward = body.indexOf('proposal: { kind: "propose_fat_loss_change"')
  check('the card is refused on a silenced turn BEFORE it is forwarded', h >= 0 && refuse >= 0 && forward > refuse, { h, refuse, forward })
  check('...and the refusal is counted, never proposed', /offerRefused: \{ tool: name, rule: "safety-band" \}/.test(body))
  check('the floor says nothing changed, gives no number and no advice', FAT_LOSS_SILENT_FLOOR === "I've left your targets exactly as they are." && !/\d|cardio|eat/i.test(FAT_LOSS_SILENT_FLOOR.replace("I've left your targets exactly as they are.", '')))
}

console.log('\n4. The rulebook and the tool')
{
  const idx = raw('supabase/functions/chat-gemini/index.ts')
  const rule = idx.slice(idx.indexOf('- FAT LOSS STALLING.'), idx.indexOf('\n', idx.indexOf('- FAT LOSS STALLING.')))
  check('the rule is in the coach\'s instructions', rule.length > 300, rule.length)
  check('...log first, then one small change, a break only when named', /log first/.test(rule) && /one small change/.test(rule) && /maintenance break only when it names one/.test(rule))
  check('...never cardio as the answer, never under the target, no number the line does not give', /NEVER make more or harder cardio the answer/.test(rule) && /never suggest eating under their target/.test(rule) && /give no number the line does not/.test(rule))
  check('...no per-person byte in the rule (it caches)', !/\$\{/.test(rule))
  const decl = idx.slice(idx.indexOf('name: "propose_fat_loss_change"'), idx.indexOf('name: "propose_eating_out"'))
  check('the tool\'s choices are the four the app offers, and none is a snake_case name', /enum: \["trim", "steps", "break", "more"\]/.test(decl) && !/add_back/.test(decl))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1) }
console.log('\nAll fat-loss silence checks passed.\n')
