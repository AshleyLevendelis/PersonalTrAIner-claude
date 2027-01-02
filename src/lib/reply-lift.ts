// ---------------------------------------------------------------------------
// THE LIFT AN ANSWER IS ABOUT (the body look, his pick 1 Jan 2027: the coach's answer on sore hamstrings stood beside them,
// lit). A reply to HIS message that names exactly one lift carries that lift's muscles in its bubble. Named by the
// catalogue's own whole names, the longest winning, so the picture is never of a lift the words did not name.
//
// NEVER on a message he did not ask for, one naming two lifts (which would the picture be of?), a short line, or a turn
// about a symptom, pain, a condition or going to see somebody, in the last few messages and not only the last one: a glowing knee is not what that answer is for. Training soreness is not
// pain: "sore" stays, unless it is a joint or the back he names.
// ---------------------------------------------------------------------------
import { mentionsPain } from './dose-ask'
import { exercisesNamedIn, withoutExerciseNames } from './exercise-video'
import { isRedFlagTurn } from './red-flag'
import { sessionFigure } from './session-muscles'

const SENT_TO_SOMEBODY = /\b(?:999|111|gp|doctor|physio\w*|midwife|nurse|specialist|consultant|professional|medical\w*|a&e|samaritans)\b/i
const JUST_SORE = /\b(?:sore|soreness|doms|achy)\b/i
const A_JOINT = /\b(?:knee|hip|back|spine|shoulder|elbow|wrist|ankle|neck|joint|groin)s?\b/i
/** Wider than the red flag's own list: here a miss only costs a picture. */
const FEELS_WRONG = /\b(?:dizz\w*|faint\w*|light-?headed|nause\w*|sick|vomit\w*|numb\w*|tingl\w*|swell\w*|swollen|bruis\w*|bleed\w*|breathless\w*|palpitation\w*|chest|pregnan\w*|surgery|operation|torn|tore|pop(?:ped)?|clicking|stiff\w*|cramp\w*|worse|worried|injur\w*|slipped|disc|sciatica|blood pressure|diabet\w*|asthma\w*|arthritis|osteopor\w*|heart condition|condition|diagnos\w*)\b/i
/** A second lift by its everyday short name ("then bench press"), which the catalogue's whole names do not catch. */
const A_LIFT = /\b(?:bench|squat|deadlift|row|press|curl|pull-?\s?up|chin-?\s?up|push-?\s?up|press-?\s?up|lunge|dip|plank|pulldown|thrust|raise|extension|swing|step-?\s?up|shrug|fl(?:y|ies)|crunch)(?:e?s)?\b/i
const LEAST_WORDS = 12
/** How far back a sore place still hangs over the talk: "About a week, on the left side" is its answer, not a new subject. */
const TURNS_BACK = 8

const inPain = (text: string) => mentionsPain(text) && !(JUST_SORE.test(text) && !A_JOINT.test(text))
const aboutABodyGoneWrong = (text: string) => FEELS_WRONG.test(text) || inPain(text)

export function liftForReply(messages: readonly { role: string; content: string; reminder?: unknown }[], index: number): string | null {
  const msg = messages[index]
  const asked = messages[index - 1]
  if (!msg || msg.role !== 'assistant' || msg.reminder || asked?.role !== 'user') return null
  if (msg.content.trim().split(/\s+/).length < LEAST_WORDS) return null
  const before = messages.slice(Math.max(0, index - TURNS_BACK), index)
  if (isRedFlagTurn(asked.content, msg.content) || [...before, msg].some(m => m.role === 'assistant' && SENT_TO_SOMEBODY.test(m.content))) return null
  if (before.some(m => m.role === 'user' && aboutABodyGoneWrong(m.content)) || inPain(msg.content)) return null
  const named = exercisesNamedIn(msg.content)
  if (named.length !== 1 || A_LIFT.test(withoutExerciseNames(msg.content))) return null
  // A swing or a skip lights nothing on the figure: no picture, never an unlit one.
  return sessionFigure([{ name: named[0], sets: 1 }]).resting ? null : named[0]
}
