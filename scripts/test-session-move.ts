// ---------------------------------------------------------------------------
// "I'LL DO IT TOMORROW" — THE RULES, BEFORE ANY SCREEN READS THEM.
//
// Measured before this existed (8 Sep 2026, classifyDay directly): saying it
// recorded nothing, so Tuesday's Push & Press showed MISSED on Wednesday
// morning and counted against the week, while Wednesday still resolved to its
// own Pull & Hinge — the session appeared on no day at all.
//
// Ashley's ruling, 8 Sep, chosen over "put it on tomorrow anyway, two sessions
// that day" and "don't move it, just stop the black mark": PUT IT ON THE NEXT
// FREE DAY, AND SAY SO. Both halves are checked here — the landing, and the
// saying, since a move that silently lands two days later is the same class of
// surprise as the one that lands nowhere.
// ---------------------------------------------------------------------------
import {
  resolveMoveTarget, sessionForDate, dayNameOf, addDays, daysBetween,
  parseAlsoDoing, alsoDoingIsLoggable, alsoDoingRow, alsoDoingImplication, alsoDoingLeadClause,
  type SessionMove,
} from '../src/lib/session-move'
import { classifyDay, countsTowardWeekTally } from '../src/hooks/useTrainingWeek'
import type { WorkoutDay } from '../src/lib/types'
import { readFileSync } from 'fs'

let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 300)}` : ''}`) }
}

const lifting = (day: string, focus: string): WorkoutDay =>
  ({ day, focus, exercises: [{ name: 'Barbell Bench Press', sets: 3, reps: '6-8', rest: '180s', substitution: 'x' }] }) as unknown as WorkoutDay
const walkDay = (day: string): WorkoutDay => ({ day, focus: 'Walk', exercises: [] }) as unknown as WorkoutDay

// Monday / Tuesday / Thursday / Saturday, the harness's own shape. Wednesday
// is a walk (prescribed, but no lifting); Friday and Sunday are absent.
const plan: WorkoutDay[] = [
  lifting('Monday', 'Full Body Power'),
  lifting('Tuesday', 'Push & Press'),
  walkDay('Wednesday'),
  lifting('Thursday', 'Pull & Hinge'),
  lifting('Saturday', 'Squat & Carry'),
]
// 2026-09-07 is a Monday, so 08 Tue, 09 Wed, 10 Thu, 11 Fri, 12 Sat, 13 Sun.
const MON = '2026-09-07', TUE = '2026-09-08', WED = '2026-09-09'
const THU = '2026-09-10', FRI = '2026-09-11', SAT = '2026-09-12', SUN = '2026-09-13'
/** One mesocycle week, Monday to Sunday — the shape the strip already draws. */
const weekOf = (d: string) => (daysBetween(MON, d) < 0 ? 0 : daysBetween(MON, d) > 6 ? 2 : 1)

// ---------------------------------------------------------------------------
console.log('\n[1] The calendar helpers, because everything below rests on them')
// ---------------------------------------------------------------------------
check('a date knows its own weekday', dayNameOf(TUE) === 'Tuesday' && dayNameOf(SUN) === 'Sunday', [dayNameOf(TUE), dayNameOf(SUN)])
check('...read at midday, so no timezone can shift the day it lands on',
  /T12:00:00/.test(readFileSync('src/lib/session-move.ts', 'utf8')))
check('adding days crosses a month end', addDays('2026-09-30', 1) === '2026-10-01', addDays('2026-09-30', 1))
check('...and a year end', addDays('2026-12-31', 1) === '2027-01-01', addDays('2026-12-31', 1))
check('the gap between two dates is signed', daysBetween(TUE, THU) === 2 && daysBetween(THU, TUE) === -2)
// These asked hasSessionOn, which was deleted on 10 Sep 2026 — an exported
// naive plan lookup is what put resolveMoveTarget on the wrong answer. Same
// three facts, asked of sessionForDate, which is now the only way to ask.
const runsOn = (d: string) => {
  const r = sessionForDate({ date: d, plan, moves: [] })
  return !!r.day && r.day.exercises.length > 0
}
check('a lifting day has a session', runsOn(TUE))
check('a walk day does NOT — nothing to move, and nothing in the way', !runsOn(WED))
check('a day the plan never mentions does not either', !runsOn(SUN))

// ---------------------------------------------------------------------------
console.log('\n[2] "I\'ll do it tomorrow" when tomorrow is free')
// ---------------------------------------------------------------------------
const easy = resolveMoveTarget({ fromDate: TUE, requestedDate: WED, todayDate: TUE, plan, weekOf })
check('it lands on the day she asked for', easy.ok && easy.date === WED, easy)
check('...named as that day', easy.ok && easy.dayName === 'Wednesday', easy)
check('...and it says so was the day she wanted, so the coach need not explain',
  easy.ok && easy.asWanted === true, easy)

// ---------------------------------------------------------------------------
console.log('\n[3] Ashley\'s ruling: tomorrow is busy, so take the next free day')
// ---------------------------------------------------------------------------
// Wednesday is a walk day and therefore free. Move Wednesday out of the way to
// make tomorrow genuinely busy: Tuesday -> Wednesday is fine, so ask about
// MONDAY's session going to Tuesday, which already has Push & Press.
const busy = resolveMoveTarget({ fromDate: MON, requestedDate: TUE, todayDate: MON, plan, weekOf })
check('it does NOT stack two sessions on the day she named', busy.ok && busy.date !== TUE, busy)
check('...it takes the next genuinely free day instead', busy.ok && busy.date === WED, busy)
check('...and says the day she asked for was not the one', busy.ok && busy.asWanted === false, busy)
check('...naming that day, so the coach can explain rather than surprise her',
  busy.ok && busy.requestedDayName === 'Tuesday', busy)

// ---------------------------------------------------------------------------
console.log('\n[4] No day named at all — "I\'ll do it later in the week"')
// ---------------------------------------------------------------------------
const soonest = resolveMoveTarget({ fromDate: TUE, requestedDate: null, todayDate: TUE, plan, weekOf })
check('it takes the soonest free day', soonest.ok && soonest.date === WED, soonest)
check('...and does not claim to be the day she wanted, because she named none',
  soonest.ok && soonest.asWanted === false, soonest)

// ---------------------------------------------------------------------------
console.log('\n[5] The two rules that stop a move making a mess')
// ---------------------------------------------------------------------------
// Every remaining day of the week already has a session on it.
const packed: WorkoutDay[] = [
  lifting('Monday', 'A'), lifting('Tuesday', 'B'), lifting('Wednesday', 'C'),
  lifting('Thursday', 'D'), lifting('Friday', 'E'), lifting('Saturday', 'F'), lifting('Sunday', 'G'),
]
const nowhere = resolveMoveTarget({ fromDate: TUE, requestedDate: WED, todayDate: TUE, plan: packed, weekOf })
check('a week with no free day refuses rather than doubling one up',
  !nowhere.ok && nowhere.reason === 'no_free_day', nowhere)
check('...and says why, in words a person can act on',
  !nowhere.ok && /no free day/i.test(nowhere.message), nowhere)

// The plan repeats weekly, so next Wednesday already holds its own copy of
// every session. A move that crossed the boundary would put Push & Press on
// the calendar twice at two different prescribed loads.
const nextWeek = resolveMoveTarget({ fromDate: SAT, requestedDate: addDays(SAT, 2), todayDate: SAT, plan, weekOf })
// RE-ANCHORED 14 Nov 2026 (QA: "no free day left" while a day sat free): asked for next week's Monday, it lands on the
// free Sunday of its OWN week and says why. The property is unchanged: it never crosses into the next plan week.
check('a move never crosses into the next plan week',
  nextWeek.ok && nextWeek.date === SUN && weekOf(nextWeek.date) === weekOf(SAT) && nextWeek.requestedWhyNot === 'other_week', nextWeek)
// Sunday is free and in the same week, so Saturday CAN move — one day, not two.
const sunday = resolveMoveTarget({ fromDate: SAT, requestedDate: SUN, todayDate: SAT, plan, weekOf })
check('...but a free day inside the same week is still reachable',
  sunday.ok && sunday.date === SUN, sunday)

// ---------------------------------------------------------------------------
console.log('\n[6] Refusals that are about the day, not the calendar')
// ---------------------------------------------------------------------------
const nothingThere = resolveMoveTarget({ fromDate: WED, requestedDate: THU, todayDate: WED, plan, weekOf })
check('a day with no lifting on it has nothing to move',
  !nothingThere.ok && nothingThere.reason === 'no_session', nothingThere)
check('...and says which day it means', !nothingThere.ok && /Wednesday/.test(nothingThere.message), nothingThere)

const already: SessionMove[] = [{ fromDate: TUE, toDate: WED }]
const twice = resolveMoveTarget({ fromDate: TUE, requestedDate: THU, todayDate: TUE, plan, weekOf, existing: already })
check('a session already moved is not moved again silently',
  !twice.ok && twice.reason === 'already_moved', twice)
check('...and the refusal names where it went', !twice.ok && /Wednesday/.test(twice.message), twice)

// Two moves must not stack on the one free day either.
const secondMove = resolveMoveTarget({ fromDate: MON, requestedDate: WED, todayDate: MON, plan, weekOf, existing: already })
check('a day already receiving a move is not free for a second one',
  secondMove.ok === false || (secondMove.ok && secondMove.date !== WED), secondMove)

// ---------------------------------------------------------------------------
console.log('\n[7] Never into the past')
// ---------------------------------------------------------------------------
// Yesterday's session, asked about today. Today is Wednesday; Wednesday is a
// walk day, so today itself is free and is the right answer.
const yesterday = resolveMoveTarget({ fromDate: TUE, requestedDate: null, todayDate: WED, plan, weekOf })
check('yesterday\'s session can be run today when today is free',
  yesterday.ok && yesterday.date === WED, yesterday)
check('...and never earlier than today', yesterday.ok && daysBetween(WED, yesterday.date) >= 0, yesterday)
// A day she names that has already gone is scanned past, not refused.
const staleAsk = resolveMoveTarget({ fromDate: MON, requestedDate: TUE, todayDate: THU, plan, weekOf })
check('a day she names that has already gone is scanned past, not refused',
  staleAsk.ok && daysBetween(THU, staleAsk.date) > 0, staleAsk)
check('...landing on the next free day from today', staleAsk.ok && staleAsk.date === FRI, staleAsk)

// ---------------------------------------------------------------------------
console.log('\n[8] What each day then shows')
// ---------------------------------------------------------------------------
const moves: SessionMove[] = [{ fromDate: TUE, toDate: WED }]
const origin = sessionForDate({ date: TUE, plan, moves })
check('the day it came from has nothing left to do', origin.day === null, origin)
check('...and knows where it went', origin.movedTo?.dayName === 'Wednesday', origin)
check('...and is not itself a destination', origin.movedFrom === null, origin)

const target = sessionForDate({ date: WED, plan, moves })
check('the day it went to runs that session', target.day?.focus === 'Push & Press', target)
check('...called by the day it came FROM, not the day it landed on',
  target.movedFrom?.dayName === 'Tuesday' && target.movedFrom?.date === TUE, target)
check('...and its own walk day does not also appear', target.day?.focus !== 'Walk', target)

const untouched = sessionForDate({ date: THU, plan, moves })
check('every other day is exactly what the plan says', untouched.day?.focus === 'Pull & Hinge', untouched)
check('...with no move on it either way', untouched.movedFrom === null && untouched.movedTo === null, untouched)

const noMoves = sessionForDate({ date: TUE, plan, moves: [] })
check('and with no moves at all, nothing changes about any day',
  noMoves.day?.focus === 'Push & Press' && noMoves.movedTo === null, noMoves)

// ---------------------------------------------------------------------------
console.log('\n[9] The week strip, from classifyDay itself')
// ---------------------------------------------------------------------------
const dashDay = (over: Record<string, unknown> = {}) =>
  ({ date: '', metric: null, nutrition: null, session: null, exercises: [], workingLogs: [], warmupLogs: [], cardioLogs: [], ...over }) as never

// Origin: Tuesday, seen from Thursday. Without the move this is the 'missed'
// the whole feature exists to stop.
check('without the move, the origin is missed — the measurement this began from',
  classifyDay('Tuesday', TUE, THU, plan, undefined, MON) === 'missed',
  classifyDay('Tuesday', TUE, THU, plan, undefined, MON))
check('with the move, it is moved, not missed',
  classifyDay('Tuesday', TUE, THU, plan, undefined, MON, moves) === 'moved',
  classifyDay('Tuesday', TUE, THU, plan, undefined, MON, moves))
check('...and it does not count against her week',
  !countsTowardWeekTally('moved'))

// Target: Wednesday is a walk day, so without the move it is 'recovery' and
// owes nothing. With the move it is a training day that is due.
check('without the move, the target owes nothing',
  classifyDay('Wednesday', WED, TUE, plan, undefined, MON) === 'recovery',
  classifyDay('Wednesday', WED, TUE, plan, undefined, MON))
check('with the move, the target is a training day',
  classifyDay('Wednesday', WED, TUE, plan, undefined, MON, moves) === 'due',
  classifyDay('Wednesday', WED, TUE, plan, undefined, MON, moves))
check('...so the week still owes exactly the same number of sessions',
  countsTowardWeekTally('due') && !countsTowardWeekTally('moved'))

// Logged work outranks the move, exactly as it outranks a swap and a chosen
// rest: someone who said they would move it and trained anyway earned the tick.
const trained = dashDay({ session: { is_completed: true }, workingLogs: [{ id: 'x' }] })
check('training it anyway still counts as done',
  classifyDay('Tuesday', TUE, THU, plan, trained, MON, moves) === 'done',
  classifyDay('Tuesday', TUE, THU, plan, trained, MON, moves))
const partial = dashDay({ session: { is_completed: false }, workingLogs: [{ id: 'x' }] })
check('...and part-training it still reads as part-done',
  classifyDay('Tuesday', TUE, THU, plan, partial, MON, moves) === 'partial',
  classifyDay('Tuesday', TUE, THU, plan, partial, MON, moves))

check('no moves at all leaves every day classified exactly as before',
  classifyDay('Tuesday', TUE, THU, plan, undefined, MON, []) === 'missed'
  && classifyDay('Wednesday', WED, TUE, plan, undefined, MON, []) === 'recovery')

// ---------------------------------------------------------------------------
console.log('\n[10] Every screen through the one resolver, and the tool behind it')
// ---------------------------------------------------------------------------
const src = (f: string) => readFileSync(f, 'utf8')
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

const hook = strip(src('src/hooks/useTrainingWeek.ts'))
check('the hook reads both ends of a move, not only the in-window origins',
  /getSessionMovesInRangeChecked\(profileId, from, to\)/.test(hook))
check('...and one failing read cannot blank the whole strip',
  /getSessionMovesInRangeChecked\(profileId, from, to\)\.catch\(/.test(hook))
check('...and hands the moves to classifyDay', /classifyDay\([^)]*, moves(, pausedSince)?\)/.test(hook))

// A MOVED SESSION LEAVES TODAY. The first version kept it on screen under a
// banner with "It's still here if you want it today", copying the swapped
// day. Ashley, 8 Sep 2026, on her phone: "it didnt move my workout." The
// resolver already blanks the origin (§8); what these pin is that neither
// screen puts the session back.
const panel = strip(src('src/components/exercise/TodayPanel.tsx'))
// RE-ANCHORED 4 Dec 2026: the resolution moved into resolveTodaysWorkout (session-review.ts) so the coach reads
// today's session the way this tab does; the tab must call it with its own cell, and it must keep both halves.
const resolver = strip(src('src/lib/session-review.ts'))
const resolverBody = resolver.slice(resolver.indexOf('export function resolveTodaysWorkout'), resolver.indexOf('export function resolveTodaysWorkout') + 600)
check('the Exercise tab blanks a moved-away day rather than re-reading the plan',
  /* the resolver's day, or it through the workout-types stand-down (P3c), which only takes away */ (/const workout = resolveTodaysWorkout\(todayCell, borrowedDayName/.test(panel) || (/const storedWorkout = resolveTodaysWorkout\(todayCell, borrowedDayName/.test(panel) && /const workout = useMemo\(\(\) => withTypesStoodDown\(storedWorkout, /.test(panel))) &&
  /return cell\?\.movedTo\s*\?\s*undefined\s*:/.test(resolverBody))
check('...and still takes an ordinary day from the same hook, not its own plan lookup',
  // RE-ANCHORED 29 Nov 2026 (device test B2): the tour's practice day now answers between the two, by date.
  /\(cell\?\.session \?\? undefined\) \?\? (?:shownOnDate)?\([^\n]*liveWeekPlan\.find/.test(resolverBody))
const movedBranchAt = panel.indexOf('isMovedAway && movedAwayTo ? (')
const restBranchAt = panel.indexOf('isRestDay ? (')
check('a moved day has its own branch, ahead of the rest-day one — it is not a rest day',
  movedBranchAt >= 0 && restBranchAt > movedBranchAt, { movedBranchAt, restBranchAt })
const movedBranch = panel.slice(Math.max(0, movedBranchAt), Math.max(0, restBranchAt))
check('...which shows the moved-day card', /<MovedDayCard/.test(movedBranch))
check('...and none of the session', movedBranch.length > 0 && !/ExerciseRow|SupersetGroup|WarmupSection|startSession/.test(movedBranch))
check('...and no Start button at all: the CTA keeps its rest-day guard and the label no longer names a move',
  /!isRestDay && !isActiveRecovery && workout && status === 'idle'/.test(panel) && !/movedAwayTo \? 'Train it anyway'/.test(panel))
check('the way back UNMAKES the move, with the write the chat\'s Undo uses',
  /await setSessionMove\(profileId, today, null\)/.test(panel))
check('...and then re-reads the week and tells the app',
  /refreshWeeks\(\); onLogsUpdated\?\.\(\)/.test(panel) && /const refreshWeeks = \(\) => \{ weekTrain\.refresh\(\); stripWeek\.refresh\(\) \}/.test(panel))
check('...and the panel re-reads when the CHAT writes a move — the refresh token reaches it',
  /useTrainingWeek\(profileId, today, liveWeekPlan, planCreatedAt, logsVersion[,)]/.test(panel))
check('tomorrow is previewed through the hook, so a move onto tomorrow shows there',
  // RE-ANCHORED 29 Nov 2026 (device test B2): found by DATE now; by name on a Sunday it was the Monday just gone.
  /const tomorrowCell = weekTrain\.days\.find\(d => d\.date === tomorrowDate\)/.test(panel))
check('...and says where an arriving one came from',
  /data-testid="moved-in"[\s\S]{0,240}s session, moved here\./.test(panel))
check('the old "still here if you want it today" is gone', !/still here if you want it today/.test(panel))

const card = strip(src('src/components/exercise/RestDayCard.tsx'))
check('the moved-day card names the session and the day it went to',
  /data-testid="moved-away"[\s\S]{0,160}→ \{toDayName\}/.test(card))
check('...says nothing is owed today, so the empty screen reads as a fact rather than a bug',
  /Nothing owed here today/.test(card))
check('...offers the way back', /Do it today instead/.test(card))
check('...and a failed write says the session is still where it was',
  /still on \{toDayName\}/.test(card))

const home = strip(src('src/lib/dashboard-data.ts'))
check('Home resolves today through the same module',
  /const todayResolved = sessionForDate\(\{ date: todayStr, plan: activeWeekDays, moves \}\)/.test(home))
check('...and tomorrow too, so a move onto tomorrow is not announced as rest',
  // The PROPERTY: tomorrow is resolved through sessionForDate with the moves handed in, whichever plan week's days it looks in.
  /const tomorrowResolved = sessionForDate\(\{ date: tomorrowStr, plan: [^\n]*, moves \}\)/.test(home))
check('...and blanks a moved-away day rather than re-reading the plan',
  /const todayWorkoutDay = todayResolved\.movedTo \? undefined :/.test(home))
check('...with its own status, ahead of rest',
  home.indexOf("status: 'moved'") >= 0 && home.indexOf("status: 'moved'") < home.indexOf("status: 'rest'"))

const homeUi = strip(src('src/components/Dashboard.tsx'))
// RE-ANCHORED 17 Oct 2026 (one-page Home): the session is a row, its states an if-chain in SessionRow.
const movedUiAt = homeUi.indexOf("status === 'moved' && data.session.movedTo")
const restUiAt = homeUi.indexOf("else if (status === 'rest')")
check('Home has a moved branch, ahead of the rest-day one',
  movedUiAt >= 0 && restUiAt > movedUiAt, { movedUiAt, restUiAt })
const movedUi = homeUi.slice(Math.max(0, movedUiAt), Math.max(0, restUiAt))
check('...that says where the session went', /Moved to \$\{data\.session\.movedTo\.dayName\}/.test(movedUi))
check('...and names what left', /data\.session\.focus/.test(movedUi))
check('...and offers nothing to start', movedUi.length > 0 && !/Start session|Continue session/.test(movedUi)
  && /const showCta = homeOffersStart\(status, swappedFor\)/.test(homeUi))
check('...and the old "still here if you want it today" is gone from Home too',
  !/still here if you want it today/.test(homeUi))

// The coach's own days go through the one reader, with the moves as saved (coach-app.ts): a moved session's message
// follows it (test:coach-month "moved-follows-the-day" asks what is then said).
const coachApp = strip(src('src/lib/coach-app.ts'))
check('the coach reads each day through the moves as saved',
  /sessionRows\.filter\(r => r\.moved_to_date\)\.map\(r => \(\{ fromDate: r\.date, toDate: r\.moved_to_date! \}\)\)/.test(coachApp) && /sessionForDate\(\{ date, plan: planDaysForDate\(date, today, liveWeekPlan, mesocycle, planCreatedAt\)\.days, moves \}\)/.test(coachApp))

const ctx = strip(src('src/lib/chat-plan-context.ts'))
check('the coach is TOLD about a move rather than left to infer it',
  /THEY MOVED IT TO \$\{today\.movedTo\.dayName\.toUpperCase\(\)\}/.test(ctx))
check('...and told when today is the receiving end', /MOVED TO TODAY at their request/.test(ctx))

const fn = strip(src('supabase/functions/chat-gemini/index.ts'))
check('the tool exists', /name: "propose_session_move"/.test(fn))
check('...and PROPOSES rather than writing — nothing lands without a tap',
  /kind: "propose_session_move",[\s\S]{0,200}rawArgs:/.test(fn))
check('...and the server does not pick the day',
  /rawArgs: \{\s*from_date: args\.from_date, to_date: args\.to_date, reason: args\.reason,/.test(fn))
// THE PASSENGER (Phase 2, 9 Sep 2026): "I'm going to Muay Thai tonight and
// will do this morning's session tomorrow" is one move with an activity riding
// along. Its timing is read from the MESSAGE on the server, never trusted from
// the model — "tonight" logs nothing yet.
check('...and forwards what they are doing instead, with its timing read from the message',
  /also_doing_activity:/.test(fn) && /also_doing_timing: typeof args\.also_doing_activity === "string" \? eventTiming\(message, args\.also_doing_activity\)/.test(fn))
check('...and a duration only when the message states it',
  /also_doing_duration_minutes: \(\(\) => \{[\s\S]{0,300}statedDurationsMinutes\(message\)\.some/.test(fn))
check('the swap handler re-routes a combined sentence to the move card instead of writing the day off',
  /const sessionStillHappening = doingVerb\.test\(message\) && sessionWord\.test\(message\) && laterDay\.test\(message\)/.test(fn)
  && /if \(sessionStillHappening\) \{[\s\S]{0,600}kind: "propose_session_move"/.test(fn))
check('...and the prompt says the same in words', /WHEN ONE SENTENCE SAYS BOTH/.test(fn))
check('the prompt distinguishes it from a rest and from a swap',
  /IS A MOVE, NOT A REST AND NOT A SWAP/.test(fn))
check('...and the old "there is no tool for it" rule is corrected rather than left standing',
  /THE EXCEPTION: moving a prescribed session to another DAY is now real/.test(fn))

const chat = strip(src('src/components/ChatAssistant.tsx'))
check('the card is built against the LIVE plan, not the model\'s args',
  /const target = resolveMoveTarget\(\{/.test(chat))
check('...and a refusal says which of the four things went wrong',
  /else refusal = move\.reason/.test(chat))
check('the confirm branch writes the move', /await executeSessionMove\(profile, payload\)/.test(chat))
check('...and undo clears it', /await undoSessionMove\(profile\.id, row\.payload/.test(chat))
check('the chat\'s own week re-reads after a write, so a second move cannot land on the day the first just filled',
  /useTrainingWeek\(profile\.id, activeSession\.date, liveWeekDays, planCreatedAt \?\? profile\.created_at, dataVersion \+ ownWriteVersion[,)]/.test(chat))

// ---------------------------------------------------------------------------
console.log('\n[11] The coach says something with the card')
// ---------------------------------------------------------------------------
// Ashley, 8 Sep 2026, on a move card under the eleven-word constant "Want me
// to move that session?": "it doesnt give me any sort of message it just
// gives a straight up swap confirmation." The bubble stays client-authored
// (D1 — the model never writes it), but the code that resolved the day now
// writes a sentence that names it.
check('the bubble above a card prefers the builder\'s own sentence',
  /if \(pendingAction\.diff\.lead\) return pendingAction\.diff\.lead/.test(chat))
check('...and still has the per-kind fallback, so a builder without one degrades to today, never to nothing',
  /return 'Want me to move that session\?'/.test(chat))
const moveBuilderAt = chat.indexOf('const buildSessionMoveProposal')
const moveBuilderEnd = chat.indexOf('\n  const build', moveBuilderAt + 10)
const moveBuilder = chat.slice(moveBuilderAt, moveBuilderEnd > moveBuilderAt ? moveBuilderEnd : undefined)
const leads = [...moveBuilder.matchAll(/`([^`]*won't count as missed\.)`/g)].map(m => m[1])
check('the move card carries a lead for the day she asked for AND for the re-route', leads.length === 2, leads)
// The origin day is the day the session CAME FROM, which after a re-move is
// not the day it was sitting on — `remapFrom` carries the original. So the
// name in the lead is pinned as the remap-aware one, and the binding behind it
// is pinned too: a lead that named the day it merely LANDED on would read as
// "Wednesday's Push & Press" for a session that is Tuesday's, and would fail
// here rather than passing on a variable that happens to exist.
check('the origin name the lead uses is the TRUE origin, resolved through the remap',
  /const trueFromDayName = target\.remapFrom\s*\n\s*\?/.test(moveBuilder), null)
// WHICH THREE FACTS, AND WHERE THEY ARE ALLOWED TO SIT. Until 15 Sep 2026 all
// three had to appear in the reason BRANCH, because the branch was the whole
// sentence. Ashley's "Want me to X?" grammar moved the session name into the
// ask that follows it, so the branch alone no longer carries all three and the
// assembled lead does. Checking the branch would now fail on a card that says
// everything it should — so the fact-coverage check reads the WHOLE lead
// expression, and the per-branch loop keeps only the claim check, which is
// about the words in that branch and nothing else.
// LINE-BASED, not a backtick-matching regex: the lead now nests a template
// literal inside ${ask(`...`)}, and any /`[^`]*`/ shape stops at that inner
// backtick and silently drops the half of the sentence that holds the session
// name. Caught by the check going red against a lead that does name it.
const assembledLead = (moveBuilder.split('\n').find(l => l.trim().startsWith('lead:')) ?? '') + leads.join(' ')
check('the lead names the landing day, the origin day and the session',
  /\$\{target\.dayName\}/.test(assembledLead) && /\$\{trueFromDayName\}/.test(assembledLead)
    && /\$\{session\.focus\}/.test(assembledLead), assembledLead.slice(0, 200))
for (const lead of leads) {
  check('...and claims nothing has happened yet',
    !/\b(moved|has been|is now|done)\b/.test(lead), lead)
}
// RE-ANCHORED 15 Sep 2026. This pinned the lead's exact source text, "Shall
// I?" included, so Ashley's change of grammar that day ("Want me to X?") made
// it red without anything being wrong. The PROPERTY it was protecting is
// right and was kept: whatever the wording, the question is the last thing
// read before the buttons, and any passenger clause comes before it. Pinned
// now on the shape — the lead ends in a call to ask(), after the clause.
check('...and every lead ends as a question, after any passenger clause',
  /lead: `\$\{leadBase\}\$\{alsoDoing \? alsoDoingLeadClause\(alsoDoing\) : ''\} \$\{ask\(/.test(moveBuilder), null)
// RE-ANCHORED 14 Nov 2026 (his live test: "Sunday already has a session" when Sunday was a rest day): the reason is now
// the real one (gone, another training week, or a session), worded once and named from the day he asked for.
check('the re-routed lead says why the day changed',
  leads.some(l => /^\$\{whyNot\}, so/.test(l))
    && /whyNot = [^\n]*requestedDayName/.test(moveBuilder) && /already has a session/.test(moveBuilder) && /different training week/.test(moveBuilder), leads)
// Same re-anchoring, same reason. The clause this used to require in the lead
// ("so it won't show as missed") now sits in the card's implications, where
// the rest-day card already said it verbatim — so the fact a person reads is
// unchanged and only its position moved.
const restBuilder = chat.slice(chat.indexOf('buildRestDayProposal ='), chat.indexOf('buildSwapForActivityProposal ='))
check('the rest-day card got the same treatment',
  /lead: ask\(/.test(restBuilder) && /won't count as a missed session/.test(restBuilder), null)
const store = strip(src('src/lib/pending-actions-store.ts'))
check('the lead rides on the diff, optional, so older rows still render', /lead\?: string/.test(store))

const exec = strip(src('src/lib/pending-action-executor.ts'))
check('the write is reported honestly — a failed save is not a moved session',
  /if \(!ok\) \{[\s\S]{0,200}Couldn't move that session/.test(exec))
// THE PROPERTY, not the `await`: since 27 Oct 2026 the undo RETURNS the write's result (an Undo that did not save
// says so), so the call is `return setSessionMove(...)`. What this protects is that it clears the one column.
check('undo clears the column rather than writing a second fact',
  /return payload\.writes \? writeDayChange\(profileId, \{ writes: payload\.writes, clears: payload\.clears \}, true\) : setSessionMove\(profileId, payload\.fromDate, null\)/.test(exec))

// ---------------------------------------------------------------------------
console.log('\n[12] Home, from the aggregator itself — a moved day is moved, not rest')
// ---------------------------------------------------------------------------
// The same nothing-answering client test-plan-unknown uses: what today IS is
// decided by the plan and the moves, not by any store this reads.
function fakeFrom(_table: string) {
  const api: Record<string, unknown> = {
    select: () => api, eq: () => api, gte: () => api, lte: () => api, lt: () => api,
    gt: () => api, in: () => api, order: () => api, limit: () => api, not: () => api,
    maybeSingle: async () => ({ data: null, error: null }),
    single: async () => ({ data: null, error: null }),
    then: (resolve: (v: unknown) => void) => Promise.resolve().then(() => resolve({ data: [], error: null })),
  }
  return api
}
const { setSupabaseClient } = await import('../src/lib/supabase')
setSupabaseClient({ from: fakeFrom } as never)
const { loadDashboardData } = await import('../src/lib/dashboard-data')
const homeProfile = {
  id: '00000000-0000-4000-8000-000000000001',
  age: 30, gender: 'male', height_cm: 178, weight_kg: 80, activity_level: 'moderate',
  primary_goal: 'strength', goal: 'strength', equipment_access: 'full_gym', injuries: [],
  training_style: 'hybrid', training_experience: 'intermediate', session_duration_preference: '45-60',
  training_days: [], weekly_schedule: {}, dietary_preferences: [], concurrent_activities: [],
  macro_calculation_mode: 'STANDARD_STATIC', recovery_capacity: 'moderate',
  created_at: '2026-09-01T00:00:00.000Z',
} as never
const homeOn = (dayName: string, todayStr: string, withMoves: SessionMove[]) => loadDashboardData({
  profile: homeProfile, macros: null, exercisePlan: plan, mesocycle: [], moves: withMoves,
  planCreatedAt: '2026-09-01T00:00:00.000Z', todayLogs: [], liveWeek: 1,
  dayName, todayStr, now: new Date(`${todayStr}T09:00:00`),
})
const homeOrigin = await homeOn('Tuesday', TUE, moves)
check('the day it left is "moved" — not rest, not a session to start', homeOrigin.session.status === 'moved', homeOrigin.session.status)
check('...naming what left', homeOrigin.session.focus === 'Push & Press', homeOrigin.session.focus)
check('...and where it went', homeOrigin.session.movedTo?.dayName === 'Wednesday', homeOrigin.session.movedTo)
check('...with nothing to do today', homeOrigin.session.setsPlanned === 0 && homeOrigin.session.exerciseCount === 0 && homeOrigin.session.estimatedMinutes === null, homeOrigin.session)
check('...and tomorrow\'s line is that session', /Tomorrow: Push & Press/.test(homeOrigin.tomorrowLabel ?? ''), homeOrigin.tomorrowLabel)
const homeTarget = await homeOn('Wednesday', WED, moves)
check('the day it went to is an ordinary session, from where it came', homeTarget.session.status === 'not_started' && homeTarget.session.focus === 'Push & Press' && homeTarget.session.movedFrom?.dayName === 'Tuesday', homeTarget.session)
const homePlain = await homeOn('Tuesday', TUE, [])
check('and with no move, Tuesday is Tuesday', homePlain.session.status === 'not_started' && homePlain.session.focus === 'Push & Press' && !homePlain.session.movedTo, homePlain.session)

// ---------------------------------------------------------------------------
console.log('\n[13] The passenger: what she is doing instead rides on the move card')
// ---------------------------------------------------------------------------
// "I didn't train this morning but I'm going to Muay Thai tonight and will do
// this morning's session tomorrow" (8 Sep 2026) is ONE move with an activity
// beside it. Nothing about the activity is logged until it has happened AND
// she said how long — the two facts the old swap tool invented.
const tonight = parseAlsoDoing({ also_doing_activity: 'Muay Thai', also_doing_duration_minutes: null, also_doing_timing: 'future' })
check('a class still to come is carried, with no duration', tonight?.activity === 'Muay Thai' && tonight?.durationMinutes === null && tonight?.timing === 'future', tonight)
check('...and is NOT loggable on confirm', !!tonight && !alsoDoingIsLoggable(tonight))
check('...its row says later today', !!tonight && alsoDoingRow(tonight).after === 'Muay Thai · later today', tonight && alsoDoingRow(tonight))
check('...its implication says nothing is logged yet', !!tonight && /nothing is logged for it yet/.test(alsoDoingImplication(tonight)))
check('...and the coach asks how long afterwards', !!tonight && /tell me how long it went afterwards/.test(alsoDoingLeadClause(tonight)))
const doneClass = parseAlsoDoing({ also_doing_activity: 'Muay Thai', also_doing_duration_minutes: 60, also_doing_timing: 'past' })
check('a class already done at a stated length IS loggable', !!doneClass && alsoDoingIsLoggable(doneClass))
check('...its row carries the minutes', !!doneClass && alsoDoingRow(doneClass).after === 'Muay Thai · 60 min')
check('...and its implication says it will be logged on confirm', !!doneClass && /goes in your log at 60 min when you confirm/.test(alsoDoingImplication(doneClass)))
const vague = parseAlsoDoing({ also_doing_activity: 'a run', also_doing_timing: 'unclear' })
check('no duration → not loggable, and the coach asks', !!vague && !alsoDoingIsLoggable(vague) && /how long/.test(alsoDoingImplication(vague)))
check('a non-number or absurd duration is dropped, never rounded into a log',
  parseAlsoDoing({ also_doing_activity: 'x', also_doing_duration_minutes: 'sixty' })?.durationMinutes === null
  && parseAlsoDoing({ also_doing_activity: 'x', also_doing_duration_minutes: 900 })?.durationMinutes === null)
check('no activity → no passenger', parseAlsoDoing({}) === null)
check('unknown timing stays unclear — never assumed to have happened', parseAlsoDoing({ also_doing_activity: 'x' })?.timing === 'unclear')
const exec2 = strip(src('src/lib/pending-action-executor.ts'))
check('confirming writes the activity through the client\'s cardio path, guarded by the same rule',
  /if \(payload\.alsoDoing && alsoDoingIsLoggable\(payload\.alsoDoing\)\) \{[\s\S]{0,400}saveCardioLog\(\{/.test(exec2))
check('...and undo leaves a logged activity in place — a plan is undone, a fact is not',
  // The function's own body only: it ends where the next export starts (a later function may delete its own logs).
  (() => { const at = exec2.indexOf('export async function undoSessionMove'); const end = exec2.indexOf('\nexport ', at + 10); return at > 0 && !/deleteCardioLog/.test(exec2.slice(at, end > 0 ? end : undefined)) })())
const chat2 = strip(src('src/components/ChatAssistant.tsx'))
check('the card gets the passenger row and its implication',
  /\.\.\.\(alsoDoing \? \[alsoDoingRow\(alsoDoing\)\] : \[\]\)/.test(chat2) && /alsoDoingImplication\(alsoDoing\)/.test(chat2))
check('the receipt labels the activity with the day it LEFT',
  /label: i === 0 \? payload\.toDayName : payload\.fromDayName/.test(chat2))

console.log(failures === 0 ? `\nAll session-move checks passed.\n` : `\n${failures} check(s) FAILED.\n`)
process.exit(failures === 0 ? 0 : 1)
