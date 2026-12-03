// ---------------------------------------------------------------------------
// "SHOW ME A VIDEO" (his live test, 14 Nov 2026). Asked how to do box jumps, the coach gave steps and no video; asked
// for a video, it wrote "www.youtube.com/results?search_query=Box+Jumps+tutorial+form" as plain text the chat could not
// open. A link is now the APP's, never the model's: on a how-to or a video request naming an exercise the app knows,
// the chat draws a "Watch a video" button to a YouTube search the app builds from the catalogue's own name.
// ---------------------------------------------------------------------------
import { EXERCISE_DATABASE, searchExerciseCatalogByWords } from './exercise-db'
import { formVideoUrl } from './form-video-url'

/**
 * CARDIO THE APP KNOWS BY NAME (3 Dec 2026, his "How do I do assault bike?" then "Show me a video"): the chooser's
 * machines and drills are not in the exercise catalogue, so no button came and the coach said it could not play videos.
 * They are read as whole names, with the names people call them ("air bike" is an assault bike, never an Air Squat).
 */
const CARDIO_ALIASES: Record<string, string> = { 'air bike': 'Assault Bike', 'echo bike': 'Assault Bike', 'fan bike': 'Assault Bike', 'airdyne': 'Assault Bike', 'rower': 'Rowing Machine', 'stairmaster': 'Stair Climber', 'skierg': 'Ski Erg', 'cross trainer': 'Elliptical', 'skipping rope': 'Skipping' }
/** The chooser's machines and drills (cardio-kinds.ts), written out here so the first download does not grow. */
const CARDIO_NAMES = ['Hill Sprints', 'Skipping', 'Treadmill', 'Assault Bike', 'Exercise Bike', 'Rowing Machine', 'Elliptical', 'Stair Climber', 'Ski Erg']
let cardioNames: { name: string; key: string }[] | null = null
function cardioCatalogue(): { name: string; key: string }[] {
  if (!cardioNames) {
    const named = CARDIO_NAMES.map(name => ({ name, key: singular(norm(name)) }))
    const aliases = Object.entries(CARDIO_ALIASES).map(([k, name]) => ({ name, key: singular(norm(k)) }))
    cardioNames = [...named, ...aliases].sort((a, b) => b.key.length - a.key.length)
  }
  return cardioNames
}

const ASKS_HOW_OR_VIDEO = /\bvideos?\b|\bclips?\b|\btutorials?\b|\bdemo\b|\bshow me\b|\bhow (do|should|to|would|can) (i|you|we)\b|\bhow is\b|\bform\b|\btechnique\b|\bteach me\b/i

/** He asked how to do something, or asked for a video. */
export function asksHowOrVideo(text: string): boolean {
  return ASKS_HOW_OR_VIDEO.test(text)
}

const GREETING = /^\s*(?:(?:hi|hey|hello|morning|evening)\b[\s,!.]*)?(?:good\s+(?:morning|afternoon|evening|night)\b)?/i
const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `
/** Each word with a trailing plural "s" dropped, so "box jumps" finds "Box Jump" and "lunges" finds "Lunge". */
const singular = (s: string) => s.replace(/(\w{3,})s\b/g, '$1')

let names: { name: string; key: string }[] | null = null
function catalogue(): { name: string; key: string }[] {
  if (!names) names = EXERCISE_DATABASE.map(e => ({ name: e.name, key: singular(norm(e.name)) })).sort((a, b) => b.key.length - a.key.length)
  return names
}

/** The catalogue exercise this text names, the longest match winning ("Barbell Back Squat" over "Squat"); null when none. */
export function exerciseNamedIn(text: string | null | undefined, opts: { wholeNameOnly?: boolean; catalogueOnly?: boolean } = {}): string | null {
  if (!text) return null
  // A web address is not words ("com" found a Compound Chest Press by its prefix, in his live test's video reply).
  // A GREETING IS NOT AN EXERCISE (his live test, 23 Nov 2026: "Good morning. How can I improve my cardio conditioning
  // for muay thai?" got "Watch a video: Good Mornings"). "Good morning" (or afternoon, evening) opening a message, and
  // not followed by more of the exercise's name, is taken out before anything is matched; "how do I do good mornings?"
  // still finds the hinge.
  const t = singular(norm(text.replace(/(?:https?:\/\/|www\.)\S+/gi, ' ').replace(GREETING, ' ')))
  // Cardio is read from HIS words only: the coach suggesting an assault bike is not him asking about one.
  const whole = catalogue().find(n => t.includes(n.key))?.name ?? (opts.catalogueOnly ? undefined : cardioCatalogue().find(n => t.includes(n.key))?.name)
  if (whole || opts.wholeNameOnly) return whole ?? null
  // A shorter or reordered name ("lunges", "a barbell back squat"): the app's own exercise search over his words, the
  // longest run of words that finds something winning, so "back squat" is tried before "squat".
  // A LONE LETTER IS NOT A WORD (his screenshot, 16 Nov 2026): "today's" leaves an "s", which the exercise search matched
  // to Scapular Pull-Ups by its first letter, and "Show me videos of today's exercises" got that one button.
  const words = t.trim().split(' ').filter(w => w.length > 1 && !STOP.has(w))
  for (let n = Math.min(3, words.length); n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const asked = words.slice(i, i + n)
      const hit = searchExerciseCatalogByWords(asked.join(' '), 1)[0]
      if (hit && namesEveryWord(hit.name, asked)) return hit.name
    }
  }
  return null
}

/**
 * A SEARCH HIT MUST CONTAIN EVERY WORD HE SAID AS A WORD OF ITS OWN (his screenshot, 16 Nov 2026: "show me video for
 * all todays lifts" found "Bodyweight Hip Hinge to Wall" by the "all" inside "Wall", and "lift" found Deadlifts, so a
 * request for the whole session got one warm-up's button). "lunges" still finds Lunge, "back squat" Barbell Back Squat.
 */
function namesEveryWord(name: string, asked: string[]): boolean {
  const tokens = singular(norm(name)).trim().split(' ')
  return asked.every(w => tokens.some(t => t === w || (w.length >= 4 && t.startsWith(w))))
}

const STOP = new Set(['how', 'do', 'does', 'did', 'i', 'you', 'we', 'to', 'a', 'an', 'the', 'me', 'my', 'show', 'video', 'videos',
  'tutorial', 'demo', 'form', 'technique', 'teach', 'for', 'of', 'on', 'with', 'should', 'can', 'could', 'would', 'is', 'it',
  'this', 'that', 'please', 'properly', 'correctly', 'right', 'good', 'what', 'whats', 'way', 'best', 'and', 'or', 'in', 'at',
  'be', 'am', 'are', 'so', 'just', 'one', 'some', 'here', 'there', 'get', 'go', 'like', 'look', 'see', 'watch', 'done',
  'perform', 'exercise', 'exercises', 'workout', 'session', 'today', 'tomorrow', 'more', 'hi', 'hey', 'ok',
  // A body part or a habit is not an exercise ("eat" would find a Seated row by its prefix): "how do I brace my core" must not find a core machine.
  'core', 'back', 'chest', 'leg', 'legs', 'arm', 'arms', 'shoulder', 'shoulders', 'glute', 'glutes', 'abs', 'stomach',
  'knee', 'knees', 'hip', 'hips', 'posture', 'brace', 'breathe', 'breathing', 'stay', 'motivated', 'eat', 'cook', 'meal',
  'meals', 'sleep', 'lose', 'gain', 'weight', 'fat', 'muscle', 'build', 'grip'])



/**
 * The video button for a coach reply, or null. Asked of HIS message (did he ask how, or for a video?) and named from his
 * message, else the reply (a whole catalogue name only: the coach's prose is not a search), else what he said just before ("show me a video" after "how do I do box jumps").
 */
export function formVideoFor(userText: string | null | undefined, replyText: string | null | undefined, earlierUserText?: string | null): { exercise: string; url: string } | null {
  if (!userText || !asksHowOrVideo(userText)) return null
  // WHAT HE SAID BEFORE ONLY ANSWERS A BARE REQUEST FOR A VIDEO ("show me a video"), never another how-to (QA, 14 Nov
  // 2026: "how do I brace my core?" after an RDL question got "Watch a video: Romanian Deadlifts").
  const asksForVideo = /\b(videos?|clips?|tutorials?|demo|show me)\b/i.test(userText)
  const exercise = exerciseNamedIn(userText) ?? exerciseNamedIn(replyText, { wholeNameOnly: true, catalogueOnly: true })
    ?? (asksForVideo ? exerciseNamedIn(earlierUserText) ?? howToPhrase(earlierUserText) : null)
  return exercise ? { exercise, url: formVideoUrl(exercise) } : null
}

/**
 * WHAT HE ASKED HOW TO DO, IN HIS WORDS (3 Dec 2026): "show me a video" after "how do I do a sled drag?" searches his
 * own words when the app knows no exercise by that name. A search promises no particular video (his 17 Nov "YouTube
 * search" ruling), so his phrase is an honest thing to search; at most four words, never a question about a body part.
 */
function howToPhrase(text: string | null | undefined): string | null {
  const m = /\bhow (?:do|should|can|would) (?:i|you|we) (?:do |perform |use )?(?:an? |the |my )?([a-z][a-z' -]{1,40}?)\s*[?.!]*\s*$/i.exec(text ?? '')
  if (!m) return null
  const words = m[1].trim().split(/\s+/)
  // A body part or a habit ("how do I brace my core", "how do I lose weight") is not an exercise to search.
  if (words.length > 4 || words.some(w => STOP.has(w.toLowerCase()))) return null
  return words.map(w => w[0].toUpperCase() + w.slice(1)).join(' ')
}

const SESSION_WORDS = /\b(today|todays|session|workout|plan|routine|lifts?|exercises|movements?|them|these|all)\b/i
const MOST_BUTTONS = 8

/**
 * "SHOW ME VIDEOS OF TODAY'S EXERCISES" (his screenshot, 16 Nov 2026): the coach said "for each of today's lifts" and the
 * app drew one button, for an exercise that was not in the session. A request for videos that names no exercise but
 * speaks of the session gets one button for each exercise of today's session, in its order, the catalogue's own name.
 * Never for a how-to ("how do I brace my core"), which asks about one thing.
 */
export function sessionVideosFor(userText: string | null | undefined, sessionExercises: readonly string[]): { exercise: string; url: string }[] {
  if (!userText || sessionExercises.length === 0) return []
  if (!/\b(videos?|tutorials?|demos?|show me)\b/i.test(userText) || !SESSION_WORDS.test(userText)) return []
  if (exerciseNamedIn(userText)) return []
  const seen = new Set<string>()
  const out: { exercise: string; url: string }[] = []
  for (const name of sessionExercises) {
    if (!name || seen.has(name)) continue
    seen.add(name)
    out.push({ exercise: name, url: formVideoUrl(name) })
    if (out.length >= MOST_BUTTONS) break
  }
  return out
}

/**
 * A web address the coach typed as bare text becomes a markdown link, so the chat's link renderer (which adds https and
 * opens a new tab) can open it. An address already inside a markdown link is left alone.
 */
export function linkifyBareUrls(text: string): string {
  return text.replace(/(^|\s)((?:https?:\/\/|www\.)[^\s<>()\]]+[^\s<>()\].,!?;:'"])/g, (_m, pre: string, url: string) => `${pre}[${url}](${url})`)
}

/**
 * "I CAN'T PLAY VIDEOS IN CHAT" UNDER A VIDEO BUTTON (3 Dec 2026, his assault bike question): the coach said it could not
 * play videos and sent him to the How to tab, while the app was drawing a video search under the reply. Where a button is
 * drawn, a sentence saying the coach cannot play, show or send a video is taken out; nothing else is touched, and a reply
 * left empty reads "The video search is just below."
 */
const CANT_VIDEO = /\b(?:can(?:no|['’])?t|unable to|not able to|don['’]?t have a way to)\b[^.!?\n]{0,30}\b(?:play|show|send|share|display|embed|link)\b[^.!?\n]{0,25}\bvideos?\b[^.!?\n]*[.!?]?/i
export function withoutCantPlayVideos(text: string): string {
  if (!text) return text
  const parts = text.split(/(?<=[.!?])\s+/)
  const kept = parts.filter(p => !CANT_VIDEO.test(p))
  if (kept.length === parts.length) return text
  return kept.join(' ').trim() || 'The video search is just below.'
}
