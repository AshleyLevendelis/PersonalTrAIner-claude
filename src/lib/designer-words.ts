// ---------------------------------------------------------------------------
// THE WORKOUT DESIGNER'S WORDS (his request 18 Dec 2026; workout-designer.ts). Every sentence a designed workout's card
// can carry, in one place, listed for Ashley's sign-off in BACKLOG (his band: what the app says). Its own file, not
// coach-voice.ts, because that one loads on first paint and these only ever reach the coach's chunk.
// ---------------------------------------------------------------------------
import { STOP_WORDS } from './designer-stops'

export const DESIGNER_WORDS = {
  ...STOP_WORDS,
  warmUp: 'Warm-up: march, arm circles, leg swings',
  finisher: (name: string, on: number, off: number, rounds: number) => `${name}: ${on} seconds on, ${off} off, ${rounds} rounds, to finish. Skip it if you're short on time.`,
  // NOTHING SLOWS A LIFT THE PLAN DOES NOT (4 Dec 2026), and a workout of his own does not progress on its own, so the
  // line promises nothing the app does not keep (the lead's review, 18 Dec 2026).
  fixedWeight: 'Your weights are fixed, so add a rep or two when the sets feel easy.',
  cautionEffort: 'Keep every move at a comfortable effort, about 3 reps or a few breaths short of your limit (RPE 7).',
  circuitEffort: 'Go hard but even: a pace you can keep for every round.',
  circuitShape: (stations: number, rounds: number, work: number, rest: number) => `${stations} stations, ${rounds} ${rounds === 1 ? 'round' : 'rounds'}: ${work} seconds on, ${rest} off, straight through.`,
  intervalsShape: (rounds: number, work: number, rest: number, moves: number) => `${rounds} ${rounds === 1 ? 'round' : 'rounds'} of ${work} seconds on, ${rest} off${moves > 1 ? ', taking the moves in turn' : ''}.`,
  roundsFit: (rounds: number, minutes: number) => `${rounds} ${rounds === 1 ? 'round fits' : 'rounds fit'} your ${minutes} minutes.`,
  shortBlock: (stations: number, rounds: number, on = 30, off = 30) => `A quick warm-up, then ${stations} moves, ${on} seconds each with ${off} off, ${rounds} ${rounds === 1 ? 'time' : 'times'} through.`,
  leftOut: (name: string, why: string | null) => why ? `${name} is left out: ${why.replace(/,? so I won't (?:swap|put) it in\.?.*$/, '.').replace(/\.\.$/, '.')}` : `${name} is left out: I can't find it in the exercise list.`,
  repeat: (days: string, weeks: number) => `Every ${days} for the next ${weeks} weeks. Each one can be moved or taken off on its own.`,
  repeatSkipped: (n: number) => `${n === 1 ? 'One day already trained is' : `${n} days already trained are`} left as they are.`,
  repeatAsk: (n: number) => `${n === 1 ? 'One of those days has' : `${n} of those days have`} a plan session.`,
  // THE TIMER PILL SAYS WHAT IT RUNS (his live report, 20 Dec 2026: "Start · 5 × 2 · Start · 10s countdown" said "Start"
  // twice and "5 × 2" meant nothing). The shape only; the countdown's own "Start · 10s countdown" follows it, as on every
  // round-timer pill. Read off the config the timer runs (circuit-score.ts circuitPillShape), never the card's numbers.
  pillRounds: (stations: number, rounds: number, work: number, rest: number) => `${stations} ${stations === 1 ? 'move' : 'moves'} × ${rounds} ${rounds === 1 ? 'round' : 'rounds'} · ${work}s on${rest > 0 ? `, ${rest}s off` : ''}`,
  pillScored: (format: 'amrap' | 'emom' | 'fortime', minutes: number) => format === 'amrap' ? `AMRAP ${minutes} min` : format === 'emom' ? `EMOM ${minutes} min` : `For time · ${minutes} min cap`,
  repeatInstead: "Instead of the plan's session on those days",
  // The lead's review, 18 Dec 2026 (H3, M1, M3, M4, M7 and the LOW list). Each for his sign-off.
  kitRead: (pieces: readonly string[]) => `I've read your kit as ${pieces.length <= 1 ? pieces[0] : `${pieces.slice(0, -1).join(', ')} and ${pieces[pieces.length - 1]}`}. If that's wrong, tell me and I'll redo it.`,
  kitUnused: (piece: string, plural: boolean, why: string) => `Your ${piece} ${plural ? "aren't" : "isn't"} in it: ${why}`,
  unusedTooHeavy: (kg: number | null, plural: boolean) => `${kg != null ? `at ${kg} kg ${plural ? "they're" : "it's"}` : `${plural ? "they're" : "it's"}`} heavier than your plan allows for the moves ${plural ? 'they' : 'it'} would be used for, so those moves are bodyweight.`,
  unusedStopped: (plural: boolean) => `the moves ${plural ? 'they' : 'it'} would be used for are ones your injuries or other limits keep out.`,
  unusedNeedsMore: (what: string) => `on its own there's nothing it's used for; it needs ${what} to go with it.`,
  unusedLevel: (plural: boolean) => `the moves ${plural ? 'they' : 'it'} would be used for come once you've trained a while.`,
  unusedNotNeeded: (plural: boolean) => `a workout this length didn't need ${plural ? 'them' : 'it'}.`,
  overTime: (real: number, asked: number) => `This takes about ${real} minutes, more than your ${asked}: that's the shortest it can be with what you asked for.`,
  // HIS OWN LIST KEEPS IT, with the reason (advise, then allow: his 28 Nov ruling).
  warmUpFirst: 'Do the warm-up before you tap Start: the timer runs the stations.',
  repeatLeftOff: (n: number, why: 'due' | 'end' | 'pause') => `${n === 1 ? 'One date is' : `${n} dates are`} left off: ${why === 'due' ? "it's from your due date on" : why === 'end' ? 'your plan ends before then' : 'your plan is paused then'}.`.replace("it's from", n === 1 ? "it's from" : "they're from"),
  // The lead's second review, 19 Dec 2026 (N6, N9, L2, L4 and the weekly full-body call). Each for his sign-off.
  placeKit: (name: string, need: string) => `${name} needs ${/s$/i.test(need) ? need : `${/^[aeiou]/i.test(need) ? 'an' : 'a'} ${need}`}, which isn't in the kit you said you have there. Have you got ${/s$/i.test(need) ? 'them' : 'it'} with you? If not, tell me and I'll pick a move you can do with what you have.`,
  unpricedWeight: (name: string, kg: string) => `${name}: I can't check ${kg} kg against your plan for this one, so it goes in without a weight. Pick one on the day that leaves 2 or 3 reps in the tank.`,
  shortestIsFive: (asked: number) => `Five minutes is the shortest I design, so this is 5, not ${asked}: a quick warm-up and one short block.`,
  weeklyFullBody: "It repeats every week, so it's full-body: a squat or hinge, a push, a pull and trunk work, so nothing your plan trains goes missing on those days.",
  repeatSwapKept: (days: readonly string[]) => `${days.length === 1 ? days[0] : `${days.slice(0, -1).join(', ')} and ${days[days.length - 1]}`} already ${days.length === 1 ? 'has' : 'have'} a swap of yours, so I've left ${days.length === 1 ? 'it' : 'them'} as ${days.length === 1 ? 'it is' : 'they are'}.`,
  // CIRCUIT SCORING (19 Dec 2026, Builder C1). Each for his sign-off.
  amrapShape: (stations: number, minutes: number) => `${minutes} minutes, as many rounds as you can of ${stations} stations. Tap +1 round on the timer as you finish each one.`,
  amrapRest: 'Rest 30 seconds after each round.',
  emomShape: (stations: number, minutes: number, work: number) => `${minutes} minutes: at the start of every minute, the next station's reps (about ${work} seconds of work), then rest for what's left of the minute. ${stations} stations in turn.`,
  forTimeShape: (rounds: number, stations: number, cap: number) => `${rounds} ${rounds === 1 ? 'round' : 'rounds'} of ${stations} stations, as fast as you can, with a ${cap}-minute cap.`,
  roundsFitCap: (rounds: number, cap: number) => `${rounds} ${rounds === 1 ? 'round fits' : 'rounds fit'} inside the ${cap}-minute cap.`,
  forTimePace: "It's a pace, not a race: keep every rep clean and stop at the cap.",
  warmUpFirstScored: 'Do the warm-up before you tap Start.',
  scoreAtEnd: 'When it ends, put in your score so next time shows it beside this one.',
  alongsideCost: 'As well as it means two sessions that day: more to recover from before your next one.',
}
