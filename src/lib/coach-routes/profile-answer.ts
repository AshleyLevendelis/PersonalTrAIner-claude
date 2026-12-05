// ---------------------------------------------------------------------------
// TEN PROFILE ANSWERS, FROM THE CHAT (Batch 2 item 3, 4 Dec 2026; the app inventory GAP-PRO-04: experience, recovery,
// conditioning, activity level, step target, meals per day, snacks, cooking time, cuisines and breakfast style were
// screen only). One planner for all ten:
//   - THE VALUE IS HIS: backed by his own words (an option's own label or a plain synonym of it, a number for the step
//     target and meals a day, yes or no for snacks, cuisine names). The model's choice is a hint; anything his words do
//     not back is asked about with Profile's own option labels, nothing offered.
//   - PROFILE'S OWN OPTIONS AND WRITER: the option lists Profile draws (onboarding-slots), and on Apply the chat runs
//     what Profile's savePatch runs (the profile update, the screens following, and the rebuild offer Profile raises
//     for experience, recovery and conditioning: his ruling 8 Nov 2026, "Offer a rebuild").
// ---------------------------------------------------------------------------
import {
  EXPERIENCE_OPTIONS, RECOVERY_OPTIONS, CONDITIONING_PREF_OPTIONS, ACTIVITY_OPTIONS, MEALS_PER_DAY_OPTIONS,
  COOKING_TIME_OPTIONS, FAVORITE_CUISINE_OPTIONS, BREAKFAST_STYLE_OPTIONS,
} from '../onboarding-slots'
import type { UserProfile } from '../types'
import { STEP_TARGET_MIN, STEP_TARGET_MAX } from '../steps-target'
import { pickTheTarget } from './water-target'

const PROFILE_ANSWER_FIELDS = ['experience', 'recovery', 'conditioning', 'activity_level', 'step_target', 'meals_per_day', 'snacks', 'cooking_time', 'cuisines', 'breakfast_style'] as const
type ProfileAnswerField = typeof PROFILE_ANSWER_FIELDS[number]

const LABEL: Record<ProfileAnswerField, string> = {
  experience: 'experience', recovery: 'recovery capacity', conditioning: 'conditioning preference', activity_level: 'activity level',
  step_target: 'daily step target', meals_per_day: 'meals a day', snacks: 'snacks', cooking_time: 'cooking time', cuisines: 'favourite cuisines',
  breakfast_style: 'breakfast style',
}

type Opt = { value: string | number; label: string }
/** Plain words that back an option, beside its own label (lower case, whole words). */
const SYNONYMS: Record<string, string[]> = {
  beginner: ['beginner', 'new to', 'just starting', 'starting out', 'never trained'],
  novice: ['some experience', 'novice', 'a bit of experience'],
  intermediate: ['experienced', 'intermediate', 'a few years', 'couple of years'],
  advanced: ['advanced', 'many years', 'years of training'],
  low: ['stretched thin', 'low', 'not sleeping', 'not sleeping well', 'not recovering', 'poor sleep', 'sleeping badly', 'stressed', 'exhausted', 'run down'],
  moderate: ['getting by', 'moderate', 'average'],
  high: ['well rested', 'high', 'sleeping well', 'recovering well'],
  love: ['love it', 'love cardio', 'more cardio', 'enjoy cardio', 'like cardio'],
  tolerate: ["it's fine", 'fine with cardio', "don't mind cardio", 'tolerate'],
  avoid: ['not for me', 'hate cardio', 'less cardio', 'avoid cardio', 'minimum cardio', 'no cardio', "don't like cardio"],
  sedentary: ['sedentary', 'desk job', 'sit all day', 'not very active'],
  light: ['lightly active', 'light'],
  active: ['very active', 'physical job', 'on my feet all day', 'on the move all day'],
  quick: ['quick', 'fast meals', 'no time to cook', '15 minutes', 'simple meals'],
  loves_cooking: ['happy to cook', 'love cooking', 'enjoy cooking', 'like to cook', 'proper recipes'],
  quick_cold: ['quick & cold', 'quick and cold', 'cold breakfast', 'cereal', 'yoghurt', 'smoothie'],
  cooked: ['cooked breakfast', 'cooked', 'eggs for breakfast', 'hot breakfast'],
  skip: ['skip breakfast', 'usually skip', 'no breakfast', "don't eat breakfast"],
}

function optionsFor(field: ProfileAnswerField): Opt[] {
  switch (field) {
    case 'experience': return EXPERIENCE_OPTIONS
    case 'recovery': return RECOVERY_OPTIONS
    case 'conditioning': return CONDITIONING_PREF_OPTIONS
    case 'activity_level': return ACTIVITY_OPTIONS
    case 'meals_per_day': return MEALS_PER_DAY_OPTIONS
    case 'cooking_time': return COOKING_TIME_OPTIONS
    case 'breakfast_style': return BREAKFAST_STYLE_OPTIONS
    default: return []
  }
}

const has = (t: string, phrase: string) => new RegExp(`(?:^|[^a-z])${phrase.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:$|[^a-z])`).test(t)
/**
 * SAID AND MEANT (the lead's review, 5 Dec 2026): a phrase backs an option only where he says it, not where he denies
 * it. "I'm not new to this", "not a beginner any more", "never been advanced": each occurrence with a no, not, never or
 * n't in the three words before it, or "any more" / "anymore" / "no longer" after it, is not a backing.
 */
function says(t: string, phrase: string): boolean {
  const re = new RegExp(`(?:^|[^a-z])(${phrase.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=$|[^a-z])`, 'g')
  for (const m of t.matchAll(re)) {
    const before = t.slice(0, m.index! + m[0].length - m[1].length)
    const after = t.slice(m.index! + m[0].length)
    const negatedBefore = /\b(?:not|no|never|isn't|aren't|wasn't|ain't|nothing)\s+(?:(?:a|an|the|really|very|that|so|quite|too|exactly|at all)\s+){0,2}$|n't\s+(?:(?:a|an|the|really|very|that|so|quite|too)\s+){0,2}$/.test(before)
    const negatedAfter = /^\s*(?:any ?more|no longer)\b/.test(after)
    if (!negatedBefore && !negatedAfter) return true
  }
  return false
}
const listOf = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`

/** A cuisines change as HE said it (add these / take these off), so Apply works it out from the list as it is THEN. */
export interface CuisineChange { add: string[]; remove: string[] }

/** The favourite cuisines after his change, from the list as it is now (case-insensitive, no repeats). */
export function applyCuisineChange(now: readonly string[] | null | undefined, c: CuisineChange): string[] {
  const list = [...(now ?? [])]
  const off = c.remove.map(x => x.toLowerCase())
  const kept = list.filter(x => !off.includes(x.toLowerCase()))
  return [...kept, ...c.add.filter(x => !kept.some(y => y.toLowerCase() === x.toLowerCase()))]
}

export type ProfileAnswerPlan =
  | { ok: true; field: ProfileAnswerField; patch: Partial<UserProfile>; before: Partial<UserProfile>; lead: string; rows: { field: string; before: string; after: string }[]; cuisines?: CuisineChange }
  | { ok: false; reason: string }

function currentWords(field: ProfileAnswerField, p: Partial<UserProfile>): string {
  switch (field) {
    case 'experience': return EXPERIENCE_OPTIONS.find(o => o.value === p.training_experience)?.label ?? 'not set'
    case 'recovery': return RECOVERY_OPTIONS.find(o => o.value === p.recovery_capacity)?.label ?? 'not set'
    case 'conditioning': return CONDITIONING_PREF_OPTIONS.find(o => o.value === p.conditioning_preference)?.label ?? 'not set'
    case 'activity_level': return ACTIVITY_OPTIONS.find(o => o.value === p.activity_level)?.label ?? 'not set'
    case 'step_target': return p.daily_step_target ? `${p.daily_step_target.toLocaleString('en-GB')} steps` : 'worked out from your activity level'
    case 'meals_per_day': return `${p.meals_per_day ?? 3} meals`
    case 'snacks': return p.include_snacks ? 'Yes' : 'No'
    case 'cooking_time': return COOKING_TIME_OPTIONS.find(o => o.value === (p.cooking_time_preference ?? 'moderate'))?.label ?? 'Moderate'
    case 'cuisines': return (p.favorite_cuisines ?? []).join(', ') || 'none'
    // Unset is said as unset (the lead's review): Profile's box SHOWS "Cooked" for an unset answer, nothing reads it as one.
    case 'breakfast_style': return BREAKFAST_STYLE_OPTIONS.find(o => o.value === p.breakfast_style)?.label ?? 'not set'
  }
}

const COLUMN: Record<ProfileAnswerField, keyof UserProfile> = {
  experience: 'training_experience', recovery: 'recovery_capacity', conditioning: 'conditioning_preference', activity_level: 'activity_level',
  step_target: 'daily_step_target', meals_per_day: 'meals_per_day', snacks: 'include_snacks', cooking_time: 'cooking_time_preference',
  cuisines: 'favorite_cuisines', breakfast_style: 'breakfast_style',
}

/** The card, or what to ask, for one answer: from the field the coach named, its value hint, and HIS words. */
export function planProfileAnswer(profile: Partial<UserProfile>, fieldRaw: unknown, valueHint: unknown, said: string | null | undefined): ProfileAnswerPlan {
  const field = PROFILE_ANSWER_FIELDS.find(f => f === fieldRaw)
  if (!field) return { ok: false, reason: 'Which setting do you want changed?' }
  const t = ` ${String(said ?? '').toLowerCase().replace(/[’]/g, "'")} `
  void valueHint // the model's value is never read: his words decide (kept in the signature for the tool's shape)
  const column = COLUMN[field]
  let next: unknown
  let nextWords = ''
  let cuisineChange: CuisineChange | undefined

  if (field === 'step_target') {
    const tt = t.replace(/(\d),(\d{3})/g, '$1$2')
    const all = [...tt.matchAll(/(\d{1,2}(?:[,.]\d{3})+|\d{3,6}|\d{1,2}(?:\.\d)?\s*k)\s*(?:steps?)?/g)].map(x => ({ at: x.index!, v: x[1] }))
    const m = pickTheTarget(tt, all)
    if (!m && all.length > 1 && /steps?|target|goal/.test(t)) return { ok: false, reason: `Which should your daily step target be: ${listOf(all.map(a => a.v))}?` }
    if (!m || !/steps?|target|goal/.test(t)) return { ok: false, reason: 'How many steps a day? Say a number, like 8,000.' }
    const raw = m.v.replace(/[,\s]/g, '')
    const n = /k$/.test(raw) ? Math.round(Number(raw.slice(0, -1)) * 1000) : Number(raw)
    if (!Number.isFinite(n) || n < STEP_TARGET_MIN || n > STEP_TARGET_MAX) return { ok: false, reason: `The app sets step targets between ${STEP_TARGET_MIN.toLocaleString('en-GB')} and ${STEP_TARGET_MAX.toLocaleString('en-GB')} a day.` }
    next = n; nextWords = `${n.toLocaleString('en-GB')} steps`
  } else if (field === 'meals_per_day') {
    const all = [...t.matchAll(/\b([234]|two|three|four)\s+meals?\b/g)].map(x => ({ at: x.index!, v: x[1] }))
    const m = pickTheTarget(t, all)
    if (!m && all.length > 1) return { ok: false, reason: `Which should it be: ${listOf(all.map(a => `${a.v} meals`))}?` }
    if (!m) return { ok: false, reason: `How many meals a day: ${listOf(MEALS_PER_DAY_OPTIONS.map(o => o.label))}?` }
    next = ({ two: 2, three: 3, four: 4 } as Record<string, number>)[m.v] ?? Number(m.v); nextWords = `${next} meals`
  } else if (field === 'snacks') {
    const no = /\b(?:no|without|drop|stop|remove|cut out|don't want|turn off)\b[^.]{0,20}\bsnacks?\b|\bsnacks?\s+off\b/.test(t)
    const yes = !no && /\b(?:add|with|include|want|turn on|have)\b[^.]{0,20}\bsnacks?\b|\bsnacks?\s+on\b/.test(t)
    if (!no && !yes) return { ok: false, reason: 'Snacks on or off?' }
    next = yes; nextWords = yes ? 'Yes' : 'No'
  } else if (field === 'cuisines') {
    // EACH CLAUSE ON ITS OWN (the lead's re-review: "add Thai and drop Italian" adds Thai and drops Italian). A cuisine
    // is taken off when its own clause has a removal word; else it is added.
    const cuisinesIn = (x: string) => FAVORITE_CUISINE_OPTIONS.filter(o => says(x, o.value.split(' /')[0].toLowerCase()) || says(x, o.label.split(' /')[0].toLowerCase())).map(o => o.value)
    const named = cuisinesIn(t)
    if (named.length === 0) return { ok: false, reason: `Which cuisines: ${listOf(FAVORITE_CUISINE_OPTIONS.map(o => o.label))}?` }
    const now = profile.favorite_cuisines ?? []
    // Taking one off needs a removal word: "add Thai, I'm not fussy" adds Thai (a bare "not" had taken it off).
    const REMOVAL = /\b(?:remove|drop|no more|take off|take out|delete|don't like|do not like|stop|get rid of)\b/
    // A REMOVAL CARRIES FORWARD (the lead's fourth review): "drop Italian and Thai", "I don't like Italian and Thai" and
    // "remove Thai, Indian and Italian" take every listed one off; an add word ("add", "I like", "want", "also") turns
    // the following items back into adds ("add Thai and drop Italian", "drop Italian and add Thai").
    // "keep", "still like", "is fine" and "but not" end a removal too (the lead's follow-up): "drop Italian but keep Thai".
    const ADDING = /\b(?:add|i like|i love|i'd like|want|also|include|put|with|keep|still like|is fine|are fine|but not)\b/
    const add: string[] = [], remove: string[] = []
    let removing = false
    for (const clause of t.split(/,|;|\band\b|\bbut(?! not)\b|\bthen\b|\bplus\b/)) {
      if (REMOVAL.test(clause)) removing = true
      else if (ADDING.test(clause)) removing = false
      for (const c of cuisinesIn(` ${clause} `)) (removing ? remove : add).push(c)
    }
    cuisineChange = { add: [...new Set(add.filter(c => !remove.includes(c)))], remove: [...new Set(remove)] }
    const list = applyCuisineChange(now, cuisineChange)
    next = list; nextWords = list.join(', ') || 'none'
  } else {
    const opts = optionsFor(field)
    // Each option by the LONGEST of its words he said; an option backed only by words inside another option's longer
    // phrase is not backed ("not sleeping well" is low recovery, never also "sleeping well").
    const hits = opts.map(o => ({ o, w: [o.label.toLowerCase(), ...(SYNONYMS[String(o.value)] ?? [])].filter(w => says(t, w)).sort((a, b) => b.length - a.length)[0] }))
      .filter((h): h is { o: Opt; w: string } => !!h.w)
    const backed = hits.filter(h => !hits.some(x => x !== h && x.w.length > h.w.length && x.w.includes(h.w))).map(h => h.o)
    // ONE OPTION HIS WORDS BACK, or he is asked (the lead's review, 5 Dec 2026: the model's choice never picks between
    // two he backed, and never stands in for one he did not).
    const pick = backed.length === 1 ? backed[0] : undefined
    if (!pick) return { ok: false, reason: `Which ${LABEL[field]}: ${listOf(opts.map(o => o.label))}?` }
    next = pick.value; nextWords = pick.label
  }

  const before = { [column]: profile[column] ?? null } as Partial<UserProfile>
  const was = currentWords(field, profile)
  if (field === 'snacks') {
    const on = next === true
    if (!!profile.include_snacks === on) return { ok: false, reason: `Snacks are already ${on ? 'on' : 'off'}.` }
    return { ok: true, field, patch: { include_snacks: on }, before, lead: `Turn snacks ${on ? 'on' : 'off'}? They're ${on ? 'off' : 'on'} now.`, rows: [{ field: 'Snacks', before: on ? 'Off' : 'On', after: on ? 'On' : 'Off' }] }
  }
  // An option's own label is quoted ("It's fine" would otherwise read as part of the sentence).
  const q = (w: string) => (optionsFor(field).length > 0 ? `"${w}"` : w)
  if (JSON.stringify(profile[column] ?? null) === JSON.stringify(next)) return { ok: false, reason: `Your ${LABEL[field]} is already ${q(nextWords)}.` }
  return {
    ok: true, field, patch: { [column]: next } as Partial<UserProfile>, before, ...(cuisineChange ? { cuisines: cuisineChange } : {}),
    lead: `Change your ${LABEL[field]} to ${q(nextWords)}? It's ${was === 'not set' ? 'not set' : q(was)} now.`,
    rows: [{ field: LABEL[field].charAt(0).toUpperCase() + LABEL[field].slice(1), before: was, after: nextWords }],
  }
}

export const PROFILE_ANSWER_WORDS = {
  done: (lead: string) => /^Turn snacks/.test(lead) ? lead.replace(/^Turn snacks (on|off)\?.*$/, 'Snacks are $1.') : lead.replace(/^Change your (.+?) to (.+?)\? It's .+ now\.$/, 'Your $1 is $2.'),
  failed: "That didn't save, so your profile is as it was.",
  undoStale: 'That setting has changed since, so I left it as it is.',
  /** Taken back, and what that did to Profile's rebuild offer (the lead's review, 5 Dec 2026). */
  undone: (lead: string, rebuild: 'withdrawn' | 'offered' | 'kept') => {
    const m = /^Change your (.+?) to .+?\? It's (.+) now\.$/.exec(lead)
    const back = m ? `Your ${m[1]} is back to ${m[2] === 'not set' ? 'not set' : m[2]}.` : 'That change was taken back.'
    if (rebuild === 'withdrawn') return `${back} The offer to rebuild your plan for the new answer is withdrawn.`
    if (rebuild === 'kept') return `${back} Your plan was rebuilt for the new answer; another rebuild offer is open, so this one was put back without offering a rebuild.`
    return `${back} Your plan was rebuilt for the new answer, so I've offered to rebuild it again for this one.`
  },
}
