// ---------------------------------------------------------------------------
// test:why-in-plan — "WHY IT'S IN YOUR PLAN" SAYS WHY IT IS IN *HIS* PLAN (beta prep batch 3, 3 Dec 2026).
// An injury-written catalogue note is a reason only when that injury is on his list; otherwise the reason comes from
// the slot (his swap, the main lift, warm-up prep, balance for his age), or the note when it assumes nothing.
// verify:why-in-plan reads the box on a real screen.
// ---------------------------------------------------------------------------
import { whyInYourPlan, injuryWrittenNote } from '../src/lib/why-in-plan'
import { EXERCISE_DATABASE, getExerciseEntry } from '../src/lib/exercise-db'
import type { UserProfile } from '../src/lib/types'

let failures = 0, ran = 0
const check = (name: string, ok: boolean, detail?: unknown) => { ran++; if (ok) console.log(`  ok: ${name}`); else { failures++; console.log(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`) } }
const g = (n: string) => getExerciseEntry(n)!
const who = (injuries: string[] = [], age = 35, exp = 'intermediate') => ({ injuries, age, training_experience: exp }) as unknown as UserProfile
const INJURY = /sprain|injur(?!y risk)|rehab|after (?:a|an|your) |surgery|\bpain\b|\bsore\b|physio/i

console.log('\n1. The lead\'s case: Single-Leg Balance Hold')
{
  const him = whyInYourPlan(g('Single-Leg Balance Hold'), { tier: 'tier_3_accessory' } as never, who())
  check(`a man with no ankle injury is not told about a sprain: "${him}"`, !!him && !/sprain|ankle/i.test(him), him)
  const ankle = whyInYourPlan(g('Single-Leg Balance Hold'), {}, who(['ankles']))
  check(`with his ankle on the list, it says so and keeps the note: "${ankle}"`, !!ankle && /your ankle/.test(ankle) && /sprain/.test(ankle), ankle)
  const older = whyInYourPlan(g('Single-Leg Balance Hold'), {}, who([], 70))
  check(`at 70, balance for his age: "${older}"`, !!older && /balance/i.test(older) && /your age/.test(older), older)
}

console.log('\n2. The reason comes from the slot first')
check('his own swap says so', whyInYourPlan(g('Dumbbell Rows'), { swapped_for: 'Barbell Rows' } as never, who()) === 'You swapped it in, in place of Barbell Rows.')
check('the day\'s main lift says so', /main lift of the day/.test(whyInYourPlan(g('Barbell Squats'), { tier: 'tier_1_primary' } as never, who()) ?? ''))
check('a warm-up drill says it is warm-up prep', /part of the warm-up/i.test(whyInYourPlan(g('Prone Y-T Raises'), {}, who()) ?? ''))
check('an ordinary accessory keeps its own note', whyInYourPlan(g('Lateral Raises'), {}, who()) === g('Lateral Raises').coach_note_swap)

console.log('\n3. No injury-written note reaches someone without that injury, across the whole catalogue')
{
  // THE TAG, NOT A WORD LIST (the lead's review, 3 Dec 2026: "tennis-elbow tendon" and "stops hurting" slipped a regex).
  // Every note is held to its tag: a tagged note says it was written for an injury, and no untagged note leaks one.
  const written = EXERCISE_DATABASE.filter(e => injuryWrittenNote(e))
  check(`twelve notes are tagged as written for an injury (${written.length}), each with a joint to match it to`, written.length === 12 && written.every(e => (e.indicated_joints ?? []).length > 0), written.map(e => [e.name, e.indicated_joints]))
  check('...including the two a regex missed', injuryWrittenNote(g('Eccentric Wrist Extension')) && injuryWrittenNote(g('Isometric Grip Squeeze')))
  check('a note about preventing injury is not tagged (Nordic curl)', !injuryWrittenNote(g('Nordic Hamstring Curl')))
  const leaks = EXERCISE_DATABASE.filter(e => !e.retired).map(e => ({ n: e.name, w: whyInYourPlan(e, {}, who()) })).filter(x => x.w && (INJURY.test(x.w) || EXERCISE_DATABASE.some(t => t.coach_note_for_injury && t.coach_note_swap && x.w!.includes(t.coach_note_swap))))
  check('with no injuries, no exercise\'s reason speaks of an injury, rehab, pain or a sprain', leaks.length === 0, leaks.slice(0, 4))
  const knee = whyInYourPlan(g('Spanish Squat'), {}, who(['knees']))
  check(`a knee drill for a man with knees on his list says so: "${knee}"`, !!knee && /your knee/.test(knee) && /rehab/.test(knee), knee)
  check('...and for a man without, it is not shown as rehab', !INJURY.test(whyInYourPlan(g('Spanish Squat'), {}, who()) ?? ''))
}

check('an exercise not in his plan (opened from history or a search) gets no reason at all', whyInYourPlan(g('Lateral Raises'), null, who()) === null && whyInYourPlan(g('Barbell Squats'), undefined, who()) === null)

console.log(`\n${ran} checks ran`)
if (failures > 0) { console.log(`${failures} FAILED`); process.exit(1) }
console.log('The reason is his.')
