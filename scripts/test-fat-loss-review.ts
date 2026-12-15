// ---------------------------------------------------------------------------
// Gate: the independent review of the fat-loss work (11 Dec 2026; the lead's rulings, CSCS). Every item fails SAFE.
//
//   1. THE FIGURE HE SEES: an option is offered only if it moves the day's calories AFTER the macro split (its carb and
//      fat floors included) by 100 or more, and every line, card and read-back quotes that figure; an add-back at a
//      floor really raises it. Fixtures: a sedentary woman held at BMR, a woman between 1,400 and BMR, Higher protein
//      with a heavy reference weight (the carb floor binding), a food log off target, weigh-ins away from the profile
//      weight, a goal switched to fat loss months after sign-up.
//   2-3. A QUIET (a red flag, or a health or eating-very-little chat turn) is announced, so the trend is read again at
//      once; the chat turn's quiet lasts 48 hours on both surfaces (server mark, phone store, the context flag).
//   4. THE TAP RE-READS: a stale offer, a change since on either surface, a quiet, a pregnancy, a goal change or a
//      pause refuses and writes nothing; never trim and steps together.
//   5. UNDO compares normalised records, and leaves a step target he changed by hand alone, saying so.
//   6. THE STORED CHANGE FOLLOWS THE GOAL: cleared leaving fat loss or pregnant, fresh and dated arriving, fresh on a
//      restart; "dieting since" is that date.
//   7. A failed steps read gives no steps option; an unknown activity level changes no figure.
//   8. Each date's own target (a break covering part of the week), read at local midnight; the coach's split card
//      reads today.
//   9. "Show numbers" off: no figure in a label or read-back; a gain is "gone up", never "held".
//   10. The coach is handed the OFFER (a Not now holds there too).
// ---------------------------------------------------------------------------
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { readFatLossTrend, applyFatLossOption, fatLossLine, fatLossPlainLine, fatLossContext, fatLossDoneLine, optionLabel, silenceReason, type FatLossInputs, type FatLossReading } from '../src/lib/fat-loss-trend'
import { makeFatLossController, sameOffer, FAT_LOSS_CHANGED_SINCE, FAT_LOSS_STEPS_LEFT } from '../src/lib/fat-loss-store'
import { getStaticDailyMacros, getMacroDerivation, fatLossTarget, staticTDEEFor, resolveBodyMetrics, computeBMR } from '../src/lib/macro-calculator'
import { adjustmentOnGoalChange, adjustmentOnRestart, adjustmentKey, type CalorieAdjustment } from '../src/lib/calorie-adjustment'
import { targetsByDate } from '../src/lib/nutrition-targets'
import { markFatLossQuiet, fatLossQuietOn } from '../supabase/functions/chat-gemini/fat-loss-silence'
import { addDays } from '../src/lib/session-move'
import type { UserProfile } from '../src/lib/types'
import type { EatenDay } from '../src/lib/meal-store'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const raw = (p: string) => { try { return readFileSync(join(ROOT, p), 'utf8') } catch { return '' } }
const code = (p: string) => raw(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'`])\/\/.*$/gm, '$1')
let failures = 0
let ran = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 400)}` : ''}`) }
}

// A window and localStorage for the phone-side modules (a gate has neither).
const store = new Map<string, string>()
const events: string[] = []
;(globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v) }, removeItem: (k: string) => { store.delete(k) } }
;(globalThis as Record<string, unknown>).window = { dispatchEvent: (e: { type: string }) => { events.push(e.type); return true } }
;(globalThis as Record<string, unknown>).Event = class { type: string; constructor(t: string) { this.type = t } }

const TODAY = '2026-12-11'
const profile = (o: Partial<UserProfile> = {}): UserProfile => ({
  id: 'p1', age: 35, gender: 'male', height_cm: 178, weight_kg: 90, activity_level: 'moderate', fitness_goal: 'fat_loss',
  preferred_time: 'morning', bmr: 0, tdee: 0, equipment_access: 'full_gym', injuries: [], training_style: 'hybrid',
  training_experience: 'intermediate', session_duration_preference: '45-60', workout_split_preference: 'upper_lower',
  training_days: [], weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [], exercise_exclusions: [],
  macro_calculation_mode: 'STANDARD_STATIC', coaching_persona: 'supportive', recovery_capacity: 'moderate',
  conditioning_preference: 'tolerate', created_at: '2026-06-01T09:00:00Z', daily_step_target: 8000, ...o,
} as UserProfile)
function series(earlier: number, recent: number): { date: string; kg: number }[] {
  const out: { date: string; kg: number }[] = []
  for (let k = 0; k < 7; k++) out.push({ date: addDays(TODAY, -k), kg: recent })
  for (let k = 7; k < 14; k++) out.push({ date: addDays(TODAY, -k), kg: (earlier + recent) / 2 })
  for (let k = 14; k < 21; k++) out.push({ date: addDays(TODAY, -k), kg: earlier })
  return out
}
function food(kcal: number): Record<string, EatenDay> {
  const out: Record<string, EatenDay> = {}
  for (let k = 1; k <= 14; k++) out[addDays(TODAY, -k)] = { kcal, protein: 150, carbs: 200, fat: 60, meals: 3 }
  return out
}
const stepsAt = (n: number) => Array.from({ length: 14 }, (_, k) => ({ date: addDays(TODAY, -1 - k), steps: n }))
/** What he sees for a profile and a stored adjustment, on a date. */
const seen = (p: UserProfile, adj: unknown, today = TODAY, weightKg = p.weight_kg) => getStaticDailyMacros({ ...p, weight_kg: weightKg, calorie_adjustment: adj as CalorieAdjustment | null }, { today })?.calories ?? NaN
const inputs = (p: UserProfile, o: Partial<FatLossInputs> = {}): FatLossInputs => ({ profile: p, today: TODAY, weighIns: series(p.weight_kg!, p.weight_kg!), eaten: food(seen(p, p.calorie_adjustment)), steps: stepsAt(7000), stepTarget: 8000, weightKg: p.weight_kg!, ...o })
const read = (p: UserProfile, o: Partial<FatLossInputs> = {}) => readFatLossTrend(inputs(p, o))
const grouped = (n: number) => Math.round(n).toLocaleString('en-GB')

/** Every option of a reading: its figure is what applying it shows, it moves that figure 100+ (steps: none), and the line quotes it. */
function holdsSeen(label: string, p: UserProfile, r: FatLossReading | null, weightKg = p.weight_kg!) {
  const ok = !!r && r.options.length > 0 && r.options.every(o => {
    const real = seen(p, applyFatLossOption(o, p.calorie_adjustment, null, TODAY).adjustment, TODAY, weightKg)
    if (o.targetAfter !== real) return false
    if (o.kind === 'steps') return o.targetAfter === r.targetKcal
    if (Math.abs(real - r.targetKcal) < 100) return false
    return o.kind === 'break' || fatLossLine(r).includes(grouped(real))
  }) && r.targetKcal === seen(p, p.calorie_adjustment, TODAY, weightKg)
  check(label, ok, r && { target: r.targetKcal, options: r.options, line: fatLossLine(r) })
}

console.log('\n1. Every option moves the figure he SEES by 100 or more, and every line quotes it')
{
  // A sedentary woman held at BMR (1,701 > 1,400), losing fast: the add-back must really raise what she sees.
  const atBmr = profile({ gender: 'female', weight_kg: 95, height_cm: 170, age: 30, activity_level: 'sedentary' })
  const m = resolveBodyMetrics(atBmr)!
  const held = fatLossTarget(staticTDEEFor(atBmr, m), m)
  check('fixture: the sedentary woman is held at her BMR', held.floor === 'bmr' && held.target === computeBMR(m), held)
  const fast = read(atBmr, { weighIns: series(96, 94) })
  check('held at BMR and losing over 1% a week: the add-back is offered', fast?.step === 'too_fast', fast)
  holdsSeen('...and it raises what she sees by 100+, the figure the line quotes', atBmr, fast)
  const addBack = fatLossTarget(staticTDEEFor(atBmr, m), m, { trimKcal: -150 })
  check('the calculator applies the add-back to the FLOORED target (BMR + 150)', addBack.target === held.target + 150, addBack)

  // A woman between 1,400 and her BMR: held at 1,400.
  const at1400 = profile({ gender: 'female', weight_kg: 70, height_cm: 165, age: 45, activity_level: 'sedentary' })
  const m2 = resolveBodyMetrics(at1400)!
  const h2 = fatLossTarget(staticTDEEFor(at1400, m2), m2)
  check('fixture: a woman whose BMR is under 1,400 is held at 1,400', h2.floor === 'minimum' && h2.target === 1400 && computeBMR(m2) < 1400, h2)
  const fast2 = read(at1400, { weighIns: series(71, 69.5) })
  check('held at 1,400 and losing fast: the add-back is offered', fast2?.step === 'too_fast', fast2)
  holdsSeen('...and it raises what she sees by 100+', at1400, fast2)
  check('held at 1,400 and stalled: no trim (no room), only steps', (() => { const r = read(at1400); return !!r && !r.options.some(o => o.kind === 'trim') && r.options.some(o => o.kind === 'steps') })())

  // Higher protein with a heavy reference weight: the carb floor binds, so a trim moves nothing he sees.
  // Measured: a 130 kg, 155 cm man of 20 on Higher protein (BMI 54, so a reference weight for protein): his protein and
  // fat leave carbs at their floor, so a 150 kcal trim moves the calories he sees by under 100.
  const bp = profile({ gender: 'male', weight_kg: 130, height_cm: 155, age: 20, activity_level: 'light', macro_split_preset: 'higher_protein' })
  const bm = resolveBodyMetrics(bp)!
  const roomForTrim = fatLossTarget(staticTDEEFor(bp, bm), bm).target - fatLossTarget(staticTDEEFor(bp, bm), bm, { trimKcal: 150 }).target
  const binding: UserProfile | null = roomForTrim >= 100 && seen(bp, null) - seen(bp, { trimKcal: 150, changes: 0 }) < 100 ? bp : null
  check('fixture: Higher protein with a heavy reference weight where the macro floors keep a trim from moving what he sees', !!binding)
  if (binding) {
    const r = read(binding)
    check('...there the trim is NOT offered (it would move his calories by under 100)', !r || !r.options.some(o => o.kind === 'trim'), r?.options)
  } else check('...there the trim is NOT offered (it would move his calories by under 100)', false)
  const hp = profile({ weight_kg: 120, height_cm: 175, macro_split_preset: 'higher_protein', macro_protein_per_kg: 2.4, macro_fat_percent: 0.25 })
  holdsSeen('Higher protein, heavy (BMI 39): every option quotes the seen figure', hp, read(hp))

  // The targets sheet's trim line is the same figure the button and read-back quoted.
  const trimmed = profile({ calorie_adjustment: { trimKcal: 150, changes: 1, last: { kind: 'trim', on: addDays(TODAY, -30) } } })
  const dTrim = getMacroDerivation(trimmed, { today: TODAY })
  check('the targets sheet says the trim in the figure he sees (not the stored 150)', !!dTrim && dTrim.trimKcal === seen(profile(), null) - seen(trimmed, trimmed.calorie_adjustment) && dTrim.trimKcal !== 150, dTrim?.trimKcal)

  // A food log off target: days at 60% of target still count (half or more), the reading is read against what he sees.
  const p = profile()
  const off = read(p, { eaten: food(seen(p, null) * 0.85) })
  check('a food log at 85% of target (above the floor) counts as logged: the small change', off?.step === 'small_change', off)
  const half = food(seen(p, null))
  for (const d of Object.keys(half).slice(0, 3)) half[d] = { ...half[d], kcal: Math.round(seen(p, null) * 0.45) }
  check('...three days logged at under half of target are not counted: the log step', read(p, { eaten: half })?.step === 'logging', read(p, { eaten: half }))
  check('...a log averaging under the floor is silent (never a trim)', silenceReason(inputs(p, { eaten: food(1500) })) === 'eating under the floor')

  // Weigh-ins away from the profile weight: the figures follow the trusted weight, not the stored one.
  const away = read(p, { weighIns: series(100, 100), weightKg: 100 })
  holdsSeen('weigh-ins at 100 kg on a 90 kg profile: the figures are read at 100 kg', p, away, 100)
  check('...and differ from the 90 kg figures', !!away && away.targetKcal !== seen(p, null), away?.targetKcal)

  // A goal switched to fat loss months after sign-up: "dieting since" is the switch, not the account.
  const late = profile({ created_at: '2025-12-01T09:00:00Z', calorie_adjustment: { trimKcal: 0, changes: 0, since: addDays(TODAY, -12) } })
  check('fat loss began 12 days ago on a year-old account: no "too fast" in the first fortnight', read(late, { weighIns: series(91.5, 89.5) }) === null)
  check('...the same account with no start date reads its sign-up: "too fast" offered', read(profile({ created_at: '2025-12-01T09:00:00Z' }), { weighIns: series(91.5, 89.5) })?.step === 'too_fast')
  check('...and the dieting weeks count from the switch', read(late)?.dietingWeeks === 1, read(late)?.dietingWeeks)

  // Across a grid: every reading's options hold the seen figure.
  let readings = 0, bad = 0
  for (const g of ['female', 'male'] as const) for (const kg of [60, 75, 90, 110, 140]) for (const act of ['sedentary', 'light', 'moderate', 'active'] as const) for (const preset of ['balanced', 'higher_protein', 'lower_carb'] as const) for (const w of [[kg, kg], [kg + 1.5, kg - 0.5]] as const) {
    const pp = profile({ gender: g, weight_kg: kg, height_cm: 168, activity_level: act, macro_split_preset: preset })
    const r = read(pp, { weighIns: series(w[0], w[1]) })
    if (!r || r.options.length === 0) continue
    readings++
    for (const o of r.options) {
      const real = seen(pp, applyFatLossOption(o, null, null, TODAY).adjustment)
      if (o.targetAfter !== real || (o.kind !== 'steps' && Math.abs(real - r.targetKcal) < 100)) bad++
    }
  }
  check(`a grid of bodies, splits and trends: every option is the seen figure and moves it 100+ (${readings} readings)`, readings > 50 && bad === 0, { readings, bad })
}

console.log('\n2-3. A quiet is announced, and a health or eating-very-little turn quiets for 48 hours on both surfaces')
{
  const { startFatLossQuiet, fatLossQuietNow, QUIET_CHANGED } = await import('../src/lib/fat-loss-quiet')
  const { writeRedFlag, redFlagStateAt } = await import('../src/lib/red-flag')
  events.length = 0
  const t0 = Date.UTC(2026, 11, 11, 9)
  startFatLossQuiet('p1', t0)
  check('starting the quiet announces it', events.includes(QUIET_CHANGED), events)
  check('...it holds at 47 hours', fatLossQuietNow('p1', t0 + 47 * 3600_000))
  check('...and is over at 49 hours', !fatLossQuietNow('p1', t0 + 49 * 3600_000))
  check('...another person is not quiet', !fatLossQuietNow('p2', t0 + 3600_000))
  events.length = 0
  writeRedFlag('p1', redFlagStateAt(t0))
  check('raising a red flag announces it too (the offer goes at once)', events.includes(QUIET_CHANGED), events)
  check('the server marks a turn whose own words are eating very little', (markFatLossQuiet({ reply: 'x' }, "I've barely been eating this week", {}) as { fatLossQuiet?: boolean }).fatLossQuiet === true)
  check('...and a medical turn', (markFatLossQuiet({ reply: 'x' }, 'my GP says my blood pressure is high, should I cut more?', {}) as { fatLossQuiet?: boolean }).fatLossQuiet === true)
  const plain = { reply: 'x' }
  check('...never an ordinary stall question', markFatLossQuiet(plain, "I've been stuck at 90 kg for weeks, what now?", {}) === plain)
  check('the phone\'s flag silences the server', fatLossQuietOn({ fat_loss_quiet: true }) && !fatLossQuietOn({ fat_loss_quiet: 'yes' }) && !fatLossQuietOn(null))
  const server = code('supabase/functions/chat-gemini/index.ts')
  check('the handler silences on the phone\'s quiet as well as the turn', /const fatLossSilenced = fatLossSilencedOn\([^;]*\|\| fatLossQuietOn\(\{ fat_loss_quiet: context\.fat_loss_quiet \}\)/.test(server))
  check('every reply leaves through the quiet mark', /const res = await withFatLossQuiet\(/.test(server))
  const chat = code('src/components/ChatAssistant.tsx')
  check('the phone starts the quiet on the server\'s mark', /data\.fatLossQuiet === true[^\n]*startFatLossQuiet\(/.test(chat))
  check('...sends it with every turn', /fat_loss_quiet: fatLossQuietNow\(/.test(chat))
  check('...and sends no trend facts while it runs', /fat_loss_context: fatLossTrend && !fatLossQuietNow\(/.test(chat))
  const hook = code('src/hooks/useFatLossTrend.ts')
  check('the trend hook listens for a quiet and reads again', /addEventListener\(QUIET_CHANGED/.test(hook) && /\[ready, key, logsVersion, tick, quietVersion, targetDay\]/.test(hook))
  check('...and wakes at local midnight or when a quiet ends', /setHours\(24, 0, 5, 0\)/.test(hook) && /readFatLossQuiet\(id\)/.test(hook) && /readRedFlag\(id\)\?\.until/.test(hook))
  const store2 = code('src/lib/fat-loss-store.ts')
  check('the reading is silent on the chat turn\'s quiet as well as a red flag', /fatLossQuietNow\(p\.id, nowMs\)/.test(store2))
}

console.log('\n4. The tap reads the trend again; anything changed since refuses and writes nothing')
{
  const base = profile()
  const r0 = read(base)!
  const trim = r0.options.find(o => o.kind === 'trim')!
  const walk = r0.options.find(o => o.kind === 'steps')!
  check('fixture: a stall offering a trim and steps', !!trim && !!walk, r0.options)
  let current: UserProfile = base
  let saves = 0
  const extra: { o: Partial<FatLossInputs> } = { o: {} }
  const controller = makeFatLossController({
    profile: () => current,
    patch: patch => { current = { ...current, ...patch } },
    weightKg: () => current.weight_kg,
    changed: () => {},
    read: async p => readFatLossTrend({ ...inputs(p), eaten: food(seen(base, null)), ...extra.o }),
    save: async () => { saves++; return 'saved' },
  })
  const a1 = await controller.apply(trim, r0.step)
  check('the trim applies and reads back the seen figures', a1.ok && a1.line.includes(grouped(trim.targetAfter!)) && a1.line.includes(grouped(r0.targetKcal - trim.targetAfter!)), a1)
  const a2 = await controller.apply(trim, r0.step)
  check('the same offer tapped again (the coach\'s card, read before): refused, nothing written', !a2.ok && a2.reason === FAT_LOSS_CHANGED_SINCE && saves === 1, a2)
  const a3 = await controller.apply(walk, r0.step)
  check('steps after a trim (never both): refused, nothing written', !a3.ok && saves === 1, a3)
  for (const [label, p, o] of [
    ['a quiet started', base, { quiet: true }],
    ['Pregnant ticked', profile({ health_conditions: ['pregnancy'] } as Partial<UserProfile>), {}],
    ['the goal changed', profile({ fitness_goal: 'hypertrophy' }), {}],
    ['the plan paused', profile({ plan_paused_since: TODAY } as Partial<UserProfile>), {}],
    ['the trend moved (now on track)', base, { weighIns: series(90, 89) }],
    ['the log step instead', base, { eaten: food(0) }],
  ] as [string, UserProfile, Partial<FatLossInputs>][]) {
    current = p; extra.o = o
    const n = saves
    const r = await controller.apply(trim, r0.step)
    check(`${label}: refused, nothing written`, !r.ok && saves === n, r)
  }
  current = profile({ weight_kg: 100 }); extra.o = { weighIns: series(100, 100), weightKg: 100 }
  const moved = await controller.apply(trim, r0.step)
  check('the figure moved since (another weight): refused', !moved.ok, moved)
  check('sameOffer: the step moved', sameOffer(trim, 'logging', r0) === null)
  check('sameOffer: the same option holds', sameOffer(trim, r0.step, r0)?.kind === 'trim')
  check('sameOffer: a different trim amount does not', sameOffer({ ...trim, kcal: (trim.kcal ?? 0) - 10 }, r0.step, r0) === null)
}

console.log('\n4b. A change is said onto the person it was made for (B8b): a sign-in switch mid-tap moves nobody else')
{
  const ann = profile()
  const ben = { ...profile(), id: 'ben-profile' } as UserProfile
  let current: UserProfile = ann
  const saved: string[] = []
  const said: { forId: string; patch: Partial<UserProfile> }[] = []
  const controller = makeFatLossController({
    profile: () => current,
    patch: (patch, forId) => { said.push({ forId, patch }) },
    weightKg: () => current.weight_kg,
    changed: () => {},
    // The switch lands while the tap is re-reading the trend.
    read: async p => { const r = readFatLossTrend({ ...inputs(p), eaten: food(seen(ann, null)) }); current = ben; return r },
    save: async id => { saved.push(id); return 'saved' },
  })
  const r0 = read(ann)!
  const a = await controller.apply(r0.options.find(o => o.kind === 'trim')!, r0.step)
  check('B8b-1. the change is saved to Ann and said for Ann, though Ben is on screen when it lands',
    a.ok && saved.join() === ann.id && said.length === 1 && said[0].forId === ann.id, { a, saved, said })
  check('B8b-2. the Undo record names whose change it was', a.ok && a.record.forId === ann.id, a)
  if (a.ok) {
    const n = saved.length
    // Ben's calories happen to read as Ann's change left hers, so only the record's owner can refuse it.
    current = { ...ben, calorie_adjustment: a.record.written }
    const u = await controller.undo(a.record)
    check('B8b-3. Ann\'s Undo with Ben on screen puts nothing back and writes nothing to Ben', !u.ok && saved.length === n && said.length === 1, { u, saved })
    current = { ...ann, calorie_adjustment: a.record.written }
    const u2 = await controller.undo(a.record)
    check('B8b-4. ...and with Ann back on screen it works, said for Ann', u2.ok && said[said.length - 1].forId === ann.id, { u2, said })
  } else { check('B8b-3 (skipped)', false); check('B8b-4 (skipped)', false) }
}

console.log('\n5. Undo compares records, not key order, and leaves his own step target alone')
{
  let current = profile()
  const calls: { adj: unknown; steps: unknown }[] = []
  const controller = makeFatLossController({
    profile: () => current, patch: patch => { current = { ...current, ...patch } }, weightKg: () => current.weight_kg, changed: () => {},
    read: async p => readFatLossTrend({ ...inputs(p), eaten: food(seen(profile(), null)) }),
    save: async (_id, adj, steps) => { calls.push({ adj, steps }); return 'saved' },
  })
  const r0 = read(current)!
  const walk = r0.options.find(o => o.kind === 'steps')!
  const applied = await controller.apply(walk, r0.step)
  check('steps apply', applied.ok && current.daily_step_target === walk.stepTarget, applied)
  if (!applied.ok) { check('(skipped)', false); } else {
    // The stored record comes back from the database with its keys in another order.
    const w = current.calorie_adjustment as CalorieAdjustment
    current = { ...current, calorie_adjustment: JSON.parse(JSON.stringify({ since: w.since, changes: w.changes, last: w.last, trimKcal: w.trimKcal })) }
    check('fixture: the same record in another key order', adjustmentKey(current.calorie_adjustment) === adjustmentKey(applied.record.written) && JSON.stringify(current.calorie_adjustment) !== JSON.stringify(applied.record.written))
    current = { ...current, daily_step_target: 12000 }
    const u = await controller.undo(applied.record)
    check('Undo after he set 12,000 steps by hand: the change comes off, his steps stay, and it says so', u.ok && u.note === FAT_LOSS_STEPS_LEFT && current.daily_step_target === 12000 && calls[calls.length - 1].steps === undefined, { u, steps: current.daily_step_target, last: calls[calls.length - 1] })
  }
  current = profile()
  const r1 = read(current)!
  const a = await controller.apply(r1.options.find(o => o.kind === 'steps')!, r1.step)
  if (a.ok) {
    const u2 = await controller.undo(a.record)
    check('Undo with nothing touched puts the step target back', u2.ok && !('note' in u2 && u2.note) && current.daily_step_target === 8000 && (calls[calls.length - 1].steps as { value: unknown })?.value === 8000, { u2, steps: current.daily_step_target })
    const a2 = await controller.apply(read(current)!.options.find(o => o.kind === 'trim')!, 'small_change')
    if (a2.ok) {
      current = { ...current, calorie_adjustment: { ...(current.calorie_adjustment as CalorieAdjustment), trimKcal: 999 } }
      const u3 = await controller.undo(a2.record)
      check('Undo after the calories changed since: refused', !u3.ok, u3)
    } else check('Undo after the calories changed since: refused', false, a2)
  } else { check('Undo with nothing touched puts the step target back', false, a); check('Undo after the calories changed since: refused', false) }
}

console.log('\n6. The stored change follows the goal, and a restart starts it again')
{
  check('leaving fat loss clears it', adjustmentOnGoalChange('fat_loss', 'muscle_gain', TODAY) === null)
  check('Pregnant ticked (reads as maintenance) clears it', adjustmentOnGoalChange('fat_loss', 'maintenance', TODAY) === null)
  const fresh = adjustmentOnGoalChange('muscle_gain', 'fat_loss', TODAY)
  check('arriving at fat loss starts it fresh, dated today', !!fresh && fresh.trimKcal === 0 && fresh.since === TODAY && (fresh.changes ?? 0) === 0, fresh)
  check('no move, nothing written', adjustmentOnGoalChange('fat_loss', 'fat_loss', TODAY) === undefined && adjustmentOnGoalChange('muscle_gain', 'maintenance', TODAY) === undefined)
  check('a restart on fat loss: fresh and dated; off fat loss: cleared', adjustmentOnRestart('fat_loss', TODAY)?.since === TODAY && adjustmentOnRestart('fat_loss', TODAY)?.trimKcal === 0 && adjustmentOnRestart('muscle_gain', TODAY) === null)
  const kept = applyFatLossOption({ kind: 'trim', kcal: 150 }, { trimKcal: 0, changes: 0, since: '2026-11-01' }, null, TODAY).adjustment
  check('a change keeps the start date', kept.since === '2026-11-01', kept)
  const app = code('src/App.tsx')
  check('App writes it when the nutrition goal moves', /adjustmentOnGoalChange\(last\.goal, nutritionGoalNow,/.test(app) && /nutritionGoalOf\(profile\)/.test(app))
  check('App writes it on a restart', /adjustmentOnRestart\(nutritionGoalOf\(profile\)/.test(app))
}

console.log('\n7. A failed steps read and an unknown activity level fail safe')
{
  const r = read(profile(), { steps: null })
  check('steps that could not be read: no steps option (a trim still)', !!r && !r.options.some(o => o.kind === 'steps') && r.options.some(o => o.kind === 'trim'), r?.options)
  check('...no steps option with no trim room either: nothing to offer', read(profile({ gender: 'female', weight_kg: 70, height_cm: 165, age: 45, activity_level: 'sedentary' }), { steps: null }) === null)
  const store = code('src/lib/fat-loss-store.ts')
  check('the store reads failed steps as null, never as none', /getStepsBetween\([^\n]*\)\.catch\(\(\) => null\)/.test(store) && !/getStepsBetween\([^\n]*\)\.catch\(\(\) => \[\]\)/.test(store))
  const odd = profile({ activity_level: 'unknown' as UserProfile['activity_level'] }) // impossible on purpose: an unknown level fails safe
  check('an unknown activity level: silent ("no upkeep")', silenceReason(inputs(odd)) === 'no upkeep', silenceReason(inputs(odd)))
  const mm = resolveBodyMetrics(odd)!
  const t = fatLossTarget(NaN, mm)
  check('...and the calculator never invents a floor figure for it', t.floor === null && !Number.isFinite(t.target), t)
}

console.log('\n8. Each date has its own target; midnight re-reads; the coach\'s split card reads today')
{
  const brk = profile({ calorie_adjustment: { trimKcal: 0, changes: 2, last: { kind: 'break', on: addDays(TODAY, 2) }, breakFrom: addDays(TODAY, 2), breakUntil: addDays(TODAY, 15) } })
  const byDate = targetsByDate(brk, 90, TODAY)
  check('a break starting in two days: a per-date reader', typeof byDate === 'function')
  const inBreak = byDate?.(addDays(TODAY, 3))
  check('...a break date is sized to maintenance (higher than today)', !!inBreak && inBreak.calories > seen(brk, brk.calorie_adjustment), { inBreak: inBreak?.calories, today: seen(brk, brk.calorie_adjustment) })
  check('...a date like today reads today\'s (null: use the base)', byDate?.(addDays(TODAY, 1)) === null)
  check('no break stored: no reader', targetsByDate(profile(), 90, TODAY) === undefined)
  const dToday = getMacroDerivation(brk, { today: addDays(TODAY, 3) })
  check('the derivation on a break date is maintenance', !!dToday && dToday.onBreak === true, dToday?.onBreak)
  check('the coach\'s split card is read on the app\'s today', /planMacroSplit\(profile, [^;]*targetsToday\(profile\.id\)/.test(code('src/components/ChatAssistant.tsx')) && /getMacroDerivation\(profile, \{ today \}\)/.test(code('src/lib/coach-routes/macro-split.ts')))
  check('the week is served per date', /assembleRotationDay\(rotation, date, dayPools, input\.targetsFor\?\.\(date\) \?\? targets,/.test(code('src/lib/meal-rotation.ts')))
  check('the shopping list shops per date', (code('src/lib/grocery-store.ts').match(/input\.targetsFor\)/g) ?? []).length === 4 && /keepHeldSizes, targetsFor \}\)/.test(code('src/lib/grocery-store.ts')))
  check('the Week view grades each day on its own', /const targets = targetsFor\?\.\(day\.date\) \?\? weekTargets/.test(code('src/components/nutrition/NutritionWeek.tsx')))
  const app = code('src/App.tsx')
  check('App hands the per-date reader to the meal days, the list and Nutrition', /targetsFor: macrosByDate/.test(app) && /targetsFor=\{macrosByDate\}/.test(app) && /macrosFor=\{macrosByDate\}/.test(app))
  check('App\'s target re-reads when a break starts or ends (the day is an input)', /String\(breakToday\)/.test(app))
}

console.log('\n9. "Show numbers" off carries no figure; a gain is "gone up"')
{
  const p = profile()
  const r = read(p)!
  const t = r.options.find(o => o.kind === 'trim')!
  for (const o of [t, { kind: 'add_back' as const, kcal: 150 }, { kind: 'break' as const, breakUntil: addDays(TODAY, 13) }]) {
    const line = fatLossDoneLine(o, 2000, 1850, false)
    check(`the ${o.kind} read-back with numbers off has no calorie figure`, !/\d{3}/.test(line.replace(/\d{1,2} \w{3}/, '')) && !/kcal/.test(line), line)
    check(`the ${o.kind} button with numbers off has no figure`, !/\d/.test(optionLabel(o, false, r)), optionLabel(o, false, r))
  }
  check('with numbers on, the read-back names the figure before and after', fatLossDoneLine(t, 2000, 1850).includes('1,850') && fatLossDoneLine(t, 2000, 1850).includes('150'))
  const gain = read(p, { weighIns: series(90, 90.8) })!
  check('a gain says "gone up", never "held"', /gone up/.test(fatLossLine(gain)) && !/held/.test(fatLossLine(gain)) && /gone up/.test(fatLossPlainLine(gain)), fatLossLine(gain))
  check('a flat trend still says "held"', /held/.test(fatLossLine(r)))
  check('the coach is told "gaining" on a gain', /gaining/.test(fatLossContext(gain)))
  check('the coach\'s card follows the switch', /const numbers = profile\.show_numbers !== false/.test(code('src/components/ChatAssistant.tsx')))
}

console.log('\n10. The coach is handed the offer, so a Not now holds there too')
{
  const app = code('src/App.tsx')
  const props = app.match(/fatLossTrend=\{(\w+)\}/g) ?? []
  check('both surfaces get the offer, never the raw reading', props.length === 2 && props.every(x => x === 'fatLossTrend={fatLossOffer}'), props)
}

console.log(`\n${ran} checks ran.`)
if (failures > 0) { console.error(`${failures} check(s) failed`); process.exit(1) }
console.log('All fat-loss review checks passed.')
