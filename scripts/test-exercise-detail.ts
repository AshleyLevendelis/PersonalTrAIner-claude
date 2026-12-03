/**
 * Gate: the technique panel, and the 635 cues that had no reader.
 *
 * Ashley: "I want there to be exercise demonstrations in the app and form
 * cues, currently the chat can link to a YouTube video but there's nowhere in
 * the app to see an exercise."
 *
 * She was right that there was nowhere — and the striking part is that the
 * content was already written. Every catalogue entry carries `form_cues` and
 * NOTHING IN THE REPO READ THEM: not the UI, not a prompt, not a test. They
 * shipped in every bundle and were never shown to anyone. (This said "158
 * entries, 635 cues" until 5 Sep 2026, by which point the catalogue held 200
 * and 805 — the counts are printed from the data below rather than retyped.)
 * `coach_note_swap` was barely better, rendered only on the ALTERNATIVES in
 * the swap dialog — so the app would explain a movement you were considering
 * and never the one you were about to perform.
 *
 * §1 protects the data the panel needs. §3 protects the wiring, because a
 * correct dialog nothing opens is the failure mode this repo keeps producing.
 */
import { readFileSync, existsSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { EXERCISE_DATABASE, getExerciseEntry, jointListDisplay } from '../src/lib/exercise-db'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p: string) => readFileSync(join(ROOT, p), 'utf8')
const panel = read('src/components/exercise/ExerciseDetailDialog.tsx')
const row = read('src/components/exercise/ExerciseRow.tsx')
const peek = read('src/components/exercise/PeekPanel.tsx')
const dayList = read('src/components/exercise/ReadOnlyDayList.tsx')
const program = read('src/components/exercise/ProgramBrowse.tsx')
const tab = read('src/components/exercise/ExerciseTab.tsx')
const today = read('src/components/exercise/TodayPanel.tsx')
const swap = read('src/components/exercise/SwapDialog.tsx')

let failures = 0
const check = (label: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${label}`)
  else { failures++; console.error(`  FAIL: ${label}${extra !== undefined ? ` — ${JSON.stringify(extra).slice(0, 240)}` : ''}`) }
}

console.log('\n1. Every exercise can answer "how do I do this?"\n')
const missing = EXERCISE_DATABASE.filter(e => !e.form_cues || e.form_cues.length === 0)
check(`all ${EXERCISE_DATABASE.length} entries have cues`, missing.length === 0, missing.map(e => e.name))
const thin = EXERCISE_DATABASE.filter(e => (e.form_cues ?? []).length < 3)
check('...and none has fewer than three', thin.length === 0, thin.map(e => e.name))
check('every entry has its one-line rationale too',
  EXERCISE_DATABASE.every(e => !!e.coach_note_swap?.trim()))
// The cues were written as internal notes. They are shown to users now, so
// the absence of internal vocabulary is a property worth holding, not luck.
const jargon = EXERCISE_DATABASE.filter(e =>
  (e.form_cues ?? []).some(c => /_|tier[0-9]|substitution|RPE\b|null|undefined/.test(c)))
check('no cue leaks internal vocabulary to the screen', jargon.length === 0,
  jargon.slice(0, 3).map(e => ({ [e.name]: e.form_cues })))

console.log('\n2. The panel shows what it has, and admits what it does not\n')
// MERGED 5 Sep 2026. The panel is now the "How to" tab of one three-tab
// dialog that also absorbed ExerciseHistoryDialog (deleted). Every check
// below still applies — the content did not change, only which tab it sits
// in — so they are kept verbatim rather than relaxed for the restructure.
check('it is one dialog with three tabs, not two dialogs about one exercise',
  /TabsTrigger value="summary"/.test(panel)
  && /TabsTrigger value="history"/.test(panel)
  && /TabsTrigger value="howto"/.test(panel))
check('...and the absorbed dialog is gone, not left behind as a second copy',
  !existsSync(join(ROOT, 'src/components/exercise/ExerciseHistoryDialog.tsx')))
check('the history content really moved in rather than being dropped',
  /derivePRHistory/.test(panel) && /formatCompletedSummary/.test(panel)
  && /ExerciseStrengthChart/.test(panel))
check('it reads cues from the catalogue', /entry\.form_cues\.map/.test(panel))
// 3 Dec 2026 (beta prep batch 3): the heading carries why-in-plan.ts's reason for THIS slot, never the catalogue note
// on its own (an ankle-sprain note shown to a man with no ankle injury).
check('it shows why the exercise is in HIS plan (why-in-plan.ts), not the catalogue note on its own',
  /\{why && \(/.test(panel) && !/\{entry\.coach_note_swap\}/.test(panel))
check('it shows muscles and equipment', /primary_muscles/.test(panel) && /entry\.equipment/.test(panel))
// jointListDisplay exists because `lower_back_axial` is not a phrase — anyone
// with a bad back once read "Loads your lower back axial" on a real screen.
check('joint names go through jointListDisplay, never the raw tag',
  /jointListDisplay\(entry\.indicated_joints/.test(panel)
  && /jointListDisplay\(entry\.contraindicated_joints/.test(panel)
  && !/\{entry\.contraindicated_joints\.join/.test(panel))
check('...and that helper really does render English',
  jointListDisplay(['lower_back_axial', 'knee']) === 'lower back and knee',
  jointListDisplay(['lower_back_axial', 'knee']))
check('an unknown exercise is admitted, not rendered blank', /isn&apos;t in the exercise catalogue/.test(panel))
check('it says what it is not — cues are a reminder, not coaching',
  /reminders, not coaching/.test(panel) && /reason to stop/.test(panel))
// The panel must survive the real data for every entry.
// EACH TAB HOLDS WHAT ITS NAME SAYS (his report 20 Nov 2026: "Summary" showed the muscles it targets, and "How to
// do it" opened a sheet that also held the muscles and a history). Read off the rendered tabs, one slice each.
const tabBody = (v: string) => { const m = panel.match(new RegExp(`<TabsContent value="${v}"[\\s\\S]*?</TabsContent>`)); return m ? m[0] : '' }
const triggers = [...panel.matchAll(/<TabsTrigger value="(\w+)">([^<]+)</g)].map(m => [m[1], m[2].trim()])
check('the tabs read How to, Muscles, History, in that order (the menu lands on the first)',
  JSON.stringify(triggers) === JSON.stringify([['howto', 'How to'], ['summary', 'Muscles'], ['history', 'History']]), triggers)
check('no tab is called "Summary"', !/>\s*Summary\s*</.test(panel))
check('the Muscles tab holds the map and nothing about history or the movement',
  /<MuscleMap/.test(tabBody('summary')) && !/ExerciseStrengthChart|trendLabel|demo_video_id|coach_note_swap|form_cues|demo_image/.test(tabBody('summary')))
check('the trend is on History with the PRs and sessions',
  /ExerciseStrengthChart/.test(tabBody('history')) && /trendLabel/.test(tabBody('history')) && /formatCompletedSummary/.test(tabBody('history')))
check('How to holds the demonstration, the checked video, why it is in the plan and the cues',
  /demo_image/.test(tabBody('howto')) && /demo_video_id/.test(tabBody('howto')) && /data-testid="why-in-plan"/.test(tabBody('howto')) && /form_cues/.test(tabBody('howto')))
check('...and the tab bodies were found (a missing slice cannot pass the checks above vacuously)',
  tabBody('howto').length > 500 && tabBody('summary').length > 50 && tabBody('history').length > 500)
const sample = getExerciseEntry('Deadlifts')
check('a known lift resolves with cues', !!sample && sample.form_cues.length >= 3, sample?.form_cues)

console.log('\n3. It is reachable — from BOTH menus\n')
check('ExerciseTab owns one instance', /<ExerciseDetailDialog/.test(tab) && /detailTarget/.test(tab))
check("today's session menu opens it", /onOpenDetail\(ex\.name\)/.test(row) && /About this exercise/.test(row))
// THE MENU MOVED, AND THIS CHECK MOVED WITH IT. It read PeekPanel, which no
// longer draws its own menu — every browse surface renders through
// ReadOnlyDayList now, so the peek's copy went with the table it was fixing.
// Reading the old file went red for a feature that works, so assert the menu
// where it lives AND the prop threading that reaches it, rather than either
// half alone.
check('the shared browse menu opens it', /onOpenDetail\(ex\.name\)/.test(dayList) && /About this exercise/.test(dayList))
check('...and the peek threads the prop into that menu',
  /onOpenDetail=\{onOpenDetail\}/.test(peek))
// REVERSED 5 Sep 2026, and the old text is kept so the reversal is legible.
// This used to assert the OPPOSITE — "the program view offers history
// instead, not technique" — because that view had no detail dialog wired to
// it and "a menu item that opens nothing is worse than an absent one". True
// then. The two dialogs merged, the program view already opens the merged one
// for history, so withholding the technique item would have hidden a tab the
// user could already reach by tapping the other item — on the one screen
// where you browse lifts you have NOT yet performed.
check('the program view offers technique as well as history now',
  /onOpenHistory=\{onOpenHistory\}/.test(program) && /onOpenDetail=\{onOpenDetail\}/.test(program))
// The prop has to survive the whole thread or the menu item never renders:
// ExerciseTab -> TodayPanel -> ExerciseList -> rowProps -> ExerciseRow.
// SLICED, not windowed. Two earlier versions of this check used a character
// budget — one matched the same three names in ExerciseList's destructuring
// and stayed green when the forwarding was deleted; the next guessed 1200
// when the real distance was 1406 and went red on a correct file. A magic
// number is not a bound. Take the function body and look inside it.
const rowPropsStart = today.indexOf('const rowProps = (')
const rowPropsBody = rowPropsStart < 0 ? '' : today.slice(rowPropsStart, today.indexOf('\n  }', rowPropsStart))
check('rowProps exists to be checked (sanity check on this check)', rowPropsBody.length > 200, rowPropsBody.length)
check('TodayPanel forwards it into rowProps — the line that makes it appear',
  /onOpenDetail/.test(rowPropsBody))
check('...and into the peek', /<PeekPanel[\s\S]{0,2500}?onOpenDetail=\{onOpenDetail\}/.test(today))

console.log('\n4. Searching the catalogue no longer tells you less than browsing it\n')
// The two lists use different loop variables, and that is the discriminator:
// ranked candidates render `c.note` (assembled by getSmartReplacements),
// searched ones map over `exercise`. So `exercise.coach_note_swap` appearing
// at all means the search branch has it. Deliberately NOT a distance-based
// regex — the first version used a 1400-char window, the real gap was 1481,
// and it failed on a correct file.
// The GUARD, not just the string. Replacing the condition with `false` leaves
// `exercise.coach_note_swap` sitting in the unreachable body, and a presence
// check passes on markup that never renders — the dead-code failure again,
// one layer down. Caught by mutation.
check('free-search results carry the coaching note',
  /\{exercise\.coach_note_swap && \(/.test(swap))
check('...and the ranked list still has its own', /\{note\}/.test(swap))

// ---------------------------------------------------------------------------
// THE DIALOG HAS TO BE RENDERED IN BOTH BRANCHES — this is a DEAD CONTROL check.
//
// ExerciseTab returns from two places: the Full Program branch and the session
// branch. The Full Program one rendered <ExerciseDetailDialog>; the session
// one passed onOpenDetail to TodayPanel (so the "How to do it" item appeared
// and set detailTarget) and rendered no dialog at all. State set, nothing
// listening. Ashley found it on her phone, 3 Sep 2026, mid-session — the one
// place a form cue is most wanted.
//
// The existing checks above all confirm the PANEL's content is right. None of
// them could see that on one of two screens the panel is never mounted. So
// this asserts the wiring: every branch that can SET detailTarget must also
// RENDER something that reads it.
// ---------------------------------------------------------------------------
{
  // PER BRANCH, not a file-wide count. The first version of this check
  // compared totals — "as many dialogs as setters" — and passed with the
  // session branch's dialog deleted, because the Full Program branch still
  // had one and only the session branch sets detailTarget. It counted the
  // right things in the wrong scope. Found by mutation, not by reading it.
  // Since 22 Nov 2026 the dialog reads `detailShown`: what was tapped, else the tour's About stop (his "show the
  // about exercise tab"). The property is unchanged: a tap still opens it, because detailShown is detailTarget first.
  const DIALOG_READS_TARGET = /<ExerciseDetailDialog\s+open=\{!!(?:detailTarget|detailShown)\}/
  check('the dialog\'s subject is what was tapped first, the tour only when nothing was',
    /const detailShown = detailTarget \?\?/.test(tab))
  const split = tab.lastIndexOf('\n  return (')
  check('ExerciseTab still has two return branches (sanity check on this check)', split > 0, split)
  const branches = { program: tab.slice(0, split), session: tab.slice(split) }
  for (const [name, body] of Object.entries(branches)) {
    if (!/setDetailTarget\(\{/.test(body)) continue
    check(`the ${name} branch sets detailTarget AND renders the dialog`, DIALOG_READS_TARGET.test(body))
  }
  // At least one branch must actually do it, or the loop above is vacuous.
  check('...and at least one branch was checked', /setDetailTarget\(\{/.test(tab))
  // BOTH branches now, not "at least one". The merge raised the stakes on
  // this check: one missing dialog used to cost the technique panel on one
  // screen; it now costs technique AND history AND the muscle map together.
  for (const [name, body] of Object.entries(branches)) {
    check(`the ${name} branch renders the one merged dialog`, DIALOG_READS_TARGET.test(body))
  }
  // The two menu items must land on DIFFERENT tabs, or merging them threw
  // away the thing that made them two items in the first place.
  check('"About this exercise" opens the technique tab', /tab: 'howto'/.test(tab))
  check('...and the history item opens the history tab', /tab: 'history'/.test(tab))
}


if (failures > 0) { console.error(`\n${failures} check(s) failed\n`); process.exit(1) }
console.log(`\n${EXERCISE_DATABASE.reduce((n, e) => n + (e.form_cues?.length ?? 0), 0)} cues, finally with a reader.\n`)
