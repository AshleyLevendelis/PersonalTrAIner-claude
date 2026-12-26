// ---------------------------------------------------------------------------
// HOW MANY CARDIO DAYS, FOR HIS WEEK — answered, then offered (his report 5 Dec 2026; the lead's CSCS ruling).
//
// He asked "I want to lose fat and also improve my cardio for muay thai. How can I best do that?" and the whole reply
// was the app's slot question, "How many cardio days a week: none, one, two or three?". The coach had reached for the
// cardio-days card with a number HE never said, the app rightly refused the number (his own words only), and the
// refusal was the bare question: a HOW question answered with a form field. His 16 Nov ruling "Answer, then offer".
//
// THE LEAD'S CSCS RULING, 5 Dec 2026 (BACKLOG):
//   - Fat loss is driven by the calorie target; cardio helps but cannot out-train it. Keep the lifting: it keeps muscle
//     in a deficit.
//   - His sport sessions already count as hard conditioning, so the gap is an EASY aerobic base (steady jog, bike or
//     row, talk-test pace): it speeds recovery between rounds and lets him repeat hard efforts.
//   - The number is worked out from HIS week, never asked blind: 0-1 sport sessions a week, 2 (one may be intervals
//     only with no sport at all); 2-3 sessions, 2 easy; 4 or more, 1 easy. Never past the cardio-days limit (lifting
//     keeps two training days: cardioDaysFrom). 30-45 minutes, easy.
//   - Effort by the talk test, never a heart rate or a zone. A health condition keeps its existing caps (said).
//   - The 6-days-a-week ceiling holds by construction: a cardio day comes OUT of a training day (cardio-days.ts), so a
//     recommendation never adds a day to his week.
//
// ONE FUNCTION FOR BOTH SURFACES: Profile's picker marks the same number "(recommended)" (recommendCardioDays), and the
// chat's answer and offer are written here from the same figure.
// ---------------------------------------------------------------------------
import type { UserProfile } from '@/lib/types'
import { cardioDaysFrom, cardioDaysRequested, sportSessionsAWeek } from '@/lib/cardio-days'
import { hardSportDays } from '@/lib/hard-days'
import { activityCountsAsLoad } from '@/lib/concurrent-activity'
import { easyCardioOnly, hasHealthCondition } from '@/lib/health-conditions'

type AdviceProfile = Pick<UserProfile, 'cardio_days_per_week' | 'running_goal' | 'training_days' | 'concurrent_activities' | 'health_conditions' | 'fitness_goal' | 'training_base_weeks'>

export interface CardioDaysAdvice {
  /** The count the app recommends for his week, 0-3, after the lifting floor. */
  recommended: number
  /** The count the sport bands give before the lifting floor (2 or 1). */
  wanted: number
  /** What he has set now, 0-3. */
  current: number
  trainingDays: number
  sportSessions: number
  sportNames: string[]
  /** One of the cardio days may be intervals: only with no sport counting as load. */
  intervalsAllowed: boolean
  /** A running goal plans his runs; cardio days do nothing while it is on. */
  runningGoal: boolean
}

/** How long an easy cardio day is, in minutes (the lead's ruling). */
const EASY_MINUTES = { min: 30, max: 45 }
const EASY_SPAN = `${EASY_MINUTES.min}-${EASY_MINUTES.max} minutes`

/** The bands, from his sport sessions a week (the lead's ruling): 0-3 sessions two days, 4 or more one. */
export function cardioDaysForSport(sportSessions: number): number {
  return sportSessions >= 4 ? 1 : 2
}

export function recommendCardioDays(profile: AdviceProfile): CardioDaysAdvice {
  // (Seven chosen days are six and a rest day: exercise-plan.ts restDayForSeven.)
  const trainingDays = Math.min(6, (profile.training_days ?? []).filter(d => d.available).length)
  const sportSessions = sportSessionsAWeek(profile)
  const wanted = cardioDaysForSport(sportSessions)
  const runningGoal = !!profile.running_goal
  return {
    recommended: runningGoal ? 0 : cardioDaysFrom(wanted, trainingDays),
    wanted,
    current: cardioDaysRequested(profile),
    trainingDays,
    sportSessions,
    sportNames: (profile.concurrent_activities ?? []).filter(activityCountsAsLoad).map(a => a.name),
    // THE PLAN'S OWN RULE (cardio-days.ts, B5): one interval day is allowed with no more than one hard sport day a week.
    // ...and none with a health tick before a base (easyCardioOnly, 25 Dec 2026).
    intervalsAllowed: hardSportDays(profile.concurrent_activities).size <= 1 && !easyCardioOnly(profile),
    runningGoal,
  }
}

const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven']
const n2w = (n: number) => WORD[n] ?? String(n)
const days = (n: number) => `${n2w(n)} cardio day${n === 1 ? '' : 's'}`
const list = (xs: string[]) => xs.length <= 1 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`

/** The button for a count; the recommended one says so. Tapped, it is his number in his own words. */
export function cardioDaysChip(n: number, recommended: number): string {
  return `${n} cardio day${n === 1 ? '' : 's'}${n === recommended ? ' (recommended)' : ''}`
}

/** The count a tapped button names, or null when the words are not one of the buttons. */
export function readCardioDaysChip(text: string): number | null {
  const m = /^\s*([1-3]) cardio days?(?: \(recommended\))?\s*$/i.exec(text ?? '')
  return m ? Number(m[1]) : null
}

/** The buttons under an offer: the recommended count first, then the others he does not have, then "Not now". */
export function cardioDaysChips(a: CardioDaysAdvice): string[] {
  if (a.recommended <= 0) return []
  const others = [1, 2, 3].filter(n => n !== a.recommended && n !== a.current && n <= Math.max(0, a.trainingDays - 2))
  return [cardioDaysChip(a.recommended, a.recommended), ...others.map(n => cardioDaysChip(n, a.recommended)), 'Not now'].slice(0, 4)
}

const quick = (chips: string[]) => chips.length > 0 ? `\n[QUICK_REPLIES: ${chips.map(c => `"${c}"`).join(' | ')}]` : ''

/**
 * Did he ASK (a how / what / should question), rather than tell the app to set something? The client's own reading,
 * kept to the shape the coach's answer-first.ts reads (the last sentence; a polite "can you ..." is a request).
 */
export function asksHowOrWhat(message: string): boolean {
  const sentences = (message ?? '').trim().split(/(?<=[.!?])\s+/).filter(Boolean)
  const last = sentences.pop() ?? ''
  if (!last) return false
  if (/^\s*(?:(?:can|could|will|would)\s+you\b|please\b)/i.test(last)) return false
  return last.trim().endsWith('?') || /^\s*(?:what|why|how|which|should|shall|is|are|do|does)\b/i.test(last)
}

const FAT_LOSS_WORDS = /\b(?:lose|losing|lost|loss|burn|cut|cutting|lean|leaner|shred)\b[^.?!]{0,20}\b(?:fat|weight|kilos?|kg|pounds|lbs|belly)\b|\bfat[- ]?loss\b|\bweight[- ]?loss\b/i

/**
 * THE ANSWER: at most four short lines, before any offer. Fat loss (when it is his goal or his words), what his sport
 * already gives him, the number for his week and why, and the talk test.
 */
export function cardioDaysAnswerLines(profile: AdviceProfile, said: string): string[] {
  const a = recommendCardioDays(profile)
  const lines: string[] = []
  if (profile.fitness_goal === 'fat_loss' || FAT_LOSS_WORDS.test(said ?? '')) {
    lines.push("Fat loss comes from your calorie target: cardio helps, but it can't out-train the food. Keep your lifting, because it holds on to muscle while you're in a deficit.")
  }
  if (a.runningGoal) {
    lines.push('Your running goal already plans your runs, and they are your aerobic base, so cardio days stay set aside while it is on.')
    return lines
  }
  if (a.sportSessions > 0) {
    lines.push(`Your ${a.sportSessions} ${list(a.sportNames)} session${a.sportSessions === 1 ? '' : 's'} a week ${a.sportSessions === 1 ? 'is' : 'are'} already your hard conditioning, so what's missing is an easy aerobic base: a steady jog, bike or row. It helps you recover between rounds and repeat hard efforts.`)
  } else {
    lines.push('An easy aerobic base (a steady jog, bike or row) builds the engine everything else runs on, and it recovers you between hard efforts.')
  }
  if (a.recommended === 0) {
    lines.push(`You train ${a.trainingDays} day${a.trainingDays === 1 ? '' : 's'} a week and lifting keeps at least two, so I wouldn't take a lifting day for it; train one more day a week and that day can be easy cardio.`)
  } else {
    const shape = a.intervalsAllowed && a.recommended >= 2 ? ': one steady, one intervals' : easyCardioOnly(profile) ? ', all easy to start with; the harder rounds come in after a few steady weeks' : ', all easy'
    lines.push(`For your week I'd make ${a.recommended === a.wanted ? days(a.recommended) : `${days(a.recommended)} (lifting keeps the other ${a.trainingDays - a.recommended})`} a week of ${EASY_SPAN}${shape}. They come out of your ${a.trainingDays} training days, so your week gets no longer.`)
  }
  lines.push(`Easy means you could hold a conversation the whole way: the talk test, no heart rate numbers needed.${hasHealthCondition(profile) ? ' With your health settings the effort stays comfortable, as it does now.' : ''}`)
  return lines
}

/**
 * THE WHOLE TURN for a cardio-days request whose number is not his own: answered first when he asked, then the offer
 * with the recommended count first; a bare request is asked the count, with the recommendation marked. Never a bare
 * question with nothing behind it.
 */
export function cardioDaysTurn(profile: AdviceProfile, said: string): string {
  const a = recommendCardioDays(profile)
  const chips = cardioDaysChips(a)
  const already = a.current > 0
  if (asksHowOrWhat(said)) {
    const answer = cardioDaysAnswerLines(profile, said)
    if (a.runningGoal || a.recommended === 0) return answer.join('\n\n')
    if (already && a.current === a.recommended) return [...answer, `You already have ${days(a.current)} a week, which is what I'd recommend.`].join('\n\n')
    const offer = already
      ? `You have ${days(a.current)} a week now. Want me to change it to ${n2w(a.recommended)}?`
      : `Want me to add ${n2w(a.recommended)} ${a.intervalsAllowed && a.recommended >= 2 ? '' : 'easy '}cardio day${a.recommended === 1 ? '' : 's'} to your week?`
    // One short paragraph a line: the chat draws a single line break as a space, so the four lines ran into one block.
    return `${answer.join('\n\n')}\n\n${offer}${quick(chips)}`
  }
  if (a.runningGoal) return 'Your running goal already plans your runs, so cardio days stay set aside while it is on. Want to take the running goal off first?'
  if (a.recommended === 0) return `You train ${a.trainingDays} day${a.trainingDays === 1 ? '' : 's'} a week and lifting keeps at least two, so there's no day to give to cardio yet. Want to add a training day?`
  const now = already ? ` You have ${a.current} now.` : ''
  return `How many cardio days a week?${now} For your week I'd recommend ${n2w(a.recommended)}.${quick(chips)}`
}

/** One line for the coach's context, so a prose answer uses the app's number. */
export function cardioDaysContextLine(profile: AdviceProfile): string {
  const a = recommendCardioDays(profile)
  if (a.runningGoal) return 'Cardio days: set aside while the running goal plans the runs.'
  const sport = a.sportSessions > 0 ? `${a.sportSessions} sport session${a.sportSessions === 1 ? '' : 's'} a week already count as hard conditioning, so the gap is an easy aerobic base` : 'no sport counted as conditioning'
  return `Cardio days: ${a.current} a week now. The app recommends ${a.recommended} for this week (${sport}; ${a.trainingDays} training days, lifting keeps two). ${EASY_SPAN} easy, by the talk test.`
}

/** Profile's picker: the same counts, the app's recommended one marked (screen and coach read one number). */
export function cardioDaysPickerOptions(recommended: number): { value: string; label: string }[] {
  return [0, 1, 2, 3].map(n => ({
    value: String(n),
    label: `${n === 0 ? 'None' : `${n} a week`}${n === recommended && n > 0 ? ' (recommended)' : ''}`,
  }))
}
