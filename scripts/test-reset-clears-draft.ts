/**
 * Gate: "New Plan" really starts a new plan.
 *
 * ROOT INCIDENT, reported live. Tapping New Plan dropped straight onto the
 * review card — every previous answer filled in, Generate armed — instead of a
 * fresh conversation. `handleReset` wiped the profile and six caches but not
 * `fitplan_onboarding_draft`, which is a single GLOBAL key rather than a
 * per-profile one. So the next run restored a draft with every slot confirmed,
 * `readyToGenerate` was true on mount, and the review opened immediately.
 * Completion already cleared it; reset was the one path that did not.
 *
 * WHY THIS IS A LIST AND NOT ONE CHECK. The bug is not "we forgot this key",
 * it is "nothing says which keys a reset owns". So every GLOBAL localStorage
 * key in src/ must be classified here — cleared, or deliberately kept with a
 * stated reason. A new global key fails this until someone decides which it
 * is, which is the only version of this check that stops the next one.
 *
 * Per-profile keys (`something_${profileId}`) are exempt by construction: a
 * reset mints a new profile id, so the next run cannot read the old value.
 */
import { readFileSync, readdirSync, statSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
let failures = 0
const check = (l: string, ok: boolean, extra?: unknown) => {
  if (ok) console.log(`  ok: ${l}`)
  else { failures++; console.error(`  FAIL: ${l}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ''}`) }
}

/** Every global (non-profile-scoped) localStorage key, and what a reset must do with it. */
const KEYS: Record<string, { clear: boolean; why: string }> = {
  fitplan_profile_id: { clear: true, why: 'the profile itself' },
  active_session_cache: { clear: true, why: "the old profile's live session" },
  offline_log_queue: { clear: true, why: 'queued writes for a profile about to become unreachable' },
  exercise_plan_cache: { clear: true, why: "the old profile's plan" },
  user_profile_cache: { clear: true, why: "the old profile" },
  mesocycle_cache: { clear: true, why: "the old profile's mesocycle" },
  fitplan_onboarding_draft: { clear: true, why: 'THE INCIDENT — a kept draft restores every answer and arms Generate' },
  fitplan_onboarding_numeric_draft: { clear: true, why: 'number boxes typed in setup but not yet saved (21 Dec 2026, O1); a new setup starts from nothing' },
  fitplan_last_tab: { clear: true, why: 'found by this gate: the old profile\'s last tab would greet the new one' },
  // Added 9 Oct 2026, and this gate is what asked the question: a question
  // the setup coach parked is handed to the FIRST chat after that setup. Left
  // behind by a reset, it could greet a later plan's first chat instead.
  fitplan_boot_v1: { clear: true, why: "the old plan's copy kept for a fast open (31 Oct 2026); filed under the old profile, so tidiness" },
  'week-read-cache:v1': { clear: true, why: "the old plan's weeks kept for an offline Home (29 Nov 2026, device test B8); filed by profile, so tidiness" },
  fitplan_parked_questions: { clear: true, why: "a question parked during the old plan's setup is not owed to the new one's first chat" },

  fitplan_appearance_v1: { clear: false, why: 'a theme choice is not plan data; resetting it would be a surprise' },
  fitplan_appearance_v2: { clear: false, why: 'same — appearance survives a new plan on purpose' },
  // WHICH DAY SHE SHOPS is a habit, not plan data — the same kind of device
  // preference as the theme above. A new training block can change the
  // DERIVED default (it is the day before the week's first training day), and
  // that recomputes on its own; an explicit choice she made should not be
  // silently forgotten because she rebuilt her week. The snooze inside it
  // expires in 24 hours regardless.
  fitplan_shop_day_v1: { clear: false, why: 'a shopping habit is not plan data; the derived default moves with the plan on its own' },
  fitplan_water_unit_v1: { clear: false, why: 'the unit water is counted in (U3, 5 Dec 2026) is a display choice, like the theme and the shopping day; the water logged lives in the database under the old profile' },
  fitplan_dev_mode: { clear: false, why: 'developer tooling, not user data' },
  fitplan_voice_debug: { clear: false, why: 'a debug toggle the user turned on deliberately' },

  // "New Plan" replaces the training block. It does not un-say "not now" to
  // the email prompt — that answer was about the ACCOUNT, which the new plan
  // is built inside, not about the plan being replaced. Clearing it would
  // re-ask somebody who declined two days ago simply because they rebuilt
  // their week, which is exactly the nagging Ashley's ruling ruled out.
  fitplan_email_prompt_dismissed_until: { clear: false, why: 'a "not now" about the account survives replacing the plan inside it' },

  // EVERY offline queue is kept, for one reason: each entry carries its own
  // profile id, so it can still sync for the profile that created it. Reset
  // already gives them a best-effort flush first. Dropping them would delete
  // logged work — sets, water, meals — that simply had not reached the server
  // yet, which is the failure this whole local-first layer exists to prevent.
  fitplan_setlog_pending_v1: { clear: false, why: 'offline set-log queue' },
  fitplan_setlog_sessions_v1: { clear: false, why: 'set-log session registry the queue reads' },
  fitplan_setlog_deadletter_v1: { clear: false, why: 'set writes that already failed; dropping them loses logged work silently' },
  fitplan_water_pending_v1: { clear: false, why: 'offline water queue' },
  fitplan_water_deadletter_v1: { clear: false, why: 'water writes that already failed' },
  fitplan_cardio_pending_v1: { clear: false, why: 'offline cardio queue' },
  fitplan_grocery_pending_v1: { clear: false, why: 'offline grocery queue' },
  fitplan_grocery_deadletter_v1: { clear: false, why: 'grocery writes that already failed' },
  fitplan_mealevent_pending_v1: { clear: false, why: 'offline meal-event queue' },
  fitplan_mealevent_voids_v1: { clear: false, why: 'offline meal-event removals (batch 1): still owed to the server, as the queue above is' },
  fitplan_mealevent_voids_dead_v1: { clear: false, why: 'removals the server refused (batch 1 re-review, 1C): still owed to it and shown on the badge until retried or discarded' },
  fitplan_recent_foods_v1: { clear: true, why: "the last person's recent foods on Nutrition's + sheet (batch 1)" },
  fitplan_easeoff_end_failures: { clear: true, why: "the last person's ease-off endings that failed, counted toward giving up (B6 review, 1c)" },
  fitplan_mealevent_deadletter_v1: { clear: false, why: 'meal writes that already failed' },

  // WHAT HOME LAST SENT THE COACH'S REMINDER SERVICE (24 Sep 2026), so an
  // unchanged streak is not re-sent on every render. Kept like the queues and
  // for the same reason: every entry is keyed by its profile id, so the new
  // profile a reset creates can never match an old entry — it simply sends
  // its own facts the first time Home opens. Clearing it buys nothing.
  fitplan_moment_facts_sent_v1: { clear: false, why: 'reminder-facts send memo, keyed per profile — a new profile never matches an old entry' },

  // THE PHONE'S OWN COPY OF WHAT THE SERVER HAS (H20, 9 Oct 2026) — the sets
  // and cardio a failed read falls back on, so a dropped connection cannot make
  // logged work read as "0 logged". Kept for the reason the memo above is:
  // every entry is keyed by profile id (and date), so the new profile a reset
  // creates can never read an old one. Bounded on their own — ten days of sets,
  // sixty of cardio — and replaced by every read that lands.
  fitplan_setlog_lastknown_v1: { clear: false, why: 'last-known sets per profile and date — a new profile never matches an old entry; ten days kept' },
  fitplan_cardio_lastknown_v1: { clear: false, why: 'last-known cardio per profile — a new profile never matches an old entry; sixty days kept' },

  // LIST OR CALENDAR on the Full Program (10 Nov 2026, his "option to see my training weeks as a calendar view"). A
  // way of LOOKING at a plan, not part of one: a new plan is shown the way he last chose to look, as a theme is.
  'program-view': { clear: false, why: 'how he likes to view the program (list or calendar) — a display choice, not plan state' },

  // PLAN CHANGES KEPT WITH NO SIGNAL (10 Nov 2026), waiting to be sent. Kept like the queues above and for their
  // reason: each entry carries its person and week, a New Plan makes a new person, and a whole plan saved for the
  // SAME person drops them itself (saveMesocycle). Clearing them here would throw away a swap not yet sent.
  // STEPS FROM THE PHONE (20 Nov 2026, the phone app): whether this PHONE has been allowed to read steps. A fact about
  // the phone's own Health permission, which a New Plan does not take away, so the switch stays as the phone has it.
  fitplan_health_steps_connected: { clear: false, why: "this phone's Health permission switch — the phone's, not the plan's" },
  // THE WATCH APP SHEET (tidy-up, 4 Dec 2026): when this phone last heard from a watch, a fact about the phone and watch.
  watch_last_seen_v1: { clear: false, why: "when this phone last heard from the watch app — the phone's and the watch's, not the plan's" },
  fitplan_health_steps_refused: { clear: false, why: "the phone's health store refused the last steps read — a fact about this phone's permission, not the plan" },

  // HEART RATE (24-25 Nov 2026, the phone app). The watch switch is this phone's Health permission, as steps are; the
  // strap is this phone's paired Bluetooth device. The strap's raw readings stay on the phone for four hours and are
  // only ever matched to a session by its start and end times, so a reading from before a New Plan can never land in
  // the new plan's sessions, and they expire on their own.
  // THE TESTER LOG (tester toolkit, 25 Nov 2026): the person being left agreed, not the next one, and their unsent
  // record is theirs. setTester(null) removes both.
  fitplan_tester_on: { clear: true, why: 'whether the person being left agreed to be recorded' },
  fitplan_tester_queue: { clear: true, why: "that person's record still waiting to be sent" },
  fitplan_health_heart_connected: { clear: false, why: "this phone's Health permission switch for heart rate, as steps" },
  // WORKOUTS FROM THE WATCH AND SLEEP (26 Nov 2026; watch-workouts.ts, health-sleep.ts): two more of this phone's Health
  // permission switches, and the watch workouts he said were not his (ids on this phone's watch, two days at most).
  fitplan_health_workouts_connected: { clear: false, why: "this phone's Health permission switch for the watch's workouts, as steps" },
  fitplan_health_sleep_connected: { clear: false, why: "this phone's Health permission switch for sleep, as steps" },
  fitplan_watch_workouts_dismissed: { clear: false, why: "watch workouts he said were not his: about this phone's watch, not the plan, and only the last two days are ever read" },
  fitplan_heart_strap: { clear: false, why: "the strap paired to this phone's Bluetooth — the phone's, not the plan's" },
  fitplan_heart_strap_readings: { clear: false, why: 'raw strap readings, matched to a session by its own times only and gone after four hours' },
  fitplan_live_steps: { clear: false, why: "the phone's own step count at the start of a walk being recorded (27 Nov 2026), kept with that walk" },
  fitplan_watch_heart_seen: { clear: false, why: "when the watch app last sent heart rate to this phone (27 Nov 2026): about this phone's watch, not the plan" },
  fitplan_watch_sets: { clear: true, why: "sets ticked on the watch for the old plan's session (27 Nov 2026): they must never tick the new plan's rows" },
  fitplan_watch_start: { clear: true, why: "a weights start from the watch waiting for the old plan's session (10 Dec 2026): it must never start the new plan's" },
  fitplan_watch_rest: { clear: true, why: "a rest from the watch waiting for the old plan's set (10 Dec 2026): it must never time the new plan's" },
  fitplan_watch_saved: { clear: true, why: "the old plan's watch sets saved today (10 Dec 2026): told to the watch, never the new plan's" },
  fitplan_watch_applied: { clear: false, why: "the ids of watch events this phone has applied (10 Dec 2026): every id is unique, and forgetting them would let a resent event apply twice" },
  fitplan_watch_placed: { clear: false, why: "which row each watch set was saved on, by its own id (23 Dec 2026): ids are never repeated, and forgetting them would let a set read again be saved twice" },
  fitplan_watch_logged: { clear: false, why: "the ids of watch cardio this phone has logged (23 Dec 2026), told to the watch so it stops saying it waits: ids are never repeated" },
  fitplan_watch_close: { clear: true, why: "an earlier day of the old plan still to be closed after its watch sets were saved (23 Dec 2026): the new plan never closes it" },
  fitplan_watch_finish: { clear: true, why: "an End tapped on the watch, waiting to finish the old plan's session (4 Dec 2026): it must never finish the new plan's" },
  fitplan_recording_movement: { clear: false, why: 'when the walk being recorded last moved, for its "Still going?" (29 Nov 2026); it belongs to the recording below, which a New Plan keeps, and is keyed by its start so it can never apply to another' },
  fitplan_activity_recording: { clear: false, why: 'a walk or run being recorded right now (25 Nov 2026) — a New Plan mid-walk must not lose the walk' },
  fitplan_watch_cardio_live: { clear: false, why: "the watch's running steps, distance and calories for a walk or run (28 Nov 2026), matched to the log by its times: history, which a New Plan never takes" },
  fitplan_watch_fill_retry: { clear: false, why: "the watch's figures for a logged walk that could not be written yet (28 Nov 2026): logged work waiting to land, like the dead-letter queues" },
  fitplan_routes_v1: { clear: false, why: "the route of a logged walk, jog or run (28 Nov 2026): history, kept with the walk, which a New Plan never takes" },
  fitplan_run_pauses: { clear: false, why: "when a logged round was paused, for a watch that syncs late (1 Jan 2027): keyed by the run's own start and let go after three days, so it can never touch another log" },
  fitplan_activity_access_asked: { clear: false, why: 'this phone was asked once for steps, distance and calories — the phone\'s, not the plan\'s' },

  fitplan_plan_pending_v1: { clear: false, why: 'plan weeks changed offline and not yet sent, keyed per person — dropped by the save that replaces them' },
  fitplan_timer_done_hidden: { clear: false, why: 'the finished round whose notice he hid (23 Dec 2026): a time, about the phone\'s timer' },
  'push-forget-v1': { clear: false, why: 'the address of this phone still to be given up after a sign-out (23 Dec 2026): it must outlive every clearing until it is' },
}

/** Resolve `const SOME_KEY = 'literal'` across src/, so a key named by a constant is still found. */
function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.tsx?$/.test(e)) out.push(p)
  }
  return out
}
const files = walk(join(ROOT, 'src'))
// PER FILE, not one shared map. Five different stores each declare a
// `PENDING_KEY` and three a `DEAD_LETTER_KEY`, with different literals — a
// single map keeps whichever file was read last, which is exactly how the
// first version of this gate reported set-log keys living in the cardio and
// grocery stores. The gate found that in itself before it found anything
// else.
const constsIn = (src: string) => {
  const m = new Map<string, string>()
  for (const c of src.matchAll(/const\s+([A-Z_][A-Z0-9_]*)\s*=\s*['"]([^'"]+)['"]/g)) m.set(c[1], c[2])
  return m
}
const appConsts = constsIn(readFileSync(join(ROOT, 'src/App.tsx'), 'utf8'))

console.log('\n1. Every global localStorage key in src/ is classified above')
{
  const found = new Set<string>()
  for (const f of files) {
    const src = readFileSync(f, 'utf8')
    const local = constsIn(src)
    for (const m of src.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\(\s*([^),\n]+)/g)) {
      const arg = m[1].trim()
      if (arg.includes('${') || arg.includes('+')) continue // per-profile, exempt by construction
      const lit = /^['"]([^'"]+)['"]$/.exec(arg)
      const key = lit ? lit[1] : local.get(arg)
      if (key) found.add(key)
    }
  }
  check('some global keys were found (sanity check on this gate)', found.size > 5, found.size)
  const unclassified = [...found].filter(k => !(k in KEYS))
  check('no global key is missing from the list above', unclassified.length === 0, unclassified)
  // The other direction: a key removed from the app should not linger here
  // pretending to be covered.
  const stale = Object.keys(KEYS).filter(k => !found.has(k))
  check('...and nothing in the list has disappeared from the app', stale.length === 0, stale)
}

console.log('\n2. handleReset clears exactly the keys marked clear:true')
{
  const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  // To the next function at App's own level (25 Nov 2026): the old end marker, handleMacroModeChange, was deleted on
  // main and the slice ran to the end of the file, so any key cleared ANYWHERE after New Plan counted as cleared by it.
  const resetStart = app.indexOf('const handleReset')
  const resetEnd = app.indexOf('\n  const ', resetStart + 20)
  const body = resetStart >= 0 && resetEnd > resetStart ? app.slice(resetStart, resetEnd) : ''
  check('handleReset was found (sanity check on this gate)', body.length > 200)

  const clearedLiterals = [...body.matchAll(/localStorage\.removeItem\(\s*([^)]+)\)/g)]
    .map(m => m[1].trim())
    .map(a => /^['"]([^'"]+)['"]$/.exec(a)?.[1] ?? appConsts.get(a) ?? a)
  // The draft has its own module-level clearer rather than a removeItem call.
  const cleared = new Set(clearedLiterals)
  if (/\bclearOnboardingDraft\(\)/.test(body)) {
    cleared.add('fitplan_onboarding_draft')
    // ...and every literal key that clearer itself removes (21 Dec 2026: the setup number boxes, O1), read off its body.
    const store = readFileSync(join(ROOT, 'src/lib/onboarding-draft-store.ts'), 'utf8')
    const at = store.indexOf('export function clearOnboardingDraft')
    const fn = at >= 0 ? store.slice(at, store.indexOf('\n}', at)) : ''
    for (const m of fn.matchAll(/localStorage\.removeItem\(\s*['"]([^'"]+)['"]\s*\)/g)) cleared.add(m[1])
  }
  // And the kept copy for a fast open has its own (boot-cache.ts, 31 Oct 2026).
  if (/\bclearBootSnapshot\(\)/.test(body)) cleared.add('fitplan_boot_v1')
  if (/\bclearKeptWeeks\(\)/.test(body)) cleared.add('week-read-cache:v1')
  if (/\bsetTester\(null\)/.test(body)) { cleared.add('fitplan_tester_on'); cleared.add('fitplan_tester_queue') }

  for (const [key, { clear, why }] of Object.entries(KEYS)) {
    if (clear) check(`clears ${key} — ${why}`, cleared.has(key), [...cleared])
    else check(`keeps ${key} — ${why}`, !cleared.has(key))
  }
}

console.log('\n3. The draft is cleared on completion too, so only ONE path ever had the gap')
{
  const app = readFileSync(join(ROOT, 'src/App.tsx'), 'utf8')
  check('the completion path clears the draft as well',
    (app.match(/clearOnboardingDraft\(\)/g) ?? []).length >= 2,
    (app.match(/clearOnboardingDraft\(\)/g) ?? []).length)
}

if (failures > 0) { console.error(`\n${failures} check(s) failed`); process.exit(1) }
console.log('\nAll reset checks passed.\n')
