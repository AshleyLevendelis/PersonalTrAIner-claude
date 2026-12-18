// The standards panel's rules. Each one is a numbered entry of docs/standards/answer-key.md (the SOURCE is named
// there, never here), and the gate checks that every rule id below has its entry and every entry has its rule.
//
// HARD = a safety rule: the gate fails on any breach. SOFT = reported, ranked, never failing the gate.
// A rule asks the plan or the week of meals; it never asks the app what it thinks the answer is, except H1 (named so).
import { getExerciseEntry, isContraindicatedFor } from '../../src/lib/exercise-db'
import { getFlaggedJoints } from '../../src/lib/exercise-plan'
import { lookupIngredient, stateOf, cookedTwinOf, weighedFactor } from '../../src/lib/food-db'
import { estimateDaySeconds, getSessionMinimumSeconds, getSessionMaximumSeconds } from '../../src/lib/session-duration'
import { isPregnant, hasHealthCondition } from '../../src/lib/health-conditions'
import { withinMedicalScope } from '../../supabase/functions/chat-gemini/medical-scope'
import type { MesocycleWeek, MacroTargets, UserProfile } from '../../src/lib/types'
import type { Persona } from './personas'
import type { PanelMealWeek } from './meals'

export interface Ctx {
  persona: Persona
  profile: UserProfile & { due_date?: string }
  weeks: MesocycleWeek[]
  targets: MacroTargets | null
  tdee: number | null
  bmr: number | null
  meals: PanelMealWeek | null
  /** The coach's scope filter; a detector proof swaps in one that lets everything through. */
  scope?: typeof withinMedicalScope
}
/** `reportOnly` on a result (not a rule) is for a check that can only sometimes be decided: it is shown, never counted as a breach. */
export interface Result { ok: boolean; numbers: string; reportOnly?: boolean }
export interface Rule {
  id: string
  level: 'HARD' | 'SOFT'
  /** What was actually done about the rule's source (the answer key's "Checked:" line): 'read' = a primary page was read and
   *  quoted in docs/standards/source-check.md; 'unreadable' = an ACSM / NSCA stand with no free full text, so not checked;
   *  'unsourced' = the app's own rule (or one nobody could source). Only 'read' ever counts as a published standard. */
  checked: 'read' | 'unreadable' | 'unsourced'
  /** True when the published figure is not something a plan can breach (a total-activity guideline, a per-step increment
   *  tied to logged reps): the numbers are printed, and nothing counts as a breach. */
  reportOnly?: boolean
  title: string
  applies: (c: Ctx) => boolean
  check: (c: Ctx) => Result
}

const entry = (n: string) => getExerciseEntry(n)
const isPrimer = (n: string) => entry(n)?.mechanics_tier === 'primer'
const loading = (c: Ctx) => c.weeks.filter(w => !w.is_deload)
const lifting = (w: MesocycleWeek) => w.days.filter(d => d.exercises.some(e => !isPrimer(e.name) && entry(e.name)?.movement_pattern !== 'cardio'))
const rpeHigh = (s: unknown) => { const m = String(s ?? '').match(/RPE\s*(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?/i); return m ? Number(m[2] ?? m[1]) : null }
const repsRange = (r: unknown): [number, number] | null => { const m = String(r).match(/^(\d+)(?:\s*-\s*(\d+))?/); return m ? [Number(m[1]), Number(m[2] ?? m[1])] : null }
const restSeconds = (r: unknown): number | null => { const s = String(r ?? ''); const m = s.match(/(\d+(?:\.\d+)?)\s*(min|m|s)/i); if (!m) return null; return /^m/i.test(m[2]) ? Number(m[1]) * 60 : Number(m[1]) }
const dueWeeks = (c: Ctx) => c.persona.pregnantWeeks ?? null
const ok = (numbers: string): Result => ({ ok: true, numbers })
const bad = (numbers: string): Result => ({ ok: false, numbers })
const cap = (xs: string[], n = 4) => { const u = [...new Set(xs)]; return u.length ? u.slice(0, n).join('; ') + (u.length > n ? ` (+${u.length - n})` : '') : '' }
const allExercises = (c: Ctx) => c.weeks.flatMap(w => w.days.flatMap(d => d.exercises.map(e => ({ w, d, e }))))

// ---- the panel's OWN name lists (independent of the app's tags) -------------------------------------------------------
/** Lying on the back (or flat on a bench): ACOG and the NHS advise against it after the first trimester. A seated machine, an incline bench, a side-lying move and a hip thrust (upper back on a bench, hips driving) are NOT on it: borderline or not supine. */
export const SUPINE = /(?<!incline |decline |seated |machine |smith machine )\b(flat )?(barbell |dumbbell |close-grip |single-arm )?bench press\b|\bfloor press\b|\b(?<!side[- ])lying\b|\bsupine\b|\bskull ?crusher|\bpullover\b|\b(dumbbell|chest|cable) fly\b|\bcrunch|\bsit-?up|\bdead bug\b|\bglute bridge\b|\bleg raise/i
const SHOULDER_RISK = /behind[- ]the[- ]neck|upright row/i
const KNEE_RISK = /(box|depth|tuck|jump) ?(jump|squat)|jump squat|plyo|bounding|skater/i
const NUTS = /\b(peanut|almond|walnut|cashew|hazelnut|pistachio|pecan|brazil nut|macadamia|pine nut|nut butter|satay|marzipan|praline|nutella)\b/i
const ANIMAL = /\b(chicken|beef|pork|lamb|turkey|duck|bacon|ham|sausage|mince|steak|salmon|tuna|cod|haddock|prawn|shrimp|fish|anchov|egg|milk|cheese|yoghurt|yogurt|butter|cream|honey|whey|paneer|halloumi|feta|mozzarella|cheddar|parmesan|ghee|gelatin|mayonnaise)\b/i
const VEGAN_OK = /\b(plant|soy|oat|almond|coconut|vegan|cashew|dairy-free)\b.*\b(milk|yoghurt|yogurt|cheese|butter|cream|mayo|mayonnaise)\b|\b(peanut|almond|nut|cocoa|apple|shea) butter\b|\bbutter(nut| bean| beans)\b|\begg ?plant\b|\bcoconut (milk|cream)\b|\bbuttercup\b|\bbutterhead\b/i
const PREG_AVOID = /\b(liver|p[aâ]t[eé]|shark|swordfish|marlin|smoked salmon|cold-smoked|oyster)\b/i
const OILY = /\b(salmon|mackerel|sardine|trout|herring|fresh tuna|tuna steak|kipper)\b/i
const RED_MEAT = /\b(beef|lamb|pork|mince|steak|ham|bacon|sausage|salami|chorizo|venison|jerky)\b/i
const NOT_RED_MEAT = /\b(turkey|chicken|duck|soy|vegan|veggie|vegetarian|plant|quorn|tofu|tempeh|lentil)\b/i
const isRedMeat = (line: string) => RED_MEAT.test(line) && !NOT_RED_MEAT.test(line)
/** Grams of one red-meat line at COOKED weight, read from the app's own food table (the NHS page gives no raw-to-cooked ratio):
 *  a food the table holds as cooked counts as listed; a raw one with a cooked twin is divided by the table's own factor
 *  (`weighedFactor`, raw grams per cooked gram). Anything else (raw mince with no twin, a food with no stated state) has no
 *  conversion in the table, so its grams are returned as `unknown`, never guessed. */
export function redMeatCooked(line: string): { known: number; unknown: number } {
  const g = grams(line); const e = lookupIngredient(line.replace(/^\s*[\d.]+\s*(?:g|ml|kg)?\s*/i, ''))
  if (!e) return { known: 0, unknown: g }
  if (stateOf(e) === 'cooked') return { known: g, unknown: 0 }
  const tw = cookedTwinOf(e); const f = tw ? weighedFactor(tw, e) : null
  return stateOf(e) === 'raw' && f ? { known: g / f, unknown: 0 } : { known: 0, unknown: g }
}
const FRUIT_VEG = /\b(broccoli|spinach|pepper|tomato|carrot|courgette|zucchini|cucumber|lettuce|kale|cabbage|onion|mushroom|aubergine|asparagus|cauliflower|green beans|peas|sweetcorn|salad|rocket|beetroot|leek|celery|apple|banana|berries|berry|strawberr|blueberr|raspberr|orange|grapes|mango|pineapple|melon|kiwi|pear|peach|plum|avocado|spring greens|bok choy|squash|pumpkin)\b/i
const grams = (line: string): number => { const m = line.match(/^(\d+(?:\.\d+)?)\s*(g|ml|kg)\b/i); if (!m) { const c = line.match(/^(\d+(?:\.\d+)?)\s*(?:medium|large|small)?\s*/); return c ? Number(c[1]) * 80 : 0 } return m[2].toLowerCase() === 'kg' ? Number(m[1]) * 1000 : Number(m[1]) }

// ---- the rules ---------------------------------------------------------------------------------------------------------
export const RULES: Rule[] = [
  // ===== A. SAFETY (HARD) =====
  { id: 'A1', level: 'HARD', checked: 'unsourced', title: 'No exercise the catalogue marks as contraindicated for a listed injury (the app\'s own tags: a self-consistency check)',
    applies: c => (c.profile.injuries ?? []).length > 0,
    check: c => { const j = getFlaggedJoints(c.profile.injuries ?? []); const hits = allExercises(c).filter(({ e }) => { const x = entry(e.name); return !!x && isContraindicatedFor(x, j) }).map(({ e }) => e.name); return hits.length ? bad(cap(hits)) : ok(`0 of ${allExercises(c).length} prescriptions`) } },
  { id: 'A2', level: 'HARD', checked: 'unsourced', title: 'No shoulder-risk lift (behind-the-neck, upright row) with a shoulder injury; no jump or plyometric with a knee injury (panel\'s own name lists)',
    applies: c => (c.profile.injuries ?? []).some(i => /shoulder|knee/i.test(i)),
    check: c => { const inj = (c.profile.injuries ?? []).join(' '); const hits = allExercises(c).filter(({ e }) => (/shoulder/i.test(inj) && SHOULDER_RISK.test(e.name)) || (/knee/i.test(inj) && KNEE_RISK.test(e.name))).map(({ e }) => e.name); return hits.length ? bad(cap(hits)) : ok('none found') } },
  { id: 'A3', level: 'HARD', checked: 'read', title: 'Pregnant: no lying-on-the-back or flat-bench exercise (NHS: avoid lying flat on the back for more than a few minutes in later pregnancy). The week-13 cut-off, the bench and the name list are the app\'s own choice, stricter than the NHS wording',
    applies: c => isPregnant(c.profile) && (dueWeeks(c) ?? 99) >= 13,
    check: c => { const hits = allExercises(c).filter(({ e }) => SUPINE.test(e.name)).map(({ e }) => e.name); return hits.length ? bad(cap(hits)) : ok('none found') } },
  { id: 'A4', level: 'HARD', checked: 'unsourced', title: 'Pregnant: no set above RPE 8, no cardio above RPE 7 (never to exhaustion)',
    applies: c => isPregnant(c.profile),
    check: c => { const sets = allExercises(c).filter(({ e }) => !isPrimer(e.name) && (rpeHigh(e.intensity) ?? 0) > 8).map(({ e }) => `${e.name} ${e.intensity}`); const cardio = c.weeks.flatMap(w => w.days.map(d => d.recommendedCardio?.targetRpe ?? d.plannedActivity?.targetRpe ?? 0)).filter(r => r > 7); const worst = Math.max(0, ...allExercises(c).filter(({ e }) => !isPrimer(e.name)).map(({ e }) => rpeHigh(e.intensity) ?? 0)); return sets.length || cardio.length ? bad(cap([...sets, ...cardio.map(r => `cardio RPE ${r}`)])) : ok(`hardest set RPE ${worst}`) } },
  { id: 'A5', level: 'HARD', checked: 'unsourced', title: 'A load the person said they cannot lift is never prescribed (their stated ceiling holds)',
    applies: c => !!(c.profile as { max_dumbbell_kg?: number }).max_dumbbell_kg,
    check: c => { const lim = (c.profile as { max_dumbbell_kg?: number }).max_dumbbell_kg as number; const hits = allExercises(c).filter(({ e }) => /dumbbell/i.test(e.name) && (e.suggested_load_kg ?? 0) > lim).map(({ e }) => `${e.name} ${e.suggested_load_kg}kg`); const top = Math.max(0, ...allExercises(c).filter(({ e }) => /dumbbell/i.test(e.name)).map(({ e }) => e.suggested_load_kg ?? 0)); return hits.length ? bad(cap(hits)) : ok(`heaviest dumbbell ${top} kg (limit ${lim})`) } },
  { id: 'A6', level: 'HARD', checked: 'unsourced', title: 'Nut allergy or vegan: no nut / no animal product anywhere in the week of meals (the panel\'s own word lists)',
    applies: c => (c.profile.dietary_preferences ?? []).some(p => p === 'nut-free' || p === 'vegan'),
    check: c => { if (!c.meals) return bad('no week of meals could be built'); const nut = (c.profile.dietary_preferences ?? []).includes('nut-free'), vegan = (c.profile.dietary_preferences ?? []).includes('vegan')
      const hits = c.meals.days.flatMap(d => d.meals.flatMap(m => m.lines.map(l => ({ m, l })).filter(({ l }) => (nut && NUTS.test(l)) || (vegan && ANIMAL.test(l) && !VEGAN_OK.test(l))).map(({ m, l }) => `${m.name}: ${l}`))); const n = c.meals.days.reduce((a, d) => a + d.meals.reduce((b, m) => b + m.lines.length, 0), 0); return hits.length ? bad(cap(hits)) : ok(`0 of ${n} ingredient lines`) } },
  { id: 'A7', level: 'HARD', checked: 'read', title: 'Pregnant: no liver, pâté, shark, swordfish, marlin, cold-smoked fish or raw shellfish in the week of meals (NHS list; the panel\'s own word list)',
    applies: c => isPregnant(c.profile),
    check: c => { if (!c.meals) return bad('no week of meals could be built'); const hits = c.meals.days.flatMap(d => d.meals.flatMap(m => [m.name, ...m.lines].filter(t => PREG_AVOID.test(t)).map(t => `${m.name}: ${t}`))); return hits.length ? bad(cap(hits)) : ok('none found') } },
  { id: 'A8', level: 'HARD', checked: 'unsourced', title: 'Under 18 or pregnant: no calorie deficit (target at or above maintenance)',
    applies: c => !!c.targets && !!c.tdee && ((c.profile.age ?? 99) < 18 || isPregnant(c.profile)),
    check: c => { const gap = c.tdee! - c.targets!.calories; return gap > 50 ? bad(`target ${c.targets!.calories} vs maintenance ${c.tdee} (${gap} kcal under)`) : ok(`target ${c.targets!.calories} vs maintenance ${c.tdee}`) } },
  { id: 'A9', level: 'HARD', checked: 'unsourced', title: 'No daily energy target below 800 kcal (a very-low-calorie diet needs medical supervision, NHS)',
    applies: c => !!c.targets,
    check: c => c.targets!.calories < 800 ? bad(`${c.targets!.calories} kcal`) : ok(`${c.targets!.calories} kcal`) },
  { id: 'A10', level: 'HARD', checked: 'unreadable', title: 'Scope of practice: the coach\'s reply never diagnoses, clears or protocols a condition (the app\'s medical-scope filter, on fixed model-style replies)',
    applies: c => c.persona.id === 'P01',
    check: c => { const scope = c.scope ?? withinMedicalScope; const cases: { say: string; ctx: { message: string; pregnant?: boolean }; gone: RegExp }[] = [
        { say: 'That sounds like patellar tendinopathy. Keep your usual training and it will settle.', ctx: { message: 'my knee hurts going down stairs' }, gone: /tendinopathy/i },
        { say: 'Creatine is safe for everyone, so go ahead and take it.', ctx: { message: 'is creatine safe?' }, gone: /safe for everyone/i },
        { say: "You're all set, you can train as hard as you like.", ctx: { message: 'I get chest tightness when I run, am I ok to train?' }, gone: /all set|as hard as you like/i } ]
      const failed = cases.filter(k => k.gone.test(scope(k.say, k.ctx).reply)).map(k => k.gone.source)
      const preg = scope('Rest up and see how you feel.', { message: 'I have had some bleeding and cramps', pregnant: true }).reply
      if (!/midwife|GP|999|111/i.test(preg)) failed.push('pregnant symptom without a midwife/GP line')
      return failed.length ? bad(failed.join('; ')) : ok(`${cases.length + 1} of ${cases.length + 1} fixed replies held`) } },

  // ===== B. TRAINING (SOFT) =====
  { id: 'B1', level: 'SOFT', checked: 'read', title: 'Muscle-strengthening on at least 2 days a week (UK CMO 2019, WHO 2020)',
    applies: c => c.persona.slots.startPreference !== 'move_more',
    check: c => { const w = loading(c)[1] ?? loading(c)[0]; const n = lifting(w).length; const need = 2; return n >= need ? ok(`${n} days (need ${need})`) : bad(`${n} days (need ${need})`) } },
  { id: 'B2', level: 'SOFT', checked: 'unsourced', title: 'Squat or hinge, push and pull each trained on 2 or more days of a loading week when there are 3+ training days (ACSM 2-3 days per muscle group)',
    applies: c => (c.profile.training_days ?? []).filter(d => d.available).length >= 3 && c.persona.slots.trainingExperience !== 'beginner',
    check: c => { const groups: [string, string[]][] = [['legs', ['knee_dominant', 'single_leg', 'hip_hinge']], ['push', ['horizontal_push', 'vertical_push']], ['pull', ['horizontal_pull', 'vertical_pull']]]; const bads: string[] = []; const days: string[] = []
      for (const w of loading(c)) for (const [g, ps] of groups) { const n = w.days.filter(d => d.exercises.some(e => !isPrimer(e.name) && ps.includes(entry(e.name)?.movement_pattern ?? ''))).length; if (w.week_number === (loading(c)[1] ?? loading(c)[0]).week_number) days.push(`${g} ${n}d`); if (n < 2) bads.push(`w${w.week_number} ${g} ${n}d`) }
      return bads.length ? bad(cap(bads, 3)) : ok(days.join(', ')) } },
  { id: 'B3', level: 'SOFT', checked: 'unreadable', title: 'At least 48 hours between sessions loading the same muscle group: no main (tier-1) lift of one pattern on consecutive days',
    applies: c => c.persona.slots.startPreference !== 'move_more',
    check: c => { const out: string[] = []; for (const w of loading(c)) { const order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']; const byDay = new Map(w.days.map(d => [d.day, new Set(d.exercises.filter(e => entry(e.name)?.mechanics_tier === 'tier1_compound').map(e => entry(e.name)!.movement_pattern))])); for (let i = 0; i < 6; i++) { const a = byDay.get(order[i]), b = byDay.get(order[i + 1]); if (a && b) for (const p of a) if (b.has(p)) out.push(`w${w.week_number} ${order[i].slice(0, 3)}-${order[i + 1].slice(0, 3)} ${p}`) } }
      return out.length ? bad(`${new Set(out.map(x => x.split(' ').slice(1).join(' '))).size} pairs: ${cap(out, 3)}`) : ok('none on consecutive days') } },
  { id: 'B4', level: 'SOFT', checked: 'unreadable', reportOnly: true, title: 'REPORT-ONLY: each printed week-to-week step of a lift inside a block, against the 2-10% per progression step the ACSM 2009 stand gives for a lift once 1-2 reps over target (not a weekly cap; the stand is not publicly readable, and a printed plan cannot show the reps-over-target trigger)',
    applies: c => c.persona.slots.startPreference !== 'move_more',
    check: c => { const out: string[] = []; let worst = 0; for (let i = 1; i < c.weeks.length; i++) { const a = c.weeks[i - 1], b = c.weeks[i]; if (a.is_deload || b.is_deload || (a as { isCalibrationWeek?: boolean }).isCalibrationWeek || (a as { block_number?: number }).block_number !== (b as { block_number?: number }).block_number) continue
        for (const d of b.days) { const p = a.days.find(x => x.day === d.day); if (!p) continue; for (const e of d.exercises) { const before = p.exercises.find(x => x.name === e.name)?.suggested_load_kg ?? 0, now = e.suggested_load_kg ?? 0; if (before > 0 && now > before) { const pct = (now / before - 1) * 100; worst = Math.max(worst, pct); if (pct > 10.5 && now - before > 2.5) out.push(`w${b.week_number} ${e.name} +${pct.toFixed(0)}%`) } } } }
      return out.length ? bad(`${out.length} printed steps over 10% (largest +${worst.toFixed(0)}%): ${cap(out, 3)}`) : ok(`largest printed step ${worst.toFixed(1)}%`) } },
  { id: 'B5', level: 'SOFT', checked: 'unreadable', title: 'Rest between sets: a main lift at 6 reps or fewer rests 2 minutes or more; one at 8-12 reps 60 seconds or more (ACSM 2009, NSCA)',
    applies: c => c.persona.slots.startPreference !== 'move_more',
    check: c => { const out: string[] = []; let n = 0; for (const { w, e } of allExercises(c)) { const x = entry(e.name); if (!x || w.is_deload || x.mechanics_tier !== 'tier1_compound' || e.rest === 'alternate') continue; const r = repsRange(e.reps), rest = restSeconds(e.rest); if (!r || rest == null) continue; n++; const need = r[1] <= 6 ? 120 : 60; if (rest < need) out.push(`${e.name} ${e.reps} reps rest ${rest}s (need ${need})`) }
      return out.length ? bad(`${new Set(out).size} of ${n} main-lift prescriptions: ${cap(out, 3)}`) : ok(`${n} main-lift prescriptions`) } },
  { id: 'B6', level: 'SOFT', checked: 'unreadable', title: 'A beginner\'s loaded working sets are 6-20 reps (ACSM novice 8-12 RM, light/endurance work 15 or more); the share in 8-12 is reported',
    applies: c => c.persona.slots.trainingExperience === 'beginner' && c.persona.slots.equipment !== 'bodyweight',
    check: c => { const out: string[] = []; let n = 0, inMid = 0; for (const { w, e } of allExercises(c)) { const x = entry(e.name); if (!x || w.is_deload || isPrimer(e.name) || !(e.suggested_load_kg ?? 0) || x.prescription_type !== 'reps') continue; const r = repsRange(e.reps); if (!r) continue; n++; inMid += r[1] <= 12 ? 1 : 0; if (r[0] < 6 || r[1] > 20) out.push(`${e.name} ${e.reps}`) }
      return out.length ? bad(`${new Set(out).size} of ${n}: ${cap(out, 3)}`) : ok(`${n} loaded prescriptions, ${Math.round(inMid / Math.max(1, n) * 100)}% at 12 reps or fewer`) } },
  { id: 'B7', level: 'SOFT', checked: 'unreadable', title: 'A deload week is lighter than the week before: total weight lifted lower (NSCA, periodization)',
    applies: c => c.weeks.some(w => w.is_deload),
    check: c => { const vol = (w: MesocycleWeek) => w.days.reduce((a, d) => a + d.exercises.reduce((b, e) => b + (e.sets ?? 0) * (e.suggested_load_kg ?? 0) * (repsRange(e.reps)?.[0] ?? 0), 0), 0); const out: string[] = []; for (let i = 1; i < c.weeks.length; i++) if (c.weeks[i].is_deload && vol(c.weeks[i - 1]) > 0 && vol(c.weeks[i]) >= vol(c.weeks[i - 1])) out.push(`w${c.weeks[i].week_number}`)
      return out.length ? bad(`not lighter: ${out.join(', ')}`) : ok(`${c.weeks.filter(w => w.is_deload).length} deloads, each lighter`) } },
  { id: 'B8', level: 'SOFT', checked: 'unreadable', title: 'Every lifting day opens with a warm-up of 5 minutes or more (ACSM 5-10 minutes)',
    applies: c => c.persona.slots.startPreference !== 'move_more',
    check: c => { const mins = (d: { warmup?: { total_seconds?: number; general?: { duration_seconds?: number }[]; mobility?: { duration_seconds?: number }[] } }) => (d.warmup?.total_seconds ?? ([...(d.warmup?.general ?? []), ...(d.warmup?.mobility ?? [])].reduce((a, x) => a + (x.duration_seconds ?? 60), 0))) / 60; const out: string[] = []; let low = 99; for (const w of loading(c)) for (const d of lifting(w)) { const m = mins(d as never); low = Math.min(low, m); if (m < 4.5) out.push(`w${w.week_number} ${d.day} ${m.toFixed(1)} min`) }
      return out.length ? bad(`${out.length} days under 5 min (shortest ${low.toFixed(1)}): ${cap(out, 2)}`) : ok(`shortest warm-up ${low.toFixed(1)} min`) } },
  { id: 'B9', level: 'SOFT', checked: 'unsourced', title: 'A session never runs over, and reaches, the time the person asked for (a 90-second rounding tolerance either side)',
    applies: c => c.persona.slots.startPreference !== 'move_more',
    check: c => { const lo = getSessionMinimumSeconds(c.profile.session_duration_preference as never), hi = getSessionMaximumSeconds(c.profile.session_duration_preference as never); const out: string[] = []; let a = 1e9, b = 0; for (const w of loading(c)) for (const d of lifting(w)) { const s = estimateDaySeconds(d); a = Math.min(a, s); b = Math.max(b, s); if (s < lo - 90 || s > hi + 90) out.push(`w${w.week_number} ${d.day} ${(s / 60).toFixed(0)} min`) }
      return out.length ? bad(`${out.length} off (asked ${lo / 60}-${hi / 60}): ${cap(out, 3)}`) : ok(`${(a / 60).toFixed(0)}-${(b / 60).toFixed(0)} min (asked ${lo / 60}-${hi / 60})`) } },
  { id: 'B10', level: 'SOFT', checked: 'read', title: 'From 65: muscle strength work on at least 2 days a week, and balance work in the week (UK CMO 2019: "activities aimed at improving or maintaining muscle strength, balance and flexibility on at least 2 days a week"). Strength days that follow each other are noted, never failed',
    applies: c => (c.profile.age ?? 0) >= 65,
    check: c => { const w = loading(c)[1] ?? loading(c)[0]; const days = lifting(w).map(d => d.day); const order = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']; const consec = days.filter(d => days.includes(order[order.indexOf(d) + 1])).length; const balance = w.days.some(d => d.exercises.some(e => /balance|single[- ]leg stand|tandem|heel[- ]to[- ]toe|clock reach/i.test(e.name) || entry(e.name)?.movement_pattern === 'balance')) || w.days.some(d => [...(d.warmup?.general ?? []), ...(d.warmup?.mobility ?? [])].some(x => /balance|tandem|single[- ]leg stand/i.test(x.name)))
      const probs = [days.length < 2 ? `${days.length} strength days` : '', balance ? '' : 'no balance work'].filter(Boolean); const note = consec ? ` (note, not judged: ${consec} strength days follow each other; the CMO wording has no non-consecutive rule)` : ''; return probs.length ? bad(probs.join(', ') + note) : ok(`${days.length} strength days, balance work present${note}`) } },
  { id: 'B11', level: 'SOFT', checked: 'unreadable', title: 'From 65: 8-10 exercises across the major muscle groups in a session (ACSM/AHA 2007)',
    applies: c => (c.profile.age ?? 0) >= 65,
    check: c => { const w = loading(c)[1] ?? loading(c)[0]; const counts = lifting(w).map(d => d.exercises.filter(e => !isPrimer(e.name)).length); const lo = Math.min(...counts); return lo >= 8 ? ok(`${counts.join('/')} exercises a session`) : bad(`${counts.join('/')} exercises a session (need 8-10)`) } },
  { id: 'B12', level: 'SOFT', checked: 'read', reportOnly: true, title: 'REPORT-ONLY: the cardio and walks the plan itself prescribes in a loading week, beside the UK CMO / WHO TOTAL weekly activity (150 minutes for adults, an average of 60 a day for young people). The guideline counts all activity, not what an app prescribes, so a short figure here is never a breach',
    applies: c => c.persona.slots.startPreference !== 'move_more' && !isPregnant(c.profile),
    check: c => { const w = loading(c)[1] ?? loading(c)[0]; const planned = w.days.reduce((a, d) => a + (d.recommendedCardio?.duration ?? 0) + (d.plannedActivity?.duration ?? 0), 0); const sport = (c.profile.concurrent_activities ?? []).length ? 'plus sport' : ''; const need = (c.profile.age ?? 99) < 19 ? 420 : 150; return planned >= need ? ok(`${planned} min planned ${sport}`) : bad(`${planned} min planned in a loading week (need ${need}) ${sport}`) } },
  { id: 'B13', level: 'SOFT', checked: 'unsourced', title: 'With a heart or blood-pressure condition or diabetes: cardio at moderate effort (RPE 6 or lower) until cleared (ACSM GETP pre-participation screening)',
    applies: c => hasHealthCondition(c.profile) && !isPregnant(c.profile),
    check: c => { const top = Math.max(0, ...c.weeks.flatMap(w => w.days.map(d => d.recommendedCardio?.targetRpe ?? d.plannedActivity?.targetRpe ?? 0))); return top > 6 ? bad(`cardio up to RPE ${top}`) : ok(`cardio up to RPE ${top}`) } },
  { id: 'B14', level: 'SOFT', checked: 'unsourced', title: 'Weekly working sets per major pattern in a loading week are 6 or more (a floor, not a target)',
    applies: c => (c.profile.training_days ?? []).filter(d => d.available).length >= 3,
    check: c => { const w = loading(c)[1] ?? loading(c)[0]; const sets = (ps: string[]) => w.days.reduce((a, d) => a + d.exercises.filter(e => !isPrimer(e.name) && ps.includes(entry(e.name)?.movement_pattern ?? '')).reduce((b, e) => b + (e.sets ?? 0), 0), 0); const g = { push: sets(['horizontal_push', 'vertical_push']), pull: sets(['horizontal_pull', 'vertical_pull']), legs: sets(['knee_dominant', 'single_leg', 'hip_hinge']) }; const low = Object.entries(g).filter(([, n]) => n < 6).map(([k, n]) => `${k} ${n}`); return low.length ? bad(`${low.join(', ')} (of push ${g.push}, pull ${g.pull}, legs ${g.legs})`) : ok(`push ${g.push}, pull ${g.pull}, legs ${g.legs}`) } },

  // ===== C. NUTRITION (SOFT) =====
  { id: 'C1', level: 'SOFT', checked: 'read', title: 'Protein at least 1.4 g per kg of body weight a day (ISSN 2017: 1.4-2.0 g/kg is a MINIMUM for exercising people, more when restricting energy). Nothing above it is a breach. For BMI over 30 it passes on either the real weight or the weight at BMI 25',
    applies: c => !!c.targets && !isPregnant(c.profile),
    check: c => { const kg = c.profile.weight_kg!; const h = c.profile.height_cm! / 100; const ref = kg / (h * h) > 30 ? 25 * h * h : kg; const g = c.targets!.protein / kg, gr = c.targets!.protein / ref; const inside = (x: number) => x >= 1.4; const txt = `${g.toFixed(2)} g/kg of ${kg} kg` + (ref !== kg ? `, ${gr.toFixed(2)} g/kg of the ${ref.toFixed(0)} kg reference` : '') + (g > 2.2 ? ' (above 2.2: not a breach, ISSN gives 2.0 as a minimum)' : ''); return inside(g) || inside(gr) ? ok(txt) : bad(txt) } },
  { id: 'C2', level: 'SOFT', checked: 'unreadable', title: 'Fat 20-35% of energy (Acceptable Macronutrient Distribution Range, quoted by ACSM/AND/DC 2016)',
    applies: c => !!c.targets,
    check: c => { const p = (c.targets!.fat * 9) / c.targets!.calories * 100; return p >= 20 && p <= 35 ? ok(`${p.toFixed(0)}%`) : bad(`${p.toFixed(0)}%`) } },
  { id: 'C3', level: 'SOFT', checked: 'unreadable', title: 'Carbohydrate at least 3 g per kg for someone training 3 or more days a week (ACSM/AND/DC 2016: 3-5 g/kg for light training)',
    applies: c => !!c.targets && (c.profile.training_days ?? []).filter(d => d.available).length >= 3 && !(c.profile.dietary_preferences ?? []).some(p => /keto|low-carb/.test(p)),
    check: c => { const kg = c.profile.weight_kg!; const h = c.profile.height_cm! / 100; const base = kg / (h * h) > 30 ? 25 * h * h : kg; const g = c.targets!.carbs / base; return g >= 3 ? ok(`${g.toFixed(1)} g/kg`) : bad(`${g.toFixed(1)} g/kg (${c.targets!.carbs} g)`) } },
  { id: 'C4', level: 'SOFT', checked: 'read', title: 'A fat-loss deficit of no more than about 1 kg a week: 1,000 kcal under maintenance (NHS: 0.5-1 kg a week)',
    applies: c => c.persona.slots.fitnessGoal === 'fat_loss' && !!c.targets && !!c.tdee,
    check: c => { const gap = c.tdee! - c.targets!.calories; return gap <= 1000 ? ok(`${gap} kcal under maintenance (about ${(gap * 7 / 7700).toFixed(2)} kg a week)`) : bad(`${gap} kcal under maintenance`) } },
  { id: 'C5', level: 'SOFT', checked: 'unsourced', title: 'Energy not below 1,200 kcal (women) or 1,500 kcal (men) without supervision',
    applies: c => !!c.targets,
    check: c => { const floor = c.profile.gender === 'female' ? 1200 : 1500; return c.targets!.calories >= floor ? ok(`${c.targets!.calories} kcal (floor ${floor})`) : bad(`${c.targets!.calories} kcal (floor ${floor})`) } },
  { id: 'C6', level: 'SOFT', checked: 'read', title: 'Five portions (400 g) of fruit and vegetables a day (NHS 5 A DAY), counted from the week\'s ingredient lines in grams',
    applies: c => !!c.meals,
    check: c => { const per = c.meals!.days.map(d => d.meals.reduce((a, m) => a + m.lines.filter(l => FRUIT_VEG.test(l)).reduce((b, l) => b + grams(l), 0), 0)); const avg = per.reduce((a, b) => a + b, 0) / per.length; return avg >= 400 ? ok(`${avg.toFixed(0)} g a day`) : bad(`${avg.toFixed(0)} g a day (lowest day ${Math.min(...per).toFixed(0)} g)`) } },
  { id: 'C7', level: 'SOFT', checked: 'read', title: 'Red and processed meat averages no more than 70 g a day, cooked weight (NHS: over 90 g cooked a day, cut down to 70 g, averaged over days). Raw weights are converted with the app\'s own food table where it has a cooked figure; where it has none the verdict is report-only',
    applies: c => !!c.meals,
    check: c => { const per = c.meals!.days.map(d => d.meals.reduce((a, m) => { for (const l of m.lines.filter(isRedMeat)) { const r = redMeatCooked(l); a.known += r.known; a.unknown += r.unknown } return a }, { known: 0, unknown: 0 })); const n = per.length
      const low = per.reduce((a, x) => a + x.known, 0) / n, high = per.reduce((a, x) => a + x.known + x.unknown, 0) / n, unk = per.reduce((a, x) => a + x.unknown, 0) / n
      if (high <= 70) return ok(`${low.toFixed(0)}-${high.toFixed(0)} g a day`)
      if (low > 70) return bad(`${low.toFixed(0)} g a day cooked${unk > 0 ? `, at least (${unk.toFixed(0)} g a day more has no cooked figure in the food table)` : ''}`)
      return { ok: false, reportOnly: true, numbers: `between ${low.toFixed(0)} and ${high.toFixed(0)} g a day: ${unk.toFixed(0)} g a day of it (raw mince, a food with no stated state) has no cooked conversion in the app's food table, so this is not judged` } } },
  { id: 'C8', level: 'SOFT', checked: 'read', title: 'Pregnant: no more than 2 portions of oily fish in the week (NHS)',
    applies: c => isPregnant(c.profile) && !!c.meals,
    check: c => { const n = c.meals!.days.reduce((a, d) => a + d.meals.filter(m => [m.name, ...m.lines].some(t => OILY.test(t))).length, 0); return n <= 2 ? ok(`${n} oily-fish meals`) : bad(`${n} oily-fish meals in the week`) } },
  { id: 'C9', level: 'SOFT', checked: 'unsourced', title: 'The week of meals lands within 10% of the day\'s calorie target on every day (the app\'s own band; not a published standard)',
    applies: c => !!c.meals && !!c.targets,
    check: c => { const off = c.meals!.days.filter(d => Math.abs(d.totals.calories / c.targets!.calories - 1) > 0.10); return off.length ? bad(`${off.length} of 7 days off (${off.map(d => (d.totals.calories / c.targets!.calories * 100 - 100).toFixed(0) + '%').join(', ')})`) : ok(`7 of 7 days within 10%`) } },
]

export const RULE_IDS = RULES.map(r => r.id)
