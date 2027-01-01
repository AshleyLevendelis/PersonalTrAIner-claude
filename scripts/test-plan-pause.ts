// ---------------------------------------------------------------------------
// A PLAN PAUSE (his ruling 14 Nov 2026, "Add a pause"; docs/plans/plan-pause.md). While paused: no session is due,
// nothing is missed, no workout reminder or cheerful nudge (chat or phone), meals carry on; Profile, today's card,
// Home and the coach all pause and resume through one function. One exit, at the bottom.
// ---------------------------------------------------------------------------
import fs from 'fs'
import { classifyDay, countsTowardWeekTally } from '../src/hooks/useTrainingWeek'
import { GLYPH, STATE_LABEL } from '../src/lib/week-glyphs'
import { isPausedOn, setPlanPausedSince, planPausedSince, PAUSE_WORDS } from '../src/lib/plan-pause'
import { decide, type DecideState } from '../src/lib/coach-decide'
import { RED_FLAG_WORDS } from '../src/lib/red-flag'
import type { WorkoutDay } from '../src/lib/types'

let failures = 0
let ran = 0
import { todayStartBlockedBy } from '../src/lib/one-page'
const check = (name: string, ok: boolean, detail?: unknown) => {
  ran++
  if (ok) console.log(`  ok: ${name}`)
  else { failures++; console.error(`  FAIL: ${name}${detail !== undefined ? ` — ${JSON.stringify(detail).slice(0, 300)}` : ''}`) }
}
const strip = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').replace(/^\s*\/\/.*$/gm, '')
const read = (p: string) => strip(fs.readFileSync(p, 'utf8'))

console.log('\n1. A paused day is neither due nor missed')
{
  const plan = [{ day: 'Monday', focus: 'Legs', exercises: [{ name: 'Goblet Squat', sets: 3, reps: '8', rest: '90s' }] }] as unknown as WorkoutDay[]
  const start = '2026-11-02', today = '2026-11-16'
  // Mondays: 9 Nov (before the pause), 16 Nov (today), 23 Nov (ahead). Pause from 12 Nov.
  const day = (date: string, since: string | null, logged = false) => classifyDay('Monday', date, today, plan, logged
    ? { date, workingLogs: [{ exercise_name: 'Goblet Squat' }], cardioLogs: [], session: { is_completed: true } } as never
    : undefined, start, [], since)
  check('a planned day after the pause began and before today is paused, not missed', day('2026-11-16', '2026-11-12') === 'paused' && day('2026-11-16', null) === 'due')
  check('...today is paused, not due; a day ahead is paused, not due', day('2026-11-16', '2026-11-16') === 'paused' && day('2026-11-23', '2026-11-12') === 'paused')
  check('...a day before the pause keeps its own answer (missed stays missed)', day('2026-11-09', '2026-11-12') === 'missed')
  check('...and work logged on a paused day still counts as done', day('2026-11-16', '2026-11-12', true) === 'done')
  check('a paused day is not in the week\'s count', !countsTowardWeekTally('paused') && countsTowardWeekTally('due'))
  check('the strip marks it with its own sign and says "plan paused"', GLYPH.paused === '‖' && STATE_LABEL.paused === 'plan paused')
  check('isPausedOn: from the start day on, never before, never with no pause', isPausedOn('2026-11-12', '2026-11-12') && !isPausedOn('2026-11-11', '2026-11-12') && !isPausedOn('2026-11-12', null))
  setPlanPausedSince('p1', '2026-11-12'); const a = planPausedSince('p1'); setPlanPausedSince('p1', null)
  check('the one store every reader asks holds the date and clears on resume', a === '2026-11-12' && planPausedSince('p1') === null && planPausedSince(undefined) === null)
  // 15 Nov 2026, browser test: paused on a Sunday rest day, Home and Exercise never said so (rest returned first).
  const rest = (date: string, since: string | null) => classifyDay('Sunday', date, today, plan, undefined, start, [], since)
  check('a rest day while paused is paused (so Home and Exercise say so); unpaused it is a rest day', rest('2026-11-15', '2026-11-15') === 'paused' && rest('2026-11-15', null) === 'rest', [rest('2026-11-15', '2026-11-15'), rest('2026-11-15', null)])
  check('...but a rest day before the pause began is still a rest day', rest('2026-11-08', '2026-11-12') === 'rest')
  const emptyDay = [{ day: 'Sunday', focus: 'Recovery', exercises: [] }] as unknown as WorkoutDay[]
  check('...and an empty recovery day while paused is paused too', classifyDay('Sunday', '2026-11-15', today, emptyDay, undefined, start, [], '2026-11-12') === 'paused')
  check('the pause line says a day he would say, never the stored date', PAUSE_WORDS.paused('2026-11-15').startsWith('Plan paused since Sun 15 Nov.') && !/\d{4}-\d{2}-\d{2}/.test(PAUSE_WORDS.alreadyPaused('2026-11-15')), [PAUSE_WORDS.paused('2026-11-15'), PAUSE_WORDS.alreadyPaused('2026-11-15')])
  check('...and promises the eased first session only after 10 days or more away (that is when it eases)', /10 days or more/.test(PAUSE_WORDS.cardLine) && /10 days or more/.test(PAUSE_WORDS.resumed) && /10 days or more/.test(PAUSE_WORDS.offerResume))
  check('Home and Exercise preview no session for tomorrow while paused', /isPausedOn\(addDays\(data\.today, 1\), planPausedSince\(profile\.id\)\) \? null/.test(read('src/components/Dashboard.tsx'))
    && /isScheduledDay\(tomorrowWorkout\) && !isPausedOn\(addDays\(today, 1\), planPausedSince\(profileId \?\? ''\)\)/.test(read('src/components/exercise/TodayPanel.tsx')))
  const hook = read('src/hooks/useTrainingWeek.ts')
  check('every week the app builds asks the store (the strip, the coach\'s weeks, weeks on plan)', (hook.match(/pausedSince: planPausedSince\(profileId\)/g) ?? []).length === 3, (hook.match(/pausedSince: planPausedSince\(profileId\)/g) ?? []).length)
}

console.log('\n2. Nothing unprompted while paused')
{
  const decideFor = (o: Partial<DecideState>) => decide({
    surface: 'chat', now: Date.parse('2026-11-16T12:00:00Z'), today: '2026-11-16', minute: 720, usual: {}, days: { '2026-11-16': { session: true, logged: false } },
    findings: [{ id: 'protein_low', kind: 'other', subject: 'protein', state: 'w' }], sent: [], activity: { lastUserMessageAt: null, lastTrainedAt: null },
    lastActivityDate: '2026-11-15', plannedPast: [], switches: {}, introDone: true, trainingTimeAsked: true, ...o,
  }, f => (f.id === 'red_flag_checkin' ? String(f.data?.text) : 'A fact.'))
  const checkIn = { id: 'red_flag_checkin' as const, kind: 'red_flag_checkin' as const, subject: 'red-flag', state: '1', data: { text: 'how are you?' } }
  const hour = (h: number) => ({ minute: h * 60, now: Date.parse(`2026-11-16T${String(h).padStart(2, '0')}:00:00Z`) })
  check('nothing unprompted while paused, and messages return on resume (the server: test:reach-out)', 'silent' in decideFor({ paused: true, ...hour(18) }) && 'finding' in decideFor({ days: { '2026-11-16': { session: true, logged: true } }, ...hour(18) }))
  check('...except the one check-in after a red flag', (decideFor({ paused: true, redFlagCheckIn: checkIn }) as { text?: string }).text === 'how are you?')
  check('...the server reads the pause off the profile with the settings, and hands it to the decision', /pausedSince: typeof row\?\.plan_paused_since === 'string'/.test(read('supabase/functions/_shared/reach-out-reads.ts')) && /paused: !!settings\.pausedSince,/.test(read('supabase/functions/_shared/reach-out.ts')))
  const chat = read('src/components/ChatAssistant.tsx')
  check('...and the chat hands the pause to the facts and to the decision', /quiet: paused \|\| flagMode === 'quiet',/.test(chat) && /paused: !!\(profile\.plan_paused_since \?\? row\?\.plan_paused_since\),/.test(read('src/lib/coach-app.ts')))
}

console.log('\n3. One function pauses and resumes, from every surface')
{
  const app = read('src/App.tsx')
  // 22 Nov 2026: the due date also pauses (his ruling "A"); the mirror and Home's card take it beside the chosen pause.
  check('the profile reads the pause (as running before the database has it)', /plan_paused_since: typeof profileRow\.plan_paused_since === 'string' \? profileRow\.plan_paused_since : null/.test(app))
  check('...and mirrors it into the store while drawing, so the first strip knows', /if \(profile\?\.id\) \{? ?setPlanPausedSince\(profile\.id, profile\.plan_paused_since \?\? (?:null|dueDatePause)\b/.test(app))
  const h = app.slice(app.indexOf('const handlePlanPause = async'), app.indexOf('const handleProfilePatched'))
  // 12 Dec 2026: the sequence moved into plan-pause.ts runPlanPause (the lead's #14), driven with fakes by
  // test:pause-resume; here, that App hands it today and mirrors what it returns.
  const run = read('src/lib/plan-pause.ts')
  const r = run.slice(run.indexOf('export async function runPlanPause'))
  check('handlePlanPause saves today or null, says "not switched on yet" before the migration, and updates the screen', /today: getLocalDateString\(getAppNow\((?:profile\.)?id\)\)/.test(h) && /const since = opts\.pause \? opts\.today : null/.test(r) && /if \(outcome === 'not-yet'(?: && !opts\.endsPregnancy)?\) return \{ said: PAUSE_WORDS\.notLive \}/.test(r) && /patchProfileFor\(id, \{[^\n]*plan_paused_since: result\.patch!\.plan_paused_since/.test(h))
  check('...handed to Profile, Exercise and the coach', (app.match(/onPlanPause=\{handlePlanPause\}/g) ?? []).length === 3)
  const store = read('src/lib/profile-store.ts')
  check('the write says when the database has no column, never pretends', /if \(isMissingColumnError\(error, 'plan_paused_since'\)\) return 'not-yet'/.test(store))
  check('the migration adds the column', /add column if not exists plan_paused_since date/.test(fs.readFileSync('supabase/migrations/20261114180000_add_plan_paused_since.sql', 'utf8')))
  const today = read('src/components/exercise/TodayPanel.tsx')
  check('today\'s card stops offering the session and offers Resume', /const pausedToday = pausedCardOn\(todayCell, profileId, today\)/.test(today) && /const notThisSession = !!swappedToday \|\| !!setAsideToday \|\| pausedToday/.test(today) && /setResumeError\(await onPlanPause\(false\)\)/.test(today))
  const home = read('src/components/Dashboard.tsx')
  // RE-ANCHORED 5 Dec 2026: Home's reading of the day is one shared function the chat's Start also reads (one-page.ts).
  check('Home says "Plan paused" and offers nothing to start', todayStartBlockedBy({ state: 'paused' }) === 'paused' && /const blockedBy = todayStartBlockedBy\(pausedCardOn\(todayCell, profile\.id, data\.today\) \? \{ state: 'paused' \} : todayCell\)/.test(home) && /const declaredToday = blockedBy === 'swapped' \? null : blockedBy/.test(home) && /declaredToday === 'paused' && !done\) \{\s*title = (?:pausedForDueDate \? PAUSE_WORDS\.dueDateCard : )?PAUSE_WORDS\.card\b/.test(home))
  const prof = read('src/components/ProfileScreen.tsx')
  check('Profile pauses and resumes', /setPauseNote\(await onPlanPause\(!(?:profile\.plan_paused_since|pausedSince)\)\)/.test(prof) && (!/onPlanPause\(!pausedSince\)/.test(prof) || /const pausedSince = planPausedSince\(profileId\) \?\? profile\.plan_paused_since/.test(prof)))
}

console.log('\n4. The coach')
{
  const coach = fs.readFileSync('supabase/functions/chat-gemini/index.ts', 'utf8')
  check('the coach has a pause tool that only carries the request', /name: "propose_plan_pause"/.test(coach) && /kind: "propose_plan_pause",\s*rawArgs: \{ action: args\.action === "resume" \? "resume" : "pause"/.test(coach))
  check('...and is told when the plan is paused, and not to ask about sessions', /THEIR PLAN IS PAUSED since \$\{context\.plan_paused_since\}/.test(coach))
  const chat = read('src/components/ChatAssistant.tsx')
  const b = chat.slice(chat.indexOf('const buildPlanPauseProposal'), chat.indexOf('const buildGoalChangeProposal'))
  check('the card is refused when it would change nothing', /if \(pause && pausedNow\) return \{ ok: false, refusal: PAUSE_WORDS\.alreadyPaused/.test(b) && /if \(!pause && !pausedNow\) return \{ ok: false, refusal: PAUSE_WORDS\.notPaused \}/.test(b))
  check('...and confirms through the same function as Profile', /const failed = onPlanPause \? await onPlanPause\(pause\) : PAUSE_WORDS\.notLive/.test(chat))
  check('a red flag offers the pause, and not when already paused', /\[QUICK_REPLIES: "Pause my plan"\]/.test(RED_FLAG_WORDS.turn(true)) && !/QUICK_REPLIES/.test(RED_FLAG_WORDS.turn(true, true)) && PAUSE_WORDS.pause === 'Pause my plan')
}

console.log(`\n${ran} checks ran, ${failures} failed.`)
if (failures > 0) { console.error('test:plan-pause FAILED'); process.exit(1) }
console.log('A paused plan owes nothing, says nothing unprompted, and pauses and resumes one way everywhere.')
