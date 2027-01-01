// ---------------------------------------------------------------------------
// A SWAP TO A NAME THE CATALOGUE DOES NOT HAVE IS ANSWERED, NEVER A DEAD END (runs 7-10, H33, 18 Oct 2026).
//
// Sam asked the coach to swap an exercise for "Dumbbell Step-Up". The catalogue calls it "Step-Ups", the resolver
// found nothing, and the whole reply was "I don't have 'Dumbbell Step-Up' in the exercise library — try another name
// for it". This answers instead: the nearest catalogue names, the real alternatives for the exercise being swapped out
// that HIS kit and injuries allow (the swap sheet's own shortlist, getReplacementCandidates, so the coach cannot offer
// what the screen would refuse), each as a tap, and a tap to change the kit when none of it is what he has.
// docs/plans/runs-7-10-batch-1-safety.md.
// ---------------------------------------------------------------------------
import type { ExerciseResolution } from './set-parse'
import type { EquipmentAccess, UserProfile, WorkoutDay } from './types'
import { searchExerciseCatalogByWords, getExerciseEntry } from './exercise-db'
import { getReplacementCandidates } from './mesocycle-edit'
import { isEquipmentAllowed } from './exercise-plan'
import { swapHardStop } from './swap-advice'
import { getAppNow, getLocalDateString } from './dev-clock'

/**
 * Implement words a person puts in front of a movement that the catalogue's names leave out ("Dumbbell Step-Up" is
 * "Step-Ups"). Dropped only to FIND a lookalike name; whether its kit is his is the shortlist's question, not this.
 */
const IMPLEMENT_WORDS = /^(dumbbells?|db|barbells?|bb|kettlebells?|kb|cables?|machines?|bands?|banded|smith|weighted|bodyweight|bw)$/i

/**
 * Position words the catalogue's names leave out ("Seated Dumbbell Overhead Press" is "Dumbbell Shoulder Press").
 * Dropped to find a lookalike, like the implement words. Not "incline", "single-arm" or "close-grip": those name a
 * different exercise, and the catalogue keeps them.
 */
const POSITION_WORDS = /^(seated|standing)$/i

/** Words the catalogue uses for one movement under two names: each is searched for under the other too. */
const SAME_MOVEMENT: [RegExp, string][] = [[/\boverhead\b/i, 'shoulder'], [/\bshoulder\b/i, 'overhead']]

/** The implement a typed word names, as the catalogue's equipment lists spell it. */
const IMPLEMENT_EQUIPMENT: [RegExp, string][] = [
  [/^(dumbbells?|db)$/i, 'dumbbells'], [/^(kettlebells?|kb)$/i, 'kettlebell'], [/^(bands?|banded)$/i, 'resistance band'],
  [/^(barbells?|bb)$/i, 'barbell'], [/^cables?$/i, 'cable machine'],
]

/** The tap that asks for the kit change (the coach's propose_kit_change card follows on the next turn). */
export const KIT_CHIP = "That's not the kit I have"

export interface SwapNameFallback {
  /** The reply, with its taps in the chat's quick-reply tag. */
  text: string
  /** The alternatives offered, catalogue names his kit and injuries allow. */
  offered: string[]
  /** A catalogue name close to what he typed that he cannot have, said so rather than hidden. */
  ruledOut: string | null
  /** Why: his kit does not have what it needs, or his injuries, avoid list or experience keep it out (the pool's other stages). */
  ruledOutBy: 'kit' | 'injuries' | null
}

/**
 * THE DEDICATED TOOL FIRST (QA round 3, 8 Nov 2026; CSCS, mine). "Leg curl" matches seven entries and the search
 * hands them back A to Z, so a full gym was offered Dumbbell Leg Curl, the version written for somebody with
 * nothing but a dumbbell and a floor, ahead of the lying and seated machines. Among names that all match, the one
 * that needs the MOST kit is the one a coach gives somebody who has that kit: fewer equipment tiers can do it, so
 * it comes first. Only ever an order among lookalikes: what he cannot do is still filtered out below, so a home
 * trainee still gets the dumbbell one. Then the plainer name ("Lying Leg Curl" before "Iso-Lateral Kneeling Leg
 * Curl"). Every entry is ranked, rehab-indicated ones included: the generator's exemption (a band leg curl kept for a
 * knee) protects a PRESCRIPTION, and a typed "leg curl" with a gym full of machines is not a rehab request.
 */
const TIERS: EquipmentAccess[] = ['bodyweight', 'minimalist', 'home_gym', 'full_gym']
function toolOrder(name: string): { tiers: number; words: number } {
  const e = getExerciseEntry(name)
  if (!e) return { tiers: TIERS.length, words: name.split(/\s+/).length }
  return { tiers: TIERS.filter(t => isEquipmentAllowed(e, t)).length, words: name.split(/\s+/).length }
}

export function swapNameFallback(input: {
  typed: string
  oldExercise: string
  resolution: ExerciseResolution
  profile: UserProfile
  exclusions: string[]
  /** The day's lifts' patterns (dayLiftPatterns), as the screen's swap list is given them. */
  dayPatterns?: string[]
  day?: WorkoutDay
}): SwapNameFallback {
  const { typed, oldExercise, resolution, profile, exclusions, dayPatterns } = input
  const allowed = getReplacementCandidates(oldExercise, profile, exclusions, undefined, dayPatterns, input.day).map(c => c.exercise.name)
  const allowedSet = new Set(allowed.map(n => n.toLowerCase()))

  // Lookalike names: the resolver's own candidates, then the words search with the implement words dropped.
  const words = typed.split(/\s+/).filter(Boolean)
  const bare = words.filter(w => !IMPLEMENT_WORDS.test(w) && !POSITION_WORDS.test(w)).join(' ')
  // THE SAME MOVEMENT UNDER ITS OTHER NAME, and the implement she named first (live test, 19 Oct 2026). "Seated
  // Dumbbell Overhead Press" found nothing: "seated" stayed in the search and "overhead" never met "shoulder", so
  // Dumbbell Shoulder Press, the press she meant, was never offered.
  const variants = [bare, ...SAME_MOVEMENT.filter(([re]) => re.test(bare)).map(([re, other]) => bare.replace(re, other))]
  const namedKit = words.map(w => IMPLEMENT_EQUIPMENT.find(([re]) => re.test(w))?.[1]).filter((k): k is string => !!k)
  const usesNamedKit = (name: string) => namedKit.length > 0 && namedKit.some(k => getExerciseEntry(name)?.equipment.includes(k) === true)
  const lookalikes = [
    ...(resolution.resolution === 'ambiguous' ? resolution.candidates.map(c => c.name) : []),
    ...variants.filter(Boolean).flatMap(v => searchExerciseCatalogByWords(v, 10).map(e => e.name)),
  ].filter((n, i, all) => all.findIndex(m => m.toLowerCase() === n.toLowerCase()) === i)
    .filter(n => n.toLowerCase() !== oldExercise.toLowerCase())
    // Stable: the search's own order survives within each half.
    .map((n, i) => ({ n, i, kit: usesNamedKit(n) ? 0 : 1, tool: toolOrder(n) }))
    .sort((a, b) => a.kit - b.kit || a.tool.tiers - b.tool.tiers || a.tool.words - b.tool.words || a.i - b.i)
    .map(x => x.n)

  // A lookalike he CAN do is offered first even when it is a different movement: he asked for it by name, and the
  // swap card states what a cross-pattern swap costs the week before the tap (the swap path's own trade-off).
  // "Can do" is his kit and his hard stops (swapHardStop), never the pool the app picks from (his 28 Nov ruling; the review of
  // wave 1, 25 Dec 2026): that pool also leaves out what a first block would not start him on.
  const today = getLocalDateString(getAppNow(profile.id))
  const legal = (n: string) => { const e = getExerciseEntry(n); return !!e && !e.retired && !e.log_only && isEquipmentAllowed(e, profile) && swapHardStop(e, profile, exclusions, today) === null }
  // A MACHINE VERSION (4 Nov 2026, her "Machines swappable only") is judged as the lift it is a version of: the pool
  // holds catalogue lifts only, so asking it about "Pendulum Squat (Plate-Loaded)" told her an injury kept it out.
  const poolKey = (n: string) => { const e = getExerciseEntry(n); return (e && !e.log_only && e.parent ? e.parent : n).toLowerCase() }
  const near = lookalikes.filter(n => legal(poolKey(n)) || allowedSet.has(n.toLowerCase())).slice(0, 1)
  const ruledOut = near.length === 0 ? lookalikes[0] ?? null : null
  const ruledEntry = ruledOut ? getExerciseEntry(ruledOut) : undefined
  const ruledOutBy: SwapNameFallback['ruledOutBy'] = !ruledEntry ? null : isEquipmentAllowed(ruledEntry, profile) ? 'injuries' : 'kit'
  // The same-movement alternatives are listed on their own: a lookalike he asked for is not called a swap FOR the
  // exercise when it is a different movement.
  const alternatives = allowed
    .filter(n => !near.some(m => m.toLowerCase() === n.toLowerCase()) && n.toLowerCase() !== oldExercise.toLowerCase())
    .slice(0, near.length > 0 ? 2 : 3)
  const offered = [...near, ...alternatives]

  const opener = resolution.resolution === 'ambiguous'
    ? `"${typed}" could be a few things.`
    : `I don't have "${typed}" under that name.`
  const nearLine = near.length > 0
    ? ` The nearest I have is ${near[0]}.`
    : ruledOut ? ` The nearest I have is ${ruledOut}, ${ruledOutBy === 'kit' ? "and it needs kit your profile doesn't list" : 'and your injuries, exercises to avoid or experience keep it out'}.` : ''
  const list = (names: string[]) => names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`
  const listLine = alternatives.length > 0
    ? ` ${near.length > 0 ? 'Or, for' : 'For'} ${oldExercise}, these fit your kit and injuries: ${list(alternatives)}. Which one?`
    : near.length > 0 ? ' Want that one?'
    : ` Nothing else fits ${oldExercise} with your kit and injuries as they are.`
  // Every name here is a catalogue name, and no catalogue name holds "]" or "|" (the tag ends at the first "]" and
  // splits on "|"): test:swap-name-fallback holds that over the whole catalogue.
  const chips = [...offered.map(n => `Swap ${oldExercise} for ${n}`), KIT_CHIP]
  return {
    text: `${opener}${nearLine}${listLine}\n[QUICK_REPLIES: ${chips.map(c => `"${c}"`).join(' | ')}]`,
    offered,
    ruledOut,
    ruledOutBy,
  }
}
