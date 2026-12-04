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
  moderate: ['getting by', 'moderate', 'okay', 'ok', 'average'],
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
const listOf = (xs: string[]) => xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`

export type ProfileAnswerPlan =
  | { ok: true; field: ProfileAnswerField; patch: Partial<UserProfile>; before: Partial<UserProfile>; lead: string; rows: { field: string; before: string; after: string }[] }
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
    case 'breakfast_style': return BREAKFAST_STYLE_OPTIONS.find(o => o.value === (p.breakfast_style ?? 'cooked'))?.label ?? 'Cooked'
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
  const hint = String(valueHint ?? '').toLowerCase()
  const column = COLUMN[field]
  let next: unknown
  let nextWords = ''

  if (field === 'step_target') {
    const m = /(\d{1,2}(?:[,.]\d{3})+|\d{3,6}|\d{1,2}(?:\.\d)?\s*k)\s*(?:steps?)?/.exec(t.replace(/(\d),(\d{3})/g, '$1$2'))
    if (!m || !/steps?|target|goal/.test(t)) return { ok: false, reason: 'How many steps a day? Say a number, like 8,000.' }
    const raw = m[1].replace(/[,\s]/g, '')
    const n = /k$/.test(raw) ? Math.round(Number(raw.slice(0, -1)) * 1000) : Number(raw)
    if (!Number.isFinite(n) || n < 1000 || n > 40000) return { ok: false, reason: 'Step targets are set between 1,000 and 40,000 a day here. Tell me a number in that range.' }
    next = n; nextWords = `${n.toLocaleString('en-GB')} steps`
  } else if (field === 'meals_per_day') {
    const m = /\b([234]|two|three|four)\s+meals?\b/.exec(t)
    if (!m) return { ok: false, reason: `How many meals a day: ${listOf(MEALS_PER_DAY_OPTIONS.map(o => o.label))}?` }
    next = ({ two: 2, three: 3, four: 4 } as Record<string, number>)[m[1]] ?? Number(m[1]); nextWords = `${next} meals`
  } else if (field === 'snacks') {
    const no = /\b(?:no|without|drop|stop|remove|cut out|don't want|turn off)\b[^.]{0,20}\bsnacks?\b|\bsnacks?\s+off\b/.test(t)
    const yes = !no && /\b(?:add|with|include|want|turn on|have)\b[^.]{0,20}\bsnacks?\b|\bsnacks?\s+on\b/.test(t)
    if (!no && !yes) return { ok: false, reason: 'Snacks on or off?' }
    next = yes; nextWords = yes ? 'Yes' : 'No'
  } else if (field === 'cuisines') {
    const named = FAVORITE_CUISINE_OPTIONS.filter(o => has(t, o.value.split(' /')[0].toLowerCase()) || has(t, o.label.split(' /')[0].toLowerCase())).map(o => o.value)
    if (named.length === 0) return { ok: false, reason: `Which cuisines: ${listOf(FAVORITE_CUISINE_OPTIONS.map(o => o.label))}?` }
    const now = profile.favorite_cuisines ?? []
    const removing = /\b(?:remove|drop|no more|take off|not|don't like|stop)\b/.test(t)
    const lower = named.map(c => c.toLowerCase())
    const list = removing ? now.filter(c => !lower.includes(c.toLowerCase())) : [...now, ...named.filter(c => !now.some(x => x.toLowerCase() === c.toLowerCase()))]
    next = list; nextWords = list.join(', ') || 'none'
  } else {
    const opts = optionsFor(field)
    // Each option by the LONGEST of its words he said; an option backed only by words inside another option's longer
    // phrase is not backed ("not sleeping well" is low recovery, never also "sleeping well").
    const hits = opts.map(o => ({ o, w: [o.label.toLowerCase(), ...(SYNONYMS[String(o.value)] ?? [])].filter(w => has(t, w)).sort((a, b) => b.length - a.length)[0] }))
      .filter((h): h is { o: Opt; w: string } => !!h.w)
    const backed = hits.filter(h => !hits.some(x => x !== h && x.w.length > h.w.length && x.w.includes(h.w))).map(h => h.o)
    // The coach's choice wins among options his words back; never an option they do not.
    const pick = backed.find(o => String(o.value) === hint) ?? (backed.length === 1 ? backed[0] : undefined)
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
    ok: true, field, patch: { [column]: next } as Partial<UserProfile>, before,
    lead: `Change your ${LABEL[field]} to ${q(nextWords)}? It's ${q(was)} now.`,
    rows: [{ field: LABEL[field].charAt(0).toUpperCase() + LABEL[field].slice(1), before: was, after: nextWords }],
  }
}

export const PROFILE_ANSWER_WORDS = {
  done: (lead: string) => /^Turn snacks/.test(lead) ? lead.replace(/^Turn snacks (on|off)\?.*$/, 'Snacks are $1.') : lead.replace(/^Change your (.+?) to (.+?)\? It's .+ now\.$/, 'Your $1 is $2.'),
  failed: "That didn't save, so your profile is as it was.",
  undoStale: 'That setting has changed since, so I left it as it is.',
}
