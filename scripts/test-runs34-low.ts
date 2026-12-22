/**
 * Gate: the small things from runs 3-4 of the live-app test (10 Oct 2026, LOW).
 *
 * Each is a sentence or a label that was untrue or unreadable on a real phone:
 *   - the swap and add sheets said "tier2 compound" and "catalog";
 *   - a finished round still said "A round is running" on Tools;
 *   - Profile said "nothing is capped" under a filled-in 24 kg dumbbell, and a
 *     number typed in later never cleared the "not sure";
 *   - a meal method read "flakingly combine".
 * The evening food line and the finished-session bar have their own homes
 * (test:nutrition-layout and verify:finish-check).
 */
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
// Comments out, so a note explaining a removal cannot satisfy the removal.
const code = (p: string) => read(p).replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

// ---------------------------------------------------------------------------
console.log('\n1. The swap and add sheets speak in words, never catalogue tags')
// ---------------------------------------------------------------------------
{
  // RE-ANCHORED 22 Dec 2026 (ui-core-11): the sheets no longer show a kind at all ("compound" on every row said nothing),
  // so the property is that no catalogue value reaches either of them, raw or reworded.
  for (const f of ['src/components/exercise/SwapDialog.tsx', 'src/components/exercise/AddExerciseSheet.tsx']) {
    const c = code(f)
    check(`${f.split('/').pop()} prints no catalogue tag (kind, movement pattern, joint stress)`, !/\{[^{}]*\.(?:mechanics_tier|movement_pattern|joint_stress)(?:\.replace\([^)]*\))?\s*\}/.test(c) && !/<Badge[^>]*>\s*\{?[^<]*(?:mechanics_tier|movement_pattern|joint_stress)/.test(c))
  }
  const swap = code('src/components/exercise/SwapDialog.tsx')
  check('the swap sheet never says "catalog" to the person', !/catalog\b/i.test(swap.replace(/searchExerciseCatalogByWords|catalogEntry\w*/g, '')))
}

// ---------------------------------------------------------------------------
console.log('\n2. A finished round does not say it is running')
// ---------------------------------------------------------------------------
{
  const tools = code('src/components/ToolsTab.tsx')
  // RE-ANCHORED 31 Oct 2026 (Tools 2a): the "Timers" row and its subtitle are
  // gone — the running round IS the timers card now, and the line under it
  // says why the stopwatch and lap are not offered. The property is the same:
  // the line asks whether the round is complete, and the finished wording says
  // finished rather than describing a round still under way.
  const m = /note=\{timers\.isRoundComplete \? '([^']*)' : '([^']*)'\}/.exec(tools)
  const [done, running] = [m?.[1] ?? '', m?.[2] ?? '']
  check('the running-round line asks whether the round is complete',
    /finished/i.test(done) && !/running|ends|under way/i.test(done) && /ends|running/i.test(running) && done !== running, { done, running })
}

// ---------------------------------------------------------------------------
console.log('\n3. "Nothing is capped" only when nothing is')
// ---------------------------------------------------------------------------
{
  const profile = code('src/components/ProfileScreen.tsx')
  const cond = /\{([^{}]*)&& \(\s*<p[^>]*data-testid="ceilings-declined"/.exec(profile)?.[1] ?? ''
  check('the note is found (sanity check on the next one)', cond.includes('load_ceilings_declined'), cond)
  for (const col of ['max_dumbbell_kg', 'max_single_implement_kg', 'max_improvised_kg']) {
    check(`...and it is hidden once ${col} holds a number`, new RegExp(`profile\\.${col} == null`).test(cond), cond)
  }
  const prompt = code('src/lib/load-ceiling-prompt.ts')
  const save = /export async function saveStatedCeiling[\s\S]*?\n\}/.exec(prompt)?.[0] ?? ''
  check('a number stated later clears "not sure" in the same write', /\.update\(\{[^}]*\[LOAD_CEILING_COLUMN\[kind\]\]: kg[^}]*load_ceilings_declined: false[^}]*\}\)/.test(save), save.slice(0, 400))
}

// ---------------------------------------------------------------------------
console.log('\n4. A method is written in plain cooking English')
// ---------------------------------------------------------------------------
{
  const gen = read('supabase/functions/generate-meals/index.ts')
  const rule6 = /\n6\. "prep" is the COOKING METHOD[^\n]*/.exec(gen)?.[0] ?? ''
  check('rule 6 asks for plain, everyday cooking English', /plain, everyday cooking English/.test(rule6), rule6.slice(-200))
  check('...and names the word the tester saw as the thing not to do', /never an invented or unusual word \("flakingly combine"\)/.test(rule6))
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`${failures} runs34-low check(s) FAILED\n`); process.exit(1) }
console.log('All runs34-low checks passed.\n')
