// ---------------------------------------------------------------------------
// THE NEXT SET NUDGED BY THE REPS JUST DONE — his ruling 23 Nov 2026, "1" (per lift, plus a tap-free nudge).
// Held here: the rule (set-nudge.ts) asked directly, and the set grid actually using it for the blank box and the
// line under the row (source checks; the screen is verify:set-nudge). A gate has exactly one exit, at the bottom.
// ---------------------------------------------------------------------------

import { readFileSync } from 'fs'
import { setNudgeFor, repRange } from '../src/lib/set-nudge'
import { getExerciseEntry } from '../src/lib/exercise-db'
import { setNudgeLine } from '../src/lib/coach-voice'
import type { UserProfile } from '../src/lib/types'

let failures = 0
let ran = 0
const check = (name: string, ok: boolean, detail: unknown = '') => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail === '' ? '' : ` — ${JSON.stringify(detail)}`}`) }
}

const BENCH = getExerciseEntry('Barbell Bench Press')
const DB = getExerciseEntry('Dumbbell Bench Press')
const SQUAT = getExerciseEntry('Barbell Squats')
// WHO IS LIFTING decides how far a session moves (the lead's review S1/S6): an intermediate with nothing flagged may
// catch up; a beginner, or a profile not known, moves one step.
const INTER = { training_experience: 'intermediate', injuries: [], health_conditions: [] } as unknown as UserProfile
const BEGINNER = { ...INTER, training_experience: 'beginner' } as unknown as UserProfile
check('0. fixtures exist', !!BENCH && !!DB)
const set = (n: number, kg: number, reps: number) => ({ set_number: n, weight_kg: kg, reps_completed: reps })
const ask = (over: Partial<Parameters<typeof setNudgeFor>[0]>) => setNudgeFor({
  setNumber: 2, loggedWorkingSets: [set(1, 90, 9)], prescribedReps: '9-11', entry: BENCH, profile: null, enabled: true, ...over,
})

// 1. the bands, at their edges (one candidate each side, so the threshold binds)
check('1a. 9 in 9-11: no nudge', ask({}) === null)
check('1b. 13 (top+2): no nudge, fatigue noise', ask({ loggedWorkingSets: [set(1, 90, 13)] }) === null)
const up = ask({ loggedWorkingSets: [set(1, 90, 14)] })
check('1c. 14 (top+3): up one step, about 5%', up?.direction === 'up' && up.kg > 90 && up.kg <= 95 && up.fromSet === 1 && up.reps === 14, up)
check('1d. 8 (bottom-1): no nudge', ask({ loggedWorkingSets: [set(1, 90, 8)] }) === null)
const down = ask({ loggedWorkingSets: [set(1, 90, 7)] })
check('1e. 7 (bottom-2): down about 5%', down?.direction === 'down' && down.kg < 90 && down.kg >= 85, down)

// 2. reads the NEAREST set above, as logged (a nudged set 2 then carries)
const fromTwo = ask({ setNumber: 3, loggedWorkingSets: [set(1, 90, 14), set(2, 92.5, 10)] })
check('2a. set 3 reads set 2 (10 reps at 92.5): no further move', fromTwo === null, fromTwo)
const fromTwoUp = ask({ entry: SQUAT, profile: INTER, setNumber: 3, loggedWorkingSets: [set(1, 100, 10), set(2, 102.5, 15)] })
check('2b. set 3 reads set 2 (15 reps): up from 102.5, not from 100', fromTwoUp?.fromSet === 2 && (fromTwoUp?.kg ?? 0) > 102.5, fromTwoUp)

// 3. where it must stay silent
check('3a. switched off (testing week, deload, back from a break)', ask({ enabled: false, loggedWorkingSets: [set(1, 90, 14)] }) === null)
check('3b. a timed set', ask({ prescribedReps: '30-45s', loggedWorkingSets: [set(1, 90, 60)] }) === null)
check('3c. a pyramid: the plan steps the load', ask({ perSetLoadKg: [80, 90], loggedWorkingSets: [set(1, 80, 14)] }) === null)
check('3d. a bodyweight set above', ask({ loggedWorkingSets: [{ ...set(1, 0, 20), is_bodyweight: true }] }) === null)
check('3e. set 1 never moves', ask({ setNumber: 1, loggedWorkingSets: [] }) === null)
const capped = { dumbbell_max_kg: 20, max_dumbbell_kg: 20, equipment_access: 'minimalist' } as unknown as UserProfile
const dbUp = ask({ entry: DB, profile: capped, loggedWorkingSets: [set(1, 20, 15)] })
const dbUpFree = ask({ entry: DB, profile: null, loggedWorkingSets: [set(1, 20, 15)] })
check('3f. never past a stated kit limit (and the same set with no limit does go up)', (dbUp === null || dbUp.kg <= 20) && (dbUpFree?.kg ?? 0) > 20, { dbUp, dbUpFree })

// 4. the range reader
check('4. "9-11", "8", "30s", "40m", "AMRAP"', JSON.stringify([repRange('9-11'), repRange('8'), repRange('30s'), repRange('40m'), repRange('AMRAP')]) === JSON.stringify([[9, 11], [8, 8], null, null, null]))

// 5. the words name the reps, the set and the weight with its unit
check('5. line', setNudgeLine({ reps: 14, fromSet: 1, kg: 92.5, direction: 'up' }) === '14 reps on set 1, so up to 92.5 kg'
  && setNudgeLine({ reps: 7, fromSet: 1, kg: 85, direction: 'down' }) === '7 reps on set 1, so down to 85 kg')

// 6. the grid uses it: the blank box AND the line, under the effort question's gate
const grid = readFileSync(new URL('../src/components/exercise/SetGrid.tsx', import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
// (1 Dec 2026, beta prep #1) the testing week's next box, which starts empty, asks for the nudge too (up only there).
check('6a. the blank box takes the nudged weight', /const nudge = blank\.source === 'carried'(?: \|\| \(calibrationProbe && ref\.setNumber > 1\))? \? nudgeFor\(ref\) : null\s*return nudge \? \{ \.\.\.blank, text: String\(nudge\.kg\) \}/.test(grid))
check('6b. the line is rendered', /setNudgeLine\(nudge\)/.test(grid) && /data-testid="set-nudge"/.test(grid))
check('6c. gated like the effort question, and off after a break', /enabled: askEffort && !ignoreLastTime/.test(grid))

// 7. A SET THAT BURIES THE RANGE IS FOLLOWED, NOT STEPPED (30 Nov 2026, his push day): the outgrown rule (the set's
// estimated max carried to the top of the range, whole steps), and since the lead's review of 11 Dec 2026 (S6) inside
// ONE SESSION'S CEILING from the weight the session started at (outgrown.ts sessionRaiseCeilingKg): 5% an upper-body
// lift, 10% a lower-body compound, one step for a lifter barred from catching up or not known. A chain of nudges set by
// set can never pass what the card itself allows.
const bench = (setNumber: number, logs: ReturnType<typeof set>[], profile: UserProfile | null = INTER) => ask({ setNumber, loggedWorkingSets: logs, prescribedReps: '6-8', profile })
const squat = (setNumber: number, logs: ReturnType<typeof set>[], profile: UserProfile | null = INTER, sessionStartKg?: number) =>
  ask({ entry: SQUAT, setNumber, loggedWorkingSets: logs, prescribedReps: '6-8', profile, ...(sessionStartKg != null ? { sessionStartKg } : {}) })
const f11 = bench(2, [set(1, 52.5, 13)])
check('7a. 52.5 x 13 bench at 6-8: one session\'s 5% stops it at 55 (one step), not the outgrown 57.5', f11?.kg === 55, f11)
const sq13 = squat(2, [set(1, 100, 13)])
check('7a2. ...a squat 100 x 13 at 6-8 follows past one step, to at most 10% (110)', (sq13?.kg ?? 0) > 102.5 && (sq13?.kg ?? 0) <= 110, sq13)
const f20 = bench(2, [set(1, 52.5, 20)])
check('7b. 52.5 x 20: still never past 55 (5% of the session\'s 52.5, on whole steps)', f20?.kg === 55, f20)
const f3 = bench(3, [set(1, 52.5, 11), set(2, 55, 12)])
check('7c. set 3 after a nudged set 2 (55 x 12) stays: the chain has reached the session\'s ceiling', f3 === null, f3)
const sqChain = squat(3, [set(1, 100, 13), set(2, 107.5, 14)])
check('7c2. ...a squat chain stops at 110, 10% over where it started (100), whatever set 2 did', sqChain != null && sqChain.kg <= 110 && sqChain.kg > 107.5, sqChain)
const sqStart = squat(3, [set(1, 105, 13), set(2, 107.5, 14)], INTER, 100)
check('7c3. the ceiling is from the card\'s number for the session (100), not set 1 as typed (105)', sqStart != null && sqStart.kg <= 110, sqStart)
const sqBeg = squat(2, [set(1, 100, 13)], BEGINNER)
const sqNone = squat(2, [set(1, 100, 13)], null)
check('7f. a beginner, or a lifter not known, moves one step (102.5), never the outgrown jump', sqBeg?.kg === 102.5 && sqNone?.kg === 102.5, { sqBeg, sqNone })
const fIn = bench(3, [set(1, 52.5, 11), set(2, 57.5, 8)])
check('7d. a set that lands in the range stays there', fIn === null, fIn)
// 7e, NOT VACUOUS (the lead's review): the same set with no limit goes past 21, so the limit is what holds it.
const dbOpen = ask({ entry: DB, profile: INTER, prescribedReps: '6-8', loggedWorkingSets: [set(1, 20, 14)] })
const dbCap = ask({ entry: DB, profile: { ...capped, dumbbell_max_kg: 21, max_dumbbell_kg: 21 } as UserProfile, prescribedReps: '6-8', loggedWorkingSets: [set(1, 20, 14)] })
check('7e. the follow-up never passes a stated kit limit (it holds at 20 when the next step, 22, is over 21), and does with none', (dbOpen?.kg ?? 0) > 21 && (dbCap === null || dbCap.kg <= 21), { dbOpen, dbCap })

// 8. THE LEAD'S REVIEW, S4: never UP from 28 weeks pregnant or on a lift eased for being away; never off a rep count
// nobody did.
const upBlocked = bench(2, [set(1, 52.5, 13)])
const upHeld = ask({ setNumber: 2, loggedWorkingSets: [set(1, 52.5, 13)], prescribedReps: '6-8', noUp: true })
check('8a. noUp holds the weight a set would have moved up', upBlocked?.direction === 'up' && upHeld === null, { upBlocked, upHeld })
check('8b. ...and a set short of the range still comes down', ask({ loggedWorkingSets: [set(1, 90, 7)], noUp: true })?.direction === 'down')
check('8c. 40 reps on a 6-8 set (asked about, never believed) moves nothing', ask({ prescribedReps: '6-8', loggedWorkingSets: [set(1, 52.5, 40)] }) === null
  && ask({ prescribedReps: '6-8', loggedWorkingSets: [set(1, 52.5, 20)] }) != null)
const panel = readFileSync(new URL('../src/components/exercise/TodayPanel.tsx', import.meta.url), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')
check('8d. the grid passes it, and today\'s card sets it from pregnancy and a stale lift', /noUp: noHeavierToday/.test(grid)
  && /noHeavierToday: lateInPregnancyToday \|\| !!progressionNotes\[ex\.name\]\?\.staleEased/.test(panel) && /lateInPregnancyToday=\{lateInPregnancy\(profile, today\)\}/.test(panel))

console.log(`\n${ran} checks ran, ${failures} failed`)
if (failures > 0) process.exit(1)
