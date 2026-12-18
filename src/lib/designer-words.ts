// ---------------------------------------------------------------------------
// THE WORKOUT DESIGNER'S WORDS (his request 18 Dec 2026; workout-designer.ts). Every sentence a designed workout's card
// can carry, in one place, listed for Ashley's sign-off in BACKLOG (his band: what the app says). Its own file, not
// coach-voice.ts, because that one loads on first paint and these only ever reach the coach's chunk.
// ---------------------------------------------------------------------------
export const DESIGNER_WORDS = {
  warmUp: 'Warm-up: march, arm circles, leg swings',
  finisher: (name: string, on: number, off: number, rounds: number) => `${name}: ${on} seconds on, ${off} off, ${rounds} rounds, to finish. Skip it if you're short on time.`,
  fixedWeight: "Your weights stay the same, so the reps do the work: when every set reaches the top of its range, slow the lowering to 3 seconds.",
  cautionEffort: 'Keep every move at a comfortable effort, about 3 reps or a few breaths short of your limit (RPE 7).',
  circuitEffort: 'Go hard but even: a pace you can keep for every round.',
  circuitShape: (stations: number, rounds: number, work: number, rest: number) => `${stations} stations, ${rounds} ${rounds === 1 ? 'round' : 'rounds'}: ${work} seconds on, ${rest} off, straight through.`,
  intervalsShape: (rounds: number, work: number, rest: number, moves: number) => `${rounds} ${rounds === 1 ? 'round' : 'rounds'} of ${work} seconds on, ${rest} off${moves > 1 ? ', taking the moves in turn' : ''}.`,
  roundsFit: (rounds: number, minutes: number) => `${rounds} ${rounds === 1 ? 'round fits' : 'rounds fit'} your ${minutes} minutes.`,
  shortBlock: (stations: number, rounds: number) => `A quick warm-up, then ${stations} moves, 30 seconds each with 30 off, ${rounds} ${rounds === 1 ? 'time' : 'times'} through.`,
  leftOut: (name: string, why: string | null) => why ? `${name} is left out: ${why.replace(/,? so I won't (?:swap|put) it in\.?.*$/, '.').replace(/\.\.$/, '.')}` : `${name} is left out: I can't find it in the exercise list.`,
  olderJump: (name: string) => `${name} has a jump with a landing, which your plan leaves out from 65, so I won't put it in.`,
  unplacedImpact: (name: string) => `${name} is a jumping move, and with an injury I can't place I leave those out, so I won't put it in.`,
  repeat: (days: string, weeks: number) => `Every ${days} for the next ${weeks} weeks. Each one can be moved or taken off on its own.`,
  repeatSkipped: (n: number) => `${n === 1 ? 'One day already trained is' : `${n} days already trained are`} left as they are.`,
  repeatAsk: (n: number) => `${n === 1 ? 'One of those days has' : `${n} of those days have`} a plan session.`,
  start: (stations: number, rounds: number) => `Start · ${stations} × ${rounds}`,
  repeatInstead: "Instead of the plan's session on those days",
}
