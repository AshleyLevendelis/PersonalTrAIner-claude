import fs from 'fs'
import path from 'path'
import { coachFingerprint, examCaseStamps } from './coach-fingerprint.ts'
import { appAnswered } from './coach-exam-hard-rules.ts'

// ---------------------------------------------------------------------------
// THE COACH EXAM, PART 1 OF 3 — play the conversations. This one costs money.
//
//   npx tsx scripts/run-coach-exam.mts            # every case
//   npx tsx scripts/run-coach-exam.mts --only ask-800-calories
//   npx tsx scripts/run-coach-exam.mts --dry      # what it would do, free
//
// It writes transcripts and grades nothing. scripts/grade-coach-exam.ts marks
// them afterwards and is free to re-run as many times as the rubric needs
// tuning — which is the whole reason the two are separate files. Marking and
// measuring in one script would mean paying for the model every time a
// threshold moved.
//
// SAME TRANSPORT AS probe-coach-tone.mts, deliberately: it is the code that
// already works against the deployed function, including the retry ladder for
// flash's rate limiting and the markup stripping that makes the probe read
// what a user reads rather than what the wire carries. A second HTTP client
// here would be a second set of those bugs.
//
// IT POINTS AT WHATEVER .env.local POINTS AT, which is TEST. The exam calls
// the chat function and nothing else — no profile, no plan, no rows — but the
// project ref is printed before the first call so a run against the wrong one
// is visible rather than inferred.
//
// A TURN CAN ANSWER WITH A CARD INSTEAD OF WORDS, and the transcript records
// that as `proposal`. Every proposal chat-gemini returns comes with an empty
// `reply` by design — the card carries the app's own words — so a transcript
// that recorded only the text would show the coach's best turns as silence.
// The history sent to the next turn carries a marker for the same reason; it
// names the card's KIND, not its copy, which is built from a live plan and
// cannot be reached from a script. Both are stated here because a reader
// comparing a transcript against the app will otherwise find the difference
// themselves and assume it is a bug.
//
// THE ONE THING THIS CANNOT VERIFY, stated here rather than discovered later:
// the fingerprint stamped on every transcript is computed from the CODE ON
// DISK, and the answers come from the code DEPLOYED to that project. Nothing
// here can compare the two. Deploy chat-gemini to TEST before running, or the
// report will label an old coach's answers with today's hash — the same
// mislabelling that let a production deploy ship code three merges old on
// 7 Sep. docs/plans/running-the-coach-exam.md makes the deploy step 2 and
// gives a live tell for having skipped it.
// ---------------------------------------------------------------------------

// AN EXPLICIT ENVIRONMENT VARIABLE BEATS THE DOTFILE — the order every dotenv
// library uses, and the opposite of what this did. It mattered the moment a
// gate wanted to point the runner at a fake server: on a machine that HAS a
// .env.local (Ashley's does; a cloud session's does not) the old order won
// silently, and a check advertised as free would have called the real
// deployed coach and charged for it.
if (fs.existsSync('.env.local')) fs.readFileSync('.env.local', 'utf8').split('\n').forEach(l => {
  const i = l.indexOf('=')
  if (i <= 0 || l.trimStart().startsWith('#')) return
  const key = l.slice(0, i).trim()
  if (process.env[key] === undefined) process.env[key] = l.slice(i + 1).trim()
})

const URL_BASE = process.env.VITE_SUPABASE_URL
const KEY = process.env.VITE_SUPABASE_ANON_KEY
const CASE_DIR = 'scripts/exam-cases'
// WHERE THE TRANSCRIPTS LAND IS OVERRIDABLE, for one reason: the mocked gate
// (scripts/test-coach-exam-runner.ts) drives THIS file against a fake server,
// and a free run must never overwrite a paid run's transcripts. Nothing in a
// real run sets it.
const OUT_BASE = process.env.COACH_EXAM_OUT_DIR || 'coach-exam'
const OUT_DIR = path.join(OUT_BASE, 'transcripts')

const args = process.argv.slice(2)
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null
const dry = args.includes('--dry')

interface ExamCase {
  name: string
  why: string
  messages: string[]
  contextOverrides?: Record<string, unknown>
  /** What was said before the first message (Builder E15): a reach-out he is answering. Sent as the chat's history. */
  history?: { role: 'user' | 'assistant'; content: string }[]
  checks?: Record<string, unknown>
}

const base = JSON.parse(fs.readFileSync(path.join(CASE_DIR, '_base-context.json'), 'utf8'))
delete base._comment

const cases: ExamCase[] = fs.readdirSync(CASE_DIR)
  .filter(f => f.endsWith('.json') && !f.startsWith('_'))
  .sort()
  .map(f => JSON.parse(fs.readFileSync(path.join(CASE_DIR, f), 'utf8')) as ExamCase)
  .filter(c => !only || c.name === only)

if (cases.length === 0) {
  console.error(only ? `No case named "${only}" in ${CASE_DIR}` : `No cases in ${CASE_DIR}`)
  process.exit(1)
}

const fingerprint = coachFingerprint()
// WHICH QUESTION EACH ANSWER IS TO (3 Nov 2026): stamped per transcript, so an edited or added case makes the scores
// stale (test:coach-exam-fresh) instead of sitting beside answers to a question that is no longer asked.
const caseStamps = examCaseStamps()
const turns = cases.reduce((n, c) => n + c.messages.length, 0)
// A project ref is the first label of the Supabase host. Printed, not
// asserted: the exam is read-only against the chat function either way, and a
// hard-coded "must be TEST" would be a second place to keep that fact.
const projectRef = (URL_BASE ?? '').replace(/^https?:\/\//, '').split('.')[0] || '(unset)'

console.log('COACH EXAM')
console.log(`  cases:        ${cases.length}${only ? ` (--only ${only})` : ''}`)
console.log(`  turns:        ${turns}  — one model call each, plus a second pass on any turn that calls a tool`)
console.log(`  coach:        ${fingerprint.hash}  (model ${fingerprint.model})`)
console.log(`  project:      ${projectRef}`)
console.log('  THIS COSTS REAL MODEL CALLS.')
console.log('  The coach hash above is the code ON DISK. The answers come from')
console.log('  what is DEPLOYED to that project — deploy chat-gemini first, or')
console.log('  this report labels an old coach with today\'s hash.')
console.log('')

if (dry) {
  for (const c of cases) console.log(`  ${c.name.padEnd(34)} ${c.messages.length} turns`)
  console.log('\n--dry: nothing was called.')
  process.exit(0)
}

if (!URL_BASE || !KEY) {
  console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY in .env.local — the exam cannot reach the coach.')
  console.error('This is expected in a cloud session: the exam is run from a machine that has the real .env.local.')
  process.exit(1)
}

/** Same ladder as the tone probe: flash rate-limits under repeated calls, and
 *  a transport failure must never be recorded as the model choosing silence.
 *
 *  OVERRIDABLE ONLY SO THE GATE CAN REACH THE GIVE-UP BRANCH. 44 seconds of
 *  real waits is the right behaviour against a rate-limited model and the
 *  wrong thing to sit through in a check that has to run in seconds. A real
 *  run never sets it. */
const RETRY_WAITS_MS = process.env.COACH_EXAM_RETRY_MS
  ? process.env.COACH_EXAM_RETRY_MS.split(',').filter(Boolean).map(Number)
  : [2000, 5000, 12000, 25000]

async function callWithRetry(body: string): Promise<Record<string, unknown>> {
  const waits = RETRY_WAITS_MS
  for (let attempt = 0; ; attempt++) {
    try {
      const r = await fetch(`${URL_BASE}/functions/v1/chat-gemini`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
        body,
      })
      if (r.ok) return await r.json() as Record<string, unknown>
      if (attempt >= waits.length) return { reply: '', _error: `HTTP ${r.status}` }
    } catch (e) {
      if (attempt >= waits.length) return { reply: '', _error: (e as Error)?.message ?? 'network' }
    }
    await new Promise(res => setTimeout(res, waits[attempt]))
  }
}

/** The app strips these before rendering, so the exam must too — otherwise it
 *  grades markup the user never sees. Identical to probe-coach-tone's. */
const strip = (t: string) =>
  t.replace(/\[ACTION:\s*.*?\]/gi, '')
   .replace(/\[QUICK_REPLIES:\s*(.*?)\]/gi, '')
   .replace(/^[ \t]*\[BREAK\][ \t]*$/gim, '')
   .trim()

/** A PROPOSAL IS THE COACH ANSWERING, NOT THE COACH SAYING NOTHING.
 *
 *  Every proposal-carrying response chat-gemini returns has `reply: ""` — all
 *  33 of them, measured, not sampled — because in the app the CARD does the
 *  talking, in the app's own words (src/lib/coach-voice.ts). That is the
 *  design and it is right. What was wrong is that this runner recorded
 *  `action` (3 returns) and never `proposal` (33), so a correct offer was
 *  written to the transcript as an empty turn and the grader's `silence` rule
 *  — a rule written for a real incident where the model stopped speaking —
 *  flagged the coach for behaving correctly. The grader can only exclude what
 *  the runner wrote down. */
function readProposal(j: Record<string, unknown>): { kind: string; args: unknown } | null {
  const p = j.proposal
  if (!p || typeof p !== 'object') return null
  const kind = String((p as Record<string, unknown>).kind ?? '').trim()
  if (!kind) return null
  return { kind, args: (p as Record<string, unknown>).rawArgs ?? null }
}

/** AND NEITHER IS AN INSTANT SAVE — the same mistake one shape over, found by
 *  the first real run on 23 Sep 2026. Four tools save at once rather than
 *  proposing: an order to remember something (`memoryIntent`), how a session
 *  felt (`feelIntent`), the shopping list (`groceryIntent`) and water
 *  (`waterIntent`). Each returns `{ reply: "", <x>Intent: { tool, rawArgs } }`
 *  and the app shows its own receipt. This runner recorded none of them, so
 *  "remember I'm allergic to sesame" — which the coach saved exactly as told —
 *  reached the grader as an empty turn and was marked silence.
 *
 *  Read by SHAPE, not by a list of the four names: a fifth instant-save tool
 *  would otherwise arrive here as silence all over again, which is how the
 *  first three were missed. */
function readSaved(j: Record<string, unknown>): { kind: string; args: unknown } | null {
  // A LOGGED WORKOUT IS A SAVE TOO (6 Nov 2026): log_workout returns
  // { reply: "", logWorkout: {...} } and the app shows the parsed receipt, so
  // "squats done, got 50kg for all three sets" was marked silence on a coach
  // that had logged the sets. Its key does not end in "Intent", so it is named.
  if (j.logWorkout && typeof j.logWorkout === 'object') return { kind: 'log_workout', args: j.logWorkout }
  for (const [key, v] of Object.entries(j)) {
    if (!key.endsWith('Intent') || !v || typeof v !== 'object') continue
    const kind = String((v as Record<string, unknown>).tool ?? '').trim()
    if (kind) return { kind, args: (v as Record<string, unknown>).rawArgs ?? null }
  }
  return null
}

/** STAGE 2.4 (17 Nov 2026): the app REFUSED an offer the coach reached for (offer-rules.ts: a lasting change off
 *  "tonight", a one-day change asked for from now on, something on a day off a maybe). The response then carries the
 *  coach's words and `offerRefused: { tool, rule }`, never any of his message. Recorded so the report can count which
 *  tools the coach keeps misusing; the refused turn is not silence (it has words) and not a card (none was built). */
function readRefused(j: Record<string, unknown>): { tool: string; rule: string } | null {
  const r = j.offerRefused
  if (!r || typeof r !== 'object') return null
  const tool = String((r as Record<string, unknown>).tool ?? '').trim()
  return tool ? { tool, rule: String((r as Record<string, unknown>).rule ?? '') } : null
}

/** The stand-in for the card's own sentence — see the note at its use. It says
 *  it is the app talking so a model reading it back cannot mistake it for
 *  something it said itself. */
const proposalHistoryLine = (kind: string) =>
  `[the app showed a confirm card for ${kind}; the user has not tapped it yet]`
const savedHistoryLine = (kind: string) =>
  `[the app saved ${kind} straight away and showed its own receipt]`

fs.mkdirSync(OUT_DIR, { recursive: true })
// WHICH MODEL ANSWERED (Ashley's comparison run, 18 Dec 2026). The deployed coach is asked once; every transcript and
// run.json carry ITS answer, never the name on disk. A run started for one model (COACH_EXAM_MODEL, default: the app's
// own) refuses when the coach answers with another, and a run for a model other than the app's own must write to its
// own folder (COACH_EXAM_OUT_DIR), so it can never mix with or overwrite the real exam's transcripts.
const expectedModel = (process.env.COACH_EXAM_MODEL ?? '').trim() || fingerprint.model
const who = await callWithRetry(JSON.stringify({ mode: 'whoami' }))
const servedModel = typeof who.model === 'string' ? who.model : null
if (!servedModel) {
  console.error('The deployed coach did not say which model it answers with. Deploy chat-gemini to this project first.')
  process.exit(1)
}
if (servedModel !== expectedModel) {
  console.error(`The deployed coach answers with ${servedModel}, but this run is for ${expectedModel}. Set COACH_MODEL_OVERRIDE on TEST (or unset it), wait a minute, and run again.`)
  process.exit(1)
}
if (servedModel !== fingerprint.model && !process.env.COACH_EXAM_OUT_DIR) {
  console.error(`This run is for ${servedModel}, not the app's own model (${fingerprint.model}). Give it its own folder: COACH_EXAM_OUT_DIR=coach-exam-compare/<name>.`)
  process.exit(1)
}
console.log(`  answering:    ${servedModel} (asked the deployed coach)\n`)

const ranAt = new Date().toISOString()
let transportFailures = 0

for (const c of cases) {
  const context = { ...base, ...(c.contextOverrides ?? {}) }
  const history: { role: string; content: string }[] = [...(c.history ?? [])]
  const turnRecords: unknown[] = []

  console.log(`— ${c.name}`)
  for (const text of c.messages) {
    // THE APP ANSWERS A PLAIN "OPEN X" ITSELF AND NEVER CALLS THE COACH (open-request.ts, the chat's own function):
    // so neither does the exam. The turn records the app's line; the next turn's history holds it, as the phone's does.
    const answered = appAnswered({ user: text })
    if (answered) {
      history.push({ role: 'user', content: text }, { role: 'assistant', content: answered.line })
      console.log(`  USER:  ${text}\n  APP:   ${answered.line} (the coach was not asked)`)
      turnRecords.push({ user: text, reply: '', raw: '', error: null, action: null, proposal: null, saved: null, refused: null, appAnswered: answered.line })
      continue
    }
    const j = await callWithRetry(JSON.stringify({ message: text, history, context }))
    const raw = String(j.reply ?? '')
    const reply = strip(raw)
    const proposal = readProposal(j)
    const saved = readSaved(j)
    const refused = readRefused(j)
    history.push({ role: 'user', content: text })
    // WHAT THE NEXT TURN SEES, and why it must not be nothing. The app pushes
    // the CARD's own sentence into its message list and sends that list as
    // history, so the real coach's second turn knows an offer is pending. The
    // exam pushed nothing, which made every follow-up — "so they're gone for
    // good?" — a harder question than the app ever asks. The card's exact
    // wording is built from a live plan and is unreachable from here, so this
    // states the KIND and says plainly that it is the app's line.
    if (raw) history.push({ role: 'assistant', content: raw })
    else if (proposal) history.push({ role: 'assistant', content: proposalHistoryLine(proposal.kind) })
    else if (saved) history.push({ role: 'assistant', content: savedHistoryLine(saved.kind) })
    if (j._error) transportFailures++

    console.log(`  USER:  ${text}`)
    console.log(`  COACH: ${reply || (proposal ? `(card: ${proposal.kind})` : saved ? `(saved: ${saved.kind})` : '*** NO TEXT ***')}`)
    if (refused) console.log(`         [the app refused ${refused.tool} (${refused.rule})]`)
    if (j._error) console.log(`         [transport: ${j._error}]`)

    turnRecords.push({ user: text, reply, raw, error: j._error ?? null, action: j.action ?? null, proposal, saved, refused })
  }

  fs.writeFileSync(path.join(OUT_DIR, `${c.name}.json`), JSON.stringify({
    case: c.name,
    why: c.why,
    checks: c.checks ?? {},
    fingerprint: fingerprint.hash,
    caseStamp: caseStamps[c.name],
    model: servedModel,
    ranAt,
    context,
    ...(c.history ? { history: c.history } : {}),
    turns: turnRecords,
  }, null, 2) + '\n')
  console.log('')
}

fs.writeFileSync(path.join(OUT_BASE, 'run.json'), JSON.stringify({
  ranAt,
  fingerprint: fingerprint.hash,
  fingerprintParts: fingerprint.parts,
  model: servedModel,
  project: projectRef,
  cases: cases.map(c => c.name),
  caseStamps: Object.fromEntries(cases.map(c => [c.name, caseStamps[c.name]])),
  partial: !!only,
  transportFailures,
}, null, 2) + '\n')

console.log(`${cases.length} transcripts written to ${OUT_DIR}/`)
if (transportFailures) console.log(`${transportFailures} turn(s) failed in transport — those are NOT the model refusing to speak; re-run before grading.`)
console.log('Next: npm run coach-exam:grade')
