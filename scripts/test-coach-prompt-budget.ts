// THE COACH'S TOKENS STAY WHERE HIS RULING PUT THEM (Builder E14, 6 Dec 2026; his ruling (A), "trim the rulebook and
// make sure it's cached"). A ceiling only speaks when it is crossed, so this prints the room left on every run.
//
//   1. THE FIXED PREFIX (rulebook + tool list): the same on every call, so Gemini caches it. It may not grow past the
//      size measured on 6 Dec 2026 plus 10%. A rule added here costs every call, cached or not.
//   2. THE PER-TURN PART (history, the app's facts, his message): billed in full on every call. It may not grow past
//      its measured size plus 10%.
//   3. NOTHING PER-PERSON IN THE RULEBOOK: the rulebook template interpolates module constants only, so the prefix
//      cannot vary between people or turns (which would silently end every cache hit). Nor does it name the owner.
//   4. A TYPICAL TURN, IN CACHED-RATE TOKENS (the fixed prefix at the cached rate, a tenth, plus the per-turn part):
//      printed against the lead's 25k target. Raw tokens are printed beside it; neither is hidden.
// Tokens are an ESTIMATE (characters / 4), from scripts/measure-coach-tokens.ts running the real handler.
// Run with: npm run test:coach-prompt-budget
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

/** Measured 6 Dec 2026 (after the split and the first trim). Lower these when a trim lands; never raise them to fit. */
export const FIXED_PREFIX_TARGET = 79_300
export const PER_TURN_HEAVY_TARGET = 5_430
export const GROWTH = 0.10
export const LEAD_TARGET_TOKENS = 25_000
const CACHED_RATE = 0.1

let ran = 0, failures = 0
const check = (name: string, ok: boolean, detail: unknown = '') => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name} ${JSON.stringify(detail).slice(0, 300)}`) } }

export function budgetVerdict(m: { fixed_prefix: number; per_turn_heavy_median: number }, fixedTarget = FIXED_PREFIX_TARGET, turnTarget = PER_TURN_HEAVY_TARGET) {
  const fixedCeiling = Math.round(fixedTarget * (1 + GROWTH))
  const turnCeiling = Math.round(turnTarget * (1 + GROWTH))
  return {
    fixedOk: m.fixed_prefix > 0 && m.fixed_prefix <= fixedCeiling, fixedCeiling, fixedRoom: fixedCeiling - m.fixed_prefix,
    turnOk: m.per_turn_heavy_median > 0 && m.per_turn_heavy_median <= turnCeiling, turnCeiling, turnRoom: turnCeiling - m.per_turn_heavy_median,
    cachedRate: Math.round(m.fixed_prefix * CACHED_RATE + m.per_turn_heavy_median),
    raw: m.fixed_prefix + m.per_turn_heavy_median,
  }
}

function rulebookOf(src: string): string {
  const a = src.indexOf('export const COACH_RULES = `')
  const b = a < 0 ? -1 : src.indexOf('`;\n', a)
  return a < 0 || b < 0 ? '' : src.slice(a, b)
}
/** Every ${...} in the rulebook that is not a module constant (an UPPER_CASE name). */
export function perTurnInterpolations(rules: string): string[] {
  return [...rules.matchAll(/\$\{([^}]*)\}/g)].map(m => m[1].trim()).filter(x => !/^[A-Z][A-Z0-9_]*$/.test(x))
}

function main() {
  console.log('\n0. The detectors, on cases whose answer is known')
  check('a per-person interpolation is caught', perTurnInterpolations('a ${userName} b ${HARD_STOPS} ${context.x}').join() === 'userName,context.x')
  check('...and a module constant is not', perTurnInterpolations('x ${ALLERGEN_HONESTY_BLOCK} y').length === 0)
  const over = budgetVerdict({ fixed_prefix: 100_000, per_turn_heavy_median: 9_000 }, 78_900, 5_400)
  check('a prefix grown past its ceiling fails, and so does a per-turn part', !over.fixedOk && !over.turnOk)
  const under = budgetVerdict({ fixed_prefix: 78_000, per_turn_heavy_median: 5_000 }, 78_900, 5_400)
  check('...and one under both passes', under.fixedOk && under.turnOk)

  console.log('\n1-2. The measured sizes, from the real handler')
  const out = execFileSync('npx', ['-y', 'deno@2.9.6', 'run', '--allow-net', '--allow-env', '--allow-read', '--allow-run', '--no-lock', '--quiet', 'scripts/measure-coach-tokens.ts', '--json'], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 })
  const m = JSON.parse(out.trim().split('\n').pop() ?? '{}')
  const v = budgetVerdict(m)
  console.log(`  fixed prefix ${m.fixed_prefix} of ${v.fixedCeiling} (room ${v.fixedRoom}); per turn (heavy median) ${m.per_turn_heavy_median} of ${v.turnCeiling} (room ${v.turnRoom}); exam median per turn ${m.per_turn_exam_median}`)
  console.log(`  a typical heavy turn: ${v.raw} raw tokens, ${v.cachedRate} at the cached rate, against the lead's ${LEAD_TARGET_TOKENS} target (${v.cachedRate <= LEAD_TARGET_TOKENS ? 'under' : 'OVER'} in cached-rate terms; raw is ${v.raw <= LEAD_TARGET_TOKENS ? 'under' : 'over'})`)
  check('the measurement ran over the exam cases', (m.cases ?? 0) >= 100, m.cases)
  check(`the fixed prefix is within ${GROWTH * 100}% of its measured size`, v.fixedOk, m.fixed_prefix)
  check(`the per-turn part is within ${GROWTH * 100}% of its measured size`, v.turnOk, m.per_turn_heavy_median)

  console.log('\n3. Nothing per-person in the rulebook')
  const src = readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
  const rules = rulebookOf(src)
  check('the rulebook is found, and is the big one it should be', rules.length > 100_000, rules.length)
  check('it interpolates module constants only', perTurnInterpolations(rules).length === 0, perTurnInterpolations(rules))
  check('it never names the owner (a rule for every user is not "Ashley\'s")', !/Ashley/.test(rules))
  check('the request sends the rulebook as the system instruction, and the facts with his message', /rules: COACH_RULES/.test(src) && /lastUserTurn\(/.test(src))

  console.log(`\n${ran} checks ran`)
  if (failures > 0) { console.log(`coach prompt budget: ${failures} check(s) failed`); process.exit(1) }
  console.log('coach prompt budget: all checks passed')
}
main()
