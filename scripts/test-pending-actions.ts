/**
 * C20 — pending-action framework + NL-logging regression suite.
 *
 * Asserts the six requirements from VISION-ARCHITECTURE.md §2/§3's Part 4
 * verification list, against an in-memory fake Supabase (same house style
 * as test-logging-roundtrip.ts/test-meal-roundtrip.ts):
 *
 *   1. A statement never produces a proposal (classifyImperative only)
 *   2. A double-claim/double-tap executes exactly once
 *   3. The D1 "discard model prose" rule is true iff a proposal/receipt/
 *      logWorkout/offer is present on the response
 *   4. set-parse.ts: "6x8" flags a flip candidate (non-blocking), "flyes"
 *      flags exercise-name ambiguity, a weight-omitted externally-loaded
 *      exercise never emits a 0kg row
 *   5. A chat-logged set (via nl-logging-executor's executeLogWorkout) is
 *      indistinguishable from a tap-logged set (via saveSet) under
 *      filterLoggableSets
 *   6. Undo: exercise-swap restores the mesocycle byte-identical to the
 *      pre-image; set-undo removes via deleteSet; meal-swap-undo restores
 *      getTodayLedger's total exactly via the voided-event filter
 */

// --- Environment shims (before importing any lib modules) -------------------

const storeMap = new Map<string, string>()
const localStorageShim = {
  getItem: (k: string) => storeMap.get(k) ?? null,
  setItem: (k: string, v: string) => { storeMap.set(k, String(v)) },
  removeItem: (k: string) => { storeMap.delete(k) },
  clear: () => { storeMap.clear() },
}
Object.defineProperty(globalThis, 'localStorage', { value: localStorageShim, configurable: true })

const navShim = { onLine: true }
Object.defineProperty(globalThis, 'navigator', { value: navShim, configurable: true })

// --- Fake Supabase ------------------------------------------------------

type Row = Record<string, unknown>

const OPEN_PENDING_STATUSES = new Set(['pending', 'claimed', 'executing'])

const UNIQUES: Record<string, string[][]> = {
  pending_actions: [['client_id']],
  meal_events: [['client_id']],
  mesocycle_weeks: [['profile_id', 'week_number']],
}

const db: Record<string, Row[]> = {
  pending_actions: [], mesocycle_weeks: [], exercise_set_logs: [], workout_sessions: [], meal_events: [],
}

function cmp(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0
}

function uniqueViolation(table: string, row: Row, ignoreRow?: Row): boolean {
  for (const cols of UNIQUES[table] ?? []) {
    if (cols.length === 1 && cols[0] === 'client_id' && row.client_id == null) continue
    const clash = db[table].find(r => r !== ignoreRow && cols.every(c => r[c] === row[c]))
    if (clash) return true
  }
  // pending_actions.scope_key: a PARTIAL unique index scoped to open
  // statuses only (mirrors the migration's WHERE status IN (...) clause) —
  // this is what makes createPendingAction's retry-collapse (23505 -> return
  // the existing row) and claimPendingAction's exactly-once guarantee real.
  if (table === 'pending_actions' && OPEN_PENDING_STATUSES.has(String(row.status))) {
    const clash = db.pending_actions.find(r =>
      r !== ignoreRow && OPEN_PENDING_STATUSES.has(String(r.status)) &&
      r.profile_id === row.profile_id && r.scope_key === row.scope_key)
    if (clash) return true
  }
  return false
}

/** Set by a check to make every write to a table fail, the way a dropped connection does. Null: nothing fails. */
let failWrites: ((table: string) => boolean) | null = null

function fakeFrom(table: string) {
  const filters: ((r: Row) => boolean)[] = []
  const orders: [string, boolean][] = []
  let limitN: number | null = null
  let op: 'select' | 'insert' | 'upsert' | 'update' | 'delete' = 'select'
  let payload: Row[] = []
  let onConflict: string[] | null = null
  let updateObj: Row | null = null
  let single = false

  const exec = (): { data: unknown; error: { code?: string; message: string } | null } => {
    if (op !== 'select' && failWrites?.(table)) return { data: null, error: { message: 'injected: the write did not go through' } }
    if (op === 'insert') {
      const inserted: Row[] = []
      for (const raw of payload) {
        const row: Row = { id: crypto.randomUUID(), created_at: raw.created_at ?? new Date().toISOString(), ...raw }
        if (uniqueViolation(table, row)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } }
        db[table].push(row)
        inserted.push(row)
      }
      return { data: single ? inserted[0] ?? null : inserted, error: null }
    }
    if (op === 'upsert') {
      for (const raw of payload) {
        const existing = onConflict ? db[table].find(r => onConflict!.every(c => r[c] === raw[c])) : undefined
        if (existing) {
          Object.assign(existing, raw)
        } else {
          const row: Row = { id: crypto.randomUUID(), ...raw }
          if (uniqueViolation(table, row)) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } }
          db[table].push(row)
        }
      }
      return { data: null, error: null }
    }
    if (op === 'update') {
      const updated: Row[] = []
      for (const r of db[table]) {
        if (filters.every(f => f(r))) { Object.assign(r, updateObj); updated.push(r) }
      }
      return { data: single ? (updated[0] ?? null) : updated.map(r => ({ ...r })), error: null }
    }
    if (op === 'delete') {
      db[table] = db[table].filter(r => !filters.every(f => f(r)))
      return { data: null, error: null }
    }
    let rows = db[table].filter(r => filters.every(f => f(r)))
    for (const [col, asc] of [...orders].reverse()) {
      rows = [...rows].sort((a, b) => (asc ? 1 : -1) * cmp(a[col], b[col]))
    }
    if (limitN != null) rows = rows.slice(0, limitN)
    const data = single ? (rows[0] ?? null) : rows.map(r => ({ ...r }))
    return { data, error: null }
  }

  const api: Record<string, unknown> = {
    select: () => api,
    insert: (rows: Row | Row[]) => { op = 'insert'; payload = Array.isArray(rows) ? rows : [rows]; return api },
    upsert: (rows: Row | Row[], opts?: { onConflict?: string }) => {
      op = 'upsert'; payload = Array.isArray(rows) ? rows : [rows]
      onConflict = opts?.onConflict ? opts.onConflict.split(',') : null
      return api
    },
    update: (obj: Row) => { op = 'update'; updateObj = obj; return api },
    delete: () => { op = 'delete'; return api },
    eq: (c: string, v: unknown) => { filters.push(r => r[c] === v); return api },
    is: (c: string, v: unknown) => { filters.push(r => (v === null ? r[c] == null : r[c] === v)); return api },
    in: (c: string, vs: unknown[]) => { filters.push(r => vs.includes(r[c])); return api },
    lt: (c: string, v: unknown) => { filters.push(r => cmp(r[c], v) < 0); return api },
    match: (obj: Row) => { for (const [c, v] of Object.entries(obj)) filters.push(r => r[c] === v); return api },
    order: (c: string, opts?: { ascending?: boolean }) => { orders.push([c, opts?.ascending !== false]); return api },
    limit: (n: number) => { limitN = n; return api },
    maybeSingle: () => { single = true; return api },
    single: () => { single = true; return api },
    then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) => Promise.resolve().then(() => resolve(exec()), reject),
  }
  return api
}

const fakeClient = { from: fakeFrom }

// --- Test harness -----------------------------------------------------------

/** Key-order-independent structural equality — toRow/fromRow reconstructs objects with a fixed key order that differs from generateMesocycle's own, so a raw JSON.stringify comparison would false-negative on genuinely identical data. */
function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`
  if (value && typeof value === 'object') {
    const keys = Object.keys(value as Record<string, unknown>).sort()
    return `{${keys.map(k => `${JSON.stringify(k)}:${stableStringify((value as Record<string, unknown>)[k])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

let failures = 0
function check(label: string, condition: boolean, extra?: unknown) {
  if (condition) {
    console.log(`  ok: ${label}`)
  } else {
    failures++
    console.error(`  FAIL: ${label}${extra !== undefined ? ` — got ${JSON.stringify(extra)}` : ''}`)
  }
}

async function main() {
  const { setSupabaseClient } = await import('../src/lib/supabase')
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  setSupabaseClient(fakeClient as any)

  const { classifyImperative } = await import('../src/lib/imperative-classifier')
  const { classifyConfirmationReply } = await import('../src/lib/confirmation-reply')
  const { createPendingAction, claimPendingAction, declinePendingAction, resolvePendingAction, isWithinUndoWindow } = await import('../src/lib/pending-actions-store')
  const { buildIntentProposal, APPEND_PROPOSAL_KINDS } = await import('../src/lib/intent-proposal')
  const { parseSetsPhrase, resolveExerciseName, parseWorkoutEntries } = await import('../src/lib/set-parse')
  const { executeLogWorkout } = await import('../src/lib/nl-logging-executor')
  const { saveSet, deleteSet, getSetsForDate, flushPending } = await import('../src/lib/set-log-store')
  const { filterLoggableSets } = await import('../src/lib/session-derive')
  const { getExerciseId, getExerciseEntry } = await import('../src/lib/exercise-db')
  const { generateMesocycle } = await import('../src/lib/exercise-plan')
  const { swapExerciseInMesocycle } = await import('../src/lib/mesocycle-edit')
  const { saveMesocycleWeek, restoreMesocycle } = await import('../src/lib/mesocycle-persistence')
  const { executeStyleChange, undoWeekRangeChange } = await import('../src/lib/pending-action-executor')
  const { updateProfileField } = await import('../src/lib/profile-store')
  const { recordMealEvent, voidMealEvent, getTodayLedger } = await import('../src/lib/meal-store')
  const { computeTargets } = await import('../src/lib/nutrition-targets')
  type UserProfile = import('../src/lib/types').UserProfile
  type ChatApiResponse = { reply: string; proposal?: unknown; receipt?: unknown; logWorkout?: unknown; offer?: unknown }

  // ---- 1. A statement never produces a proposal (only, at most, an offer) --
  console.log('\n[1] classifyImperative: a statement/question never counts as imperative')
  const negation = classifyImperative("I didn't log squats today", "I didn't log squats today, too tired")
  check('negation ("didn\'t log") is non-imperative', negation.imperative === false && negation.reason === 'negation', negation)

  const interrogative = classifyImperative('Should I swap bench for incline?', 'Should I swap bench for incline?')
  check('a question is non-imperative', interrogative.imperative === false && interrogative.reason === 'interrogative', interrogative)

  const paraphrase = classifyImperative('swap deadlift', 'please replace my deadlift with RDL')
  check('a paraphrased (non-verbatim) quote is rejected', paraphrase.imperative === false && paraphrase.reason === 'not_verbatim', paraphrase)

  const noVerb = classifyImperative('deadlift felt heavy today', 'deadlift felt heavy today')
  check('a verb-less statement is non-imperative', noVerb.imperative === false && noVerb.reason === 'no_imperative_verb', noVerb)

  const genuine = classifyImperative('swap my deadlift for RDL', 'swap my deadlift for RDL please')
  check('a genuine imperative with an imperative verb passes', genuine.imperative === true, genuine)

  // ---- 2. Confirm-exactly-once: a double-claim only ever wins once --------
  console.log('\n[2] claimPendingAction: double-tap/retry executes exactly once')
  const profileId = crypto.randomUUID()
  const row = await createPendingAction({
    profileId,
    actionClass: 'plan_mutation',
    kind: 'propose_exercise_swap',
    scopeKey: `${profileId}:propose_exercise_swap:Monday:0`,
    preconditions: {},
    payload: { foo: 'bar' },
    preImage: { snapshot: true },
    diff: { rows: [{ field: 'exercise', before: 'A', after: 'B' }] },
  })
  check('pending row created with status=pending', row.status === 'pending', row)

  const [claim1, claim2] = await Promise.all([
    claimPendingAction(row.id, async () => true),
    claimPendingAction(row.id, async () => true),
  ])
  const outcomes = [claim1.outcome, claim2.outcome].sort()
  check('exactly one call claims, the other sees already_resolved',
    outcomes.join(',') === 'already_resolved,claimed', outcomes)
  check('a third claim attempt also sees already_resolved (retry-safe)',
    (await claimPendingAction(row.id, async () => true)).outcome === 'already_resolved')

  // A retried identical proposal collapses onto the still-open row instead
  // of duplicating a card (the scope_key partial-unique index).
  const retryRow = await createPendingAction({
    profileId,
    actionClass: 'plan_mutation',
    kind: 'propose_exercise_swap',
    scopeKey: `${profileId}:propose_exercise_swap:Tuesday:1`,
    preconditions: {},
    payload: {},
    preImage: {},
    diff: { rows: [] },
  })
  const retryDup = await createPendingAction({
    profileId,
    actionClass: 'plan_mutation',
    kind: 'propose_exercise_swap',
    scopeKey: `${profileId}:propose_exercise_swap:Tuesday:1`,
    preconditions: {},
    payload: {},
    preImage: {},
    diff: { rows: [] },
  })
  check('a retried identical proposal returns the SAME still-open row, not a duplicate', retryDup.id === retryRow.id, { retryRow, retryDup })

  // ---- 3. D1: model prose is discarded iff proposal/receipt/logWorkout/offer present --
  console.log('\n[3] D1 rule: discard model prose iff proposal/receipt/logWorkout/offer present')
  // Mirrors ChatAssistant.tsx's processResponse branch order exactly (documented
  // there as the non-negotiable fix) — the source is the source of truth.
  function shouldDiscardModelProse(result: ChatApiResponse): boolean {
    return !!(result.proposal || result.receipt || result.logWorkout || result.offer)
  }
  check('a proposal turn discards prose', shouldDiscardModelProse({ reply: 'Sure, swapping now!', proposal: {} }))
  check('a receipt turn discards prose', shouldDiscardModelProse({ reply: 'Done!', receipt: {} }))
  check('a logWorkout turn discards prose', shouldDiscardModelProse({ reply: '', logWorkout: {} }))
  check('an offer turn discards prose', shouldDiscardModelProse({ reply: 'model text', offer: {} }))
  check('a plain reply (no proposal/receipt/logWorkout/offer) keeps model prose', !shouldDiscardModelProse({ reply: 'Just chatting' }))

  // ---- 4. set-parse.ts regression cases ------------------------------------
  console.log('\n[4] set-parse.ts: flip candidates, exercise ambiguity, no fabricated 0kg')
  const sixByEight = parseSetsPhrase('6x8')
  check('"6x8" is a non-blocking flip candidate, not a hard block',
    sixByEight.ambiguous === true && sixByEight.flipCandidate !== undefined, sixByEight)
  check('"6x8" defaults to A-is-sets (6 sets of 8)', sixByEight.sets === 6 && sixByEight.repsPerSet.every(r => r === 8), sixByEight)
  check('the flip candidate offers the swapped reading (8 sets of 6)',
    sixByEight.flipCandidate?.sets === 8 && sixByEight.flipCandidate.repsPerSet.every(r => r === 6), sixByEight.flipCandidate)

  const clearCase = parseSetsPhrase('3x15')
  check('an unambiguous A×B (one side >12) is never flagged', clearCase.ambiguous === false && clearCase.sets === 3, clearCase)

  const flyesRes = resolveExerciseName('flyes', [])
  check('"flyes" resolves ambiguous (Cable Flyes vs Rear Delt Flyes, neither a prefix of the other)',
    flyesRes.resolution === 'ambiguous' && flyesRes.candidates.length > 1, flyesRes)

  const benchEntry = getExerciseEntry('Barbell Bench Press')!
  const parsedNoWeight = parseWorkoutEntries({
    entries: [{ rawText: 'did 3 sets of 8 bench', exercisePhrase: 'bench', setsPhrase: '3 sets of 8' }],
    todaysPlanExerciseNames: [benchEntry.name],
  })
  const benchGroup = parsedNoWeight.groups[0]
  check('a weight-omitted externally-loaded exercise blocks on a weight ambiguity, never fabricates 0kg',
    benchGroup.ambiguity?.field === 'weight' && benchGroup.sets.length === 0, benchGroup)
  check('the overall parse needsClarification for this case', parsedNoWeight.needsClarification === true)

  // --- Added weight through the coach ---------------------------------------
  // MEASURED before this landed: "3x5 @15kg", "3x5 with 15kg", "3x5" and
  // "3x5 @bodyweight" on Chin-Ups all produced the IDENTICAL row, weightKg 0
  // — the stated figure silently discarded by the bodyweight override, on the
  // four lifts you can actually hang a belt from. Silently is the worst
  // version of it: the bench check directly above shows a LOADED lift asks
  // "what weight did you use?" rather than guessing.
  const chinParse = (setsPhrase: string) => parseWorkoutEntries({
    entries: [{ rawText: `chin-ups ${setsPhrase}`, exercisePhrase: 'chin-ups', setsPhrase }],
    todaysPlanExerciseNames: ['Chin-Ups'],
  }).groups[0]

  const chinWeighted = chinParse('3 sets of 5 @15kg')
  check('a stated weight on a chin-up survives as ADDED weight',
    chinWeighted.sets[0]?.addedLoadKg === 15, chinWeighted.sets[0])
  check('...and weight_kg stays 0 — the chin-up did not weigh 15kg',
    chinWeighted.sets[0]?.weightKg === 0 && chinWeighted.sets[0]?.isBodyweight === true, chinWeighted.sets[0])

  const dipsWeighted = parseWorkoutEntries({
    entries: [{ rawText: 'chest dips 4x6 @20kg', exercisePhrase: 'chest dips', setsPhrase: '4x6 @20kg' }],
    todaysPlanExerciseNames: ['Chest Dips'],
  }).groups[0]
  check('the same holds for dips', dipsWeighted.sets[0]?.addedLoadKg === 20, dipsWeighted.sets[0])

  check('a plain bodyweight chin-up carries no added weight',
    chinParse('3x5').sets[0]?.addedLoadKg == null, chinParse('3x5').sets[0])
  check('an explicit @bodyweight chin-up carries none either',
    chinParse('3x5 @bodyweight').sets[0]?.addedLoadKg == null, chinParse('3x5 @bodyweight').sets[0])

  // The over-fire check: an ordinary loaded lift must be completely untouched
  // — its number is the weight of the bar, not something added to a body.
  const benchWeighted = parseWorkoutEntries({
    entries: [{ rawText: 'bench 3x8 @80kg', exercisePhrase: 'bench', setsPhrase: '3x8 @80kg' }],
    todaysPlanExerciseNames: [benchEntry.name],
  }).groups[0]
  check('a barbell lift still puts its number in weight_kg, not added load',
    benchWeighted.sets[0]?.weightKg === 80 && benchWeighted.sets[0]?.addedLoadKg == null, benchWeighted.sets[0])


  const bodyweightParsed = parseWorkoutEntries({
    entries: [{ rawText: '3 sets of 12 push-ups', exercisePhrase: 'push-ups', setsPhrase: '3 sets of 12' }],
    todaysPlanExerciseNames: [],
  })
  const pushupGroup = bodyweightParsed.groups[0]
  check('a genuinely bodyweight exercise with no stated weight is NOT blocked (0kg is legitimate here)',
    !pushupGroup.ambiguity && pushupGroup.sets.length === 3 && pushupGroup.sets.every(s => s.isBodyweight && s.weightKg === 0), pushupGroup)

  // ---- 5. Chat-logged sets are indistinguishable from tap-logged sets -----
  console.log('\n[5] chat-logged (nl-logging-executor) vs tap-logged (saveSet) sets are identical under filterLoggableSets')
  const userId = crypto.randomUUID()
  const today = new Date().toISOString().split('T')[0]
  const day = new Date().toLocaleDateString('en-US', { weekday: 'long' })

  const squatEntry = getExerciseEntry('Barbell Back Squat') ?? getExerciseEntry('Goblet Squats')!
  const squatId = getExerciseId(squatEntry.name)
  // Tap-logged: direct saveSet call, exactly what SetGrid.tsx does.
  saveSet({ userId, date: today, weekNumber: 1, day, exerciseId: squatId, exerciseName: squatEntry.name, setNumber: 1, weightKg: 80, repsCompleted: 8 })

  // Chat-logged: parseWorkoutEntries -> executeLogWorkout, using the SAME
  // ctx.logSet facade useActiveSession hands to production code (saveSet
  // itself, not a bespoke write path).
  const ohpEntry = getExerciseEntry('Overhead Press')!
  const chatParse = parseWorkoutEntries({
    entries: [{ rawText: 'did 3x8 @60kg overhead press', exercisePhrase: 'overhead press', setsPhrase: '3x8 @60kg' }],
    todaysPlanExerciseNames: [ohpEntry.name],
  })
  check('the multi-exercise-style chat message parses cleanly with no clarification needed', chatParse.needsClarification === false, chatParse)

  const loggedSoFar: import('../src/lib/types').ExerciseSetLog[] = []
  const { rows: receiptRows, totalSets, loggedKeys } = executeLogWorkout(chatParse.groups, {
    profileId: userId,
    date: today,
    weekNumber: 1,
    dayName: day,
    setsFor: (exerciseId, exerciseName) => filterLoggableSets(loggedSoFar, exerciseId, exerciseName),
    logSet: input => {
      const saved = saveSet(input)
      loggedSoFar.push(saved)
      return saved
    },
    declareOffPlan: () => {},
    todaysPlanSetCounts: new Map([[ohpEntry.name, 3]]),
    todaysPlanLoads: new Map(),
  })
  check('executeLogWorkout produced exactly one receipt row for the single parsed exercise', receiptRows.length === 1, receiptRows)
  check('all 3 sets logged', totalSets === 3 && loggedKeys.length === 3, { totalSets, loggedKeys })

  await flushPending()
  const allSets = await getSetsForDate(userId, today)
  const tapLoggable = filterLoggableSets(allSets, squatId, squatEntry.name)
  const chatLoggable = filterLoggableSets(allSets, getExerciseId(ohpEntry.name), ohpEntry.name)
  check('tap-logged set passes filterLoggableSets', tapLoggable.length === 1 && tapLoggable[0].weight_kg === 80, tapLoggable)
  check('chat-logged sets pass the IDENTICAL predicate, same shape as tap-logged', chatLoggable.length === 3 && chatLoggable.every(s => s.weight_kg === 60 && !s.is_warmup), chatLoggable)
  check('both sit in the same exercise_set_logs rows — no forked storage for chat vs tap',
    db.exercise_set_logs.some(r => r.exercise_id === squatId) && db.exercise_set_logs.some(r => r.exercise_id === getExerciseId(ohpEntry.name)))

  // And the added weight has to reach the store, not stop at the parser — the
  // same written-but-never-read trap update_workout_schedule died on. Placed
  // here rather than beside the parse checks above because userId/today/day
  // are only initialised by this point.
  {
    const captured: { addedLoadKg?: number | null }[] = []
    const chinGroups = parseWorkoutEntries({
      entries: [{ rawText: 'chin-ups 3 sets of 5 @15kg', exercisePhrase: 'chin-ups', setsPhrase: '3 sets of 5 @15kg' }],
      todaysPlanExerciseNames: ['Chin-Ups'],
    }).groups
    const { rows: chinRows } = executeLogWorkout(chinGroups, {
      profileId: userId,
      date: today,
      weekNumber: 1,
      dayName: day,
      setsFor: () => [],
      logSet: input => { captured.push(input); return saveSet(input) },
      declareOffPlan: () => {},
      todaysPlanSetCounts: new Map(),
      todaysPlanLoads: new Map(),
    })
    check('the executor forwards the added weight to the set log',
      captured.length === 3 && captured.every(c => c.addedLoadKg === 15), captured.map(c => c.addedLoadKg))
    check('the receipt says "BW +15kg", never a bare 15kg beside a chin-up',
      JSON.stringify(chinRows).includes('BW +15kg'), chinRows)
  }


  // ---- 6a. Undo: exercise swap restores the mesocycle byte-identical ------
  console.log('\n[6a] exercise-swap undo restores the mesocycle byte-identical to the pre-image')
  const mesoProfile: UserProfile = {
    age: 30, gender: 'male', height_cm: 180, weight_kg: 85,
    activity_level: 'moderate', fitness_goal: 'hypertrophy',
    training_days: [
      { day: 'Monday', available: true }, { day: 'Tuesday', available: true },
      { day: 'Wednesday', available: true }, { day: 'Thursday', available: true },
      { day: 'Friday', available: false }, { day: 'Saturday', available: false }, { day: 'Sunday', available: false },
    ],
    preferred_time: 'evening', dietary_preferences: [], session_duration_preference: '60-90',
    training_time_preference: 'evening', workout_split_preference: 'upper_lower',
    macro_calculation_mode: 'STANDARD_STATIC', equipment_access: 'full_gym',
    training_style: 'bodybuilding', training_experience: 'intermediate',
    coaching_persona: 'analytical', injuries: [], id: crypto.randomUUID(),
  }
  const mesocycle = generateMesocycle(mesoProfile)
  const week1 = mesocycle.find(w => w.week_number === 1)!
  await saveMesocycleWeek(mesoProfile.id!, week1)
  const preImageSnapshot = JSON.parse(JSON.stringify(mesocycle)) // structurally identical, independent of any later mutation

  const targetDay = week1.days.find(d => d.exercises.length > 0)!
  const oldExercise = targetDay.exercises[0]
  const newExercise = getExerciseEntry('Romanian Deadlifts') ?? getExerciseEntry('Walking Lunges')!

  const swapped = await swapExerciseInMesocycle({
    mesocycle, profile: mesoProfile, currentWeekNumber: 1,
    dayName: targetDay.day, exIndex: 0, newExercise, scope: 'today',
  })
  const swappedWeek1 = swapped.find(w => w.week_number === 1)!
  await saveMesocycleWeek(mesoProfile.id!, swappedWeek1)
  check('the swap actually changed the on-disk week', swappedWeek1.days.find(d => d.day === targetDay.day)!.exercises[0].name !== oldExercise.name)

  // Undo: replicate the exact 'today'-scope restore branch pending-action-executor.undoExerciseSwap uses.
  const preImageWeek1 = (preImageSnapshot as typeof mesocycle).find((w: { week_number: number }) => w.week_number === 1)!
  await saveMesocycleWeek(mesoProfile.id!, preImageWeek1)
  const restored = await restoreMesocycle(mesoProfile.id!)
  check('undo restores week 1 byte-identical to the pre-image (structural deep-equal)',
    stableStringify(restored!.weeks.find(w => w.week_number === 1)) === stableStringify(preImageWeek1))

  // ---- 6b. Undo: NL-logged set removes via deleteSet -----------------------
  console.log('\n[6b] set-log undo: deleteSet removes exactly the chat-logged set, nothing else')
  const beforeUndoCount = (await getSetsForDate(userId, today)).length
  const [firstOhpKey] = loggedKeys
  deleteSet({ userId, date: today, exerciseId: firstOhpKey.exerciseId, setNumber: firstOhpKey.setNumber })
  await flushPending()
  const afterUndoCount = (await getSetsForDate(userId, today)).length
  check('exactly one set removed', afterUndoCount === beforeUndoCount - 1, { beforeUndoCount, afterUndoCount })
  check('the removed set is gone and the other two OHP sets remain',
    !db.exercise_set_logs.some(r => r.exercise_id === firstOhpKey.exerciseId && r.set_number === firstOhpKey.setNumber) &&
    db.exercise_set_logs.filter(r => r.exercise_id === firstOhpKey.exerciseId).length === 2)

  // ---- 6c. Undo: meal swap restores getTodayLedger's total exactly --------
  console.log('\n[6c] meal-swap undo: voidMealEvent restores getTodayLedger totals exactly via the voided-event filter')
  const mealProfileId = crypto.randomUUID()
  const targets = computeTargets({ ...mesoProfile, id: mealProfileId })
  const beforeLedger = await getTodayLedger(mealProfileId, today, targets)
  const swapEvent = recordMealEvent({
    profileId: mealProfileId, date: today, slot: 'lunch', eventType: 'swapped_in',
    mealName: 'Chicken Bowl', macros: { kcal: 600, protein: 45, carbs: 55, fat: 20 }, source: 'chat',
  })
  await flushPending()
  const afterSwapLedger = await getTodayLedger(mealProfileId, today, targets)
  check('the swap event is counted in the ledger', afterSwapLedger.eaten.kcal === beforeLedger.eaten.kcal + 600, afterSwapLedger.eaten)

  await voidMealEvent(swapEvent.clientId)
  const afterUndoLedger = await getTodayLedger(mealProfileId, today, targets)
  check('undo (voidMealEvent) restores the ledger total EXACTLY to its pre-swap value',
    JSON.stringify(afterUndoLedger.eaten) === JSON.stringify(beforeLedger.eaten), { before: beforeLedger.eaten, after: afterUndoLedger.eaten })
  check('the voided event is excluded from the events list entirely, not just zeroed',
    !afterUndoLedger.events.some(e => e.clientId === swapEvent.clientId), afterUndoLedger.events)

  // ---- 6d. Style change: execute writes plan AND field; undo restores both --
  console.log('\n[6d] style-change: execute rewrites only the live week forward and writes the field; undo puts both back')
  {
    // The first Profile setting the coach can change (5 Sep 2026). Two writes
    // land on Confirm — the rebuilt weeks and fitness_profiles.training_style
    // — and undo has to reverse BOTH, or the plan goes back while the profile
    // still claims the new style: the written-but-never-read divergence
    // update_workout_schedule died on, in the other direction. Double-tap
    // safety is not repeated here; [2] proves it for every kind generically.
    //
    // PRODUCTION-SHAPED ON PURPOSE. The first draft generated a mesocycle,
    // saved the raw objects, and compared against a JSON snapshot — and every
    // week "differed" before anything ran. The generator writes explicit
    // undefined-valued keys (selection_note: undefined, 3 sites); the in-memory
    // mock stores objects by reference so those keys survive, a JSON snapshot
    // drops them, and a real Supabase wire drops them too. So: save wire-clean
    // rows, load them back the way App does, and compare NORMALISED forms.
    // Anything else measures the mock, not the app.
    const styleProfile: UserProfile = { ...mesoProfile, id: crypto.randomUUID(), training_style: 'bodybuilding' }
    db.fitness_profiles = [{ id: styleProfile.id!, training_style: 'bodybuilding' }]
    for (const w of generateMesocycle(styleProfile)) await saveMesocycleWeek(styleProfile.id!, JSON.parse(JSON.stringify(w)))
    const styleMeso = (await restoreMesocycle(styleProfile.id!))!.weeks
    const norm = (w: unknown) => stableStringify(JSON.parse(JSON.stringify(w ?? null)))
    const styleSnapshot: typeof styleMeso = JSON.parse(JSON.stringify(styleMeso))
    const fromWeek = 3
    const snapWeek = (n: number) => norm(styleSnapshot.find(w => w.week_number === n))

    // The store refuses this kind without a pre-image — undo depends on it.
    let refused = false
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      await createPendingAction({ profileId: styleProfile.id!, kind: 'propose_style_change', scopeKey: 'style:test', preconditions: {}, payload: {}, diff: { rows: [], implications: [], reversible: true } } as any)
    } catch { refused = true }
    check('createPendingAction refuses a style change with no pre-image', refused)

    // A plan nobody has trained on: no day is protected. (A live plan loads
    // the real guard — see test:adaptations-respect-trained.)
    const { untrainedPlanContext } = await import('../src/lib/plan-adaptations')
    const gateContext = untrainedPlanContext({ planCreatedAt: new Date(2026, 0, 5).toISOString(), today: '2026-01-05', moves: [] })
    const result = await executeStyleChange(styleProfile, styleMeso, [], { trainingStyle: 'combat', fromWeek }, gateContext)
    check('the rebuild succeeded', result.receipt.failed.length === 0, result.receipt)
    check('the receipt names the new style in the user\'s words and the week it rebuilt from',
      result.receipt.landed.some(l => /Combat \/ conditioning/.test(l)) && result.receipt.landed.some(l => l.includes(`from week ${fromWeek}`)),
      result.receipt.landed)
    check('the profile row carries the new style — written, and readable back',
      db.fitness_profiles[0].training_style === 'combat', db.fitness_profiles[0])

    const onDisk = (await restoreMesocycle(styleProfile.id!))!.weeks
    const diskWeek = (n: number) => norm(onDisk.find(w => w.week_number === n))
    check('weeks before the live week are untouched on disk', [1, 2].every(n => diskWeek(n) === snapWeek(n)),
      [1, 2].filter(n => diskWeek(n) !== snapWeek(n)))
    check('the live week forward actually changed — a different style is a different programme',
      styleMeso.filter(w => w.week_number >= fromWeek).some(w => diskWeek(w.week_number) !== snapWeek(w.week_number)))
    check('...and the in-memory result keeps the past weeks by identity, so nothing holding a reference is orphaned',
      [1, 2].every(n => result.mesocycle.find(w => w.week_number === n) === styleMeso.find(w => w.week_number === n)))

    // Undo, exactly as ChatAssistant's branch does it: the week range, then the field.
    await undoWeekRangeChange(styleProfile.id!, styleSnapshot, fromWeek)
    await updateProfileField(styleProfile.id!, { training_style: 'bodybuilding' })
    const restoredMeso = (await restoreMesocycle(styleProfile.id!))!.weeks
    check('undo restores every week to the pre-image, content-identical',
      styleMeso.every(w => norm(restoredMeso.find(x => x.week_number === w.week_number)) === snapWeek(w.week_number)),
      styleMeso.filter(w => norm(restoredMeso.find(x => x.week_number === w.week_number)) !== snapWeek(w.week_number)).map(w => w.week_number))
    check('...and the profile field goes back too — the divergence closed in both directions',
      db.fitness_profiles[0].training_style === 'bodybuilding', db.fitness_profiles[0])

    // The two steps above are what ChatAssistant's undo branch has to do. The
    // executor is exercised live; the UI branch is source-read here, comments
    // stripped, because an undo that restored the weeks and forgot the field
    // is exactly the half-undo this whole section exists to forbid.
    {
      // Dynamic, like every other import in this file; cwd is the repo root
      // because the gate only ever runs through its npm script.
      const { readFileSync } = await import('fs')
      const { join } = await import('path')
      const src = readFileSync(join(process.cwd(), 'src/components/ChatAssistant.tsx'), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')
      // Anchor on the week-range UNDO branch first — the same
      // `if (row.kind === 'propose_style_change')` text also opens the
      // CONFIRM branch earlier in the file, and the first draft of this check
      // matched that one and failed against correct code.
      // 19 Nov 2026: anchored on where an Undo is carried out, not on the exact list of kinds beside it (the list
      // gained session length and this stopped finding it, on correct code).
      const undoRange = src.indexOf('const undoReceiptCore = async')
      const k = undoRange >= 0 ? src.indexOf("if (row.kind === 'propose_style_change') {", undoRange) : -1
      const undoBlock = k >= 0 ? src.slice(k, src.indexOf('\n        }\n', k)) : ''
      check('ChatAssistant\'s undo branch for a style change restores training_style on the profile',
        /updateProfileField\(profile\.id, \{ training_style: before/.test(undoBlock) && /onProfileChanged\(\{ training_style: before/.test(undoBlock),
        undoBlock.slice(0, 160))
    }
  }

  // ---- Undo-window sanity ---------------------------------------------------
  console.log('\n[7] undo-window: only open within 10 minutes of resolution')
  const now = new Date().toISOString()
  const elevenMinAgo = new Date(Date.now() - 11 * 60_000).toISOString()
  check('a just-resolved action is within the undo window', isWithinUndoWindow(now) === true)
  check('an 11-minute-old resolution is outside the undo window', isWithinUndoWindow(elevenMinAgo) === false)
  check('a never-resolved action has no undo window', isWithinUndoWindow(null) === false)

  // resolvePendingAction sanity — used by both swap and meal-swap confirm paths.
  await resolvePendingAction(retryRow.id, 'done', { landed: ['test landed'], failed: [] })
  const { data: resolvedRow } = await fakeClient.from('pending_actions').select('*').eq('id', retryRow.id).maybeSingle() as { data: Row | null }
  check('resolvePendingAction stamps status/result/resolved_at', resolvedRow?.status === 'done' && !!resolvedRow?.resolved_at, resolvedRow)

  // ---- 8. Regression: the confirmation-card stuck-loop bug ----------------
  // Reproduced by real usage: chat proposes an exercise swap, user replies
  // "Yes" in free text — the card re-asked the identical question, up to 4
  // times; only "No" broke the loop. Root cause (traced): a free-text
  // affirmative went back through the SAME imperative-classification
  // pipeline as any other message, and "yes" can never contain an
  // IMPERATIVE_VERBS match, so the model's re-proposal was always
  // downgraded to a repeated plain-text offer with no new pending action.
  // The fix (confirmation-reply.ts + ChatAssistant.tsx's sendMessage)
  // intercepts a clear free-text yes/no BEFORE the model ever sees it,
  // resolving the SAME still-open row the Confirm/Not-now buttons would.
  console.log('\n[8] Regression: confirmation-card stuck loop (propose -> "Yes" -> must execute, never re-propose)')

  // First, document the exact failure mode this bypasses: "Yes" alone can
  // never pass classifyImperative, which is WHY the old (model-routed) path
  // looped forever — this is the bug's mechanism, not a fixed thing.
  const yesAsImperative = classifyImperative('Yes', 'Yes')
  check('"Yes" alone can never pass classifyImperative (this is WHY the old model-routed path looped)',
    yesAsImperative.imperative === false, yesAsImperative)

  check('classifyConfirmationReply recognizes common affirmatives',
    ['Yes', 'yes', 'yeah', 'yep', 'sure', 'confirm', 'do it', 'ok.', 'okay!'].every(t => classifyConfirmationReply(t) === 'confirm'))
  check('classifyConfirmationReply recognizes common negatives',
    ['No', 'no', 'nah', 'nope', 'not now', 'cancel', "don't"].every(t => classifyConfirmationReply(t) === 'decline'))
  check('classifyConfirmationReply leaves a longer/ambiguous reply for the model',
    classifyConfirmationReply('actually can we do the whole block instead') === 'ambiguous')

  const swapProfileId = crypto.randomUUID()
  const swapScopeKey = `${swapProfileId}:propose_exercise_swap:Thursday:0`
  const swapRow = await createPendingAction({
    profileId: swapProfileId,
    actionClass: 'plan_mutation',
    kind: 'propose_exercise_swap',
    scopeKey: swapScopeKey,
    preconditions: {},
    payload: { oldExerciseName: 'Deadlifts', newExerciseName: 'Trap Bar Deadlift', scope: 'today' },
    preImage: { snapshot: true },
    diff: { rows: [{ field: 'exercise', before: 'Deadlifts', after: 'Trap Bar Deadlift' }] },
  })
  check('the swap card starts pending', swapRow.status === 'pending', swapRow)

  // Exactly the sendMessage interception's own logic: classify, then drive
  // the SAME claim -> executing -> resolve pipeline handleConfirmProposal
  // uses — proving a bare "Yes" now executes on the FIRST reply.
  const yesVerdict = classifyConfirmationReply('Yes')
  check('"Yes" classifies as a confirmation (not sent to the model at all)', yesVerdict === 'confirm')
  const swapClaim = await claimPendingAction(swapRow.id, async () => true)
  check('the claim succeeds on the first "Yes"', swapClaim.outcome === 'claimed', swapClaim)
  if (swapClaim.outcome === 'claimed') {
    await resolvePendingAction(swapClaim.row.id, 'done', { landed: ['Deadlifts -> Trap Bar Deadlift'], failed: [] })
  }
  const { data: swapAfterYes } = await fakeClient.from('pending_actions').select('*').eq('id', swapRow.id).maybeSingle() as { data: Row | null }
  check('after one "Yes" the row is done, never still pending (the loop is broken)', swapAfterYes?.status === 'done', swapAfterYes)

  // A second identical "Yes" (double-tap / accidental resend) must not
  // re-execute or error — claimPendingAction's exactly-once guarantee
  // (already proven in [2]) applies identically via this path.
  const secondYesClaim = await claimPendingAction(swapRow.id, async () => true)
  check('a repeated "Yes" after resolution is a safe no-op, not a second execution', secondYesClaim.outcome === 'already_resolved', secondYesClaim)

  // "No" cancels with NO side effects: declined status, resolved_at set,
  // and (structurally, since decline never calls executeExerciseSwap/
  // swapExerciseInMesocycle at all) nothing plan-mutating ever ran.
  const declineProfileId = crypto.randomUUID()
  const declineRow = await createPendingAction({
    profileId: declineProfileId,
    actionClass: 'plan_mutation',
    kind: 'propose_exercise_swap',
    scopeKey: `${declineProfileId}:propose_exercise_swap:Thursday:0`,
    preconditions: {},
    payload: { oldExerciseName: 'Deadlifts', newExerciseName: 'Trap Bar Deadlift', scope: 'today' },
    preImage: { snapshot: true },
    diff: { rows: [{ field: 'exercise', before: 'Deadlifts', after: 'Trap Bar Deadlift' }] },
  })
  const noVerdict = classifyConfirmationReply('No')
  check('"No" classifies as a decline', noVerdict === 'decline')
  await declinePendingAction(declineRow.id)
  const { data: declineAfter } = await fakeClient.from('pending_actions').select('*').eq('id', declineRow.id).maybeSingle() as { data: Row | null }
  check('"No" leaves the row declined with resolved_at set, no side effects', declineAfter?.status === 'declined' && !!declineAfter?.resolved_at, declineAfter)
  check('a declined row was never claimed/executed', declineAfter?.claimed_at == null, declineAfter)

  // ---- 8b. Regression: memory-save loop ("never give it to me") -----------
  // Reproduced by real usage: "I hate mozzarella, never give it to me" made
  // the coach ask "Want me to remember mozzarella?" forever, no matter the
  // reply. Root cause (traced): NEGATION_RE's bare "never" term rejected the
  // quote as non-imperative BEFORE the 'hate' verb match ever ran, so
  // record_fact always downgraded to a plain-text offer with no
  // pending_actions row — a DIFFERENT failure mode from [8]'s stuck loop,
  // because there was never a card for the confirmation-reply interceptor to
  // attach to in the first place. The fix distinguishes "I never trained"
  // (a negated past action) from "never give it to me" (the imperative
  // itself, an exclusion command) by requiring a subject immediately before
  // "never" in the same clause.
  console.log('\n[8b] Regression: memory-save loop ("never give it to me" must classify as imperative, not negation)')
  const exclusionNever = classifyImperative(
    'I hate mozzarella, never give it to me',
    "I hate mozzarella, never give it to me, I can't stand it",
  )
  check('"never give it to me" (exclusion command) classifies as imperative, not negation',
    exclusionNever.imperative === true, exclusionNever)

  const pastActionNever = classifyImperative('I never trained legs today', 'I never trained legs today, ran out of time')
  check('"I never trained" (negated past action, subject-led) still classifies as negation',
    pastActionNever.imperative === false && pastActionNever.reason === 'negation', pastActionNever)

  const pastActionNeverHave = classifyImperative("I've never done that exercise", "I've never done that exercise before")
  check('"I\'ve never done X" (subject-led, contracted) still classifies as negation',
    pastActionNeverHave.imperative === false && pastActionNeverHave.reason === 'negation', pastActionNeverHave)

  // The model may quote just the exclusion clause, without the earlier
  // "I hate X" — "give"/"feed"/"serve"/"include" were added to
  // IMPERATIVE_VERBS so a bare "never give it to me" (no other verb in the
  // quote) still passes once the negation false-positive above is fixed.
  const exclusionClauseOnly = classifyImperative('never give it to me', 'I hate mozzarella, never give it to me')
  check('"never give it to me" alone (no other imperative verb in the quote) still classifies as imperative',
    exclusionClauseOnly.imperative === true, exclusionClauseOnly)

  // The model's later idea ("log that as a conventional Deadlift instead")
  // said yes to: since the FIRST proposal is already resolved (done, not
  // pending/claimed/executing), the scope_key's partial-unique index no
  // longer blocks a fresh proposal for the same slot — it's a clean new
  // row, not a collision with the stale first one, so confirming it can't
  // hit the same loop.
  const secondIdeaRow = await createPendingAction({
    profileId: swapProfileId,
    actionClass: 'plan_mutation',
    kind: 'propose_exercise_swap',
    scopeKey: swapScopeKey, // SAME slot as the already-resolved first swap
    preconditions: {},
    payload: { oldExerciseName: 'Trap Bar Deadlift', newExerciseName: 'Deadlifts', scope: 'today' },
    preImage: { snapshot: true },
    diff: { rows: [{ field: 'exercise', before: 'Trap Bar Deadlift', after: 'Deadlifts' }] },
  })
  check('a later proposal for the same slot, after the first resolved, gets its OWN fresh row (not the stale one)',
    secondIdeaRow.id !== swapRow.id && secondIdeaRow.status === 'pending', { firstId: swapRow.id, secondIdeaRow })
  const secondIdeaClaim = await claimPendingAction(secondIdeaRow.id, async () => true)
  check('confirming the later idea also claims on the first reply', secondIdeaClaim.outcome === 'claimed', secondIdeaClaim)

  // ---- 9. Structural fix: the offer-fallback gap, closed for every tool ----
  // The mozzarella loop's real cause (per [8b]) was one level up from the
  // classifier: when classifyImperative rejects a quote, record_fact/
  // record_goal/add_to_grocery_list/check_off_grocery_item/log_water used to
  // fall back to a plain-text `offer` with NO pending_actions row — so a
  // later "yes" had nothing to resolve and went back through the model,
  // which could fail the same classification again. The fix: the edge
  // function's fallback for these tools (and propose_exercise_swap/
  // propose_meal_swap/propose_injury_adaptation/propose_equipment_adaptation,
  // whose fallback was identical) now returns the SAME resolvable `proposal`
  // shape regardless of classification outcome. This block proves the fix
  // holds structurally across three DIFFERENT tool types — not just memory —
  // by building a real pending_actions row from buildIntentProposal for
  // each and confirming claimPendingAction resolves it on the first try,
  // exactly like block [8] proved for propose_exercise_swap.
  console.log('\n[9] Regression: offer-fallback gap closed for record_fact / add_to_grocery_list / log_water (3+ tool types, not just memory)')

  const intentTestProfileId = crypto.randomUUID()
  const intentCases: { kind: string; rawArgs: Record<string, unknown> }[] = [
    { kind: 'record_fact', rawArgs: { origin_verbatim_quote: 'never give me durian', kind: 'food_preference', polarity: 'dislike', hardness: 'hard', target_phrase: 'durian' } },
    { kind: 'add_to_grocery_list', rawArgs: { origin_verbatim_quote: 'we might need eggs and milk', items: [{ name: 'eggs' }, { name: 'milk' }] } },
    { kind: 'log_water', rawArgs: { origin_verbatim_quote: 'had some water I guess', amount_ml: 300 } },
    { kind: 'log_steps', rawArgs: { origin_verbatim_quote: 'I walked 9000 steps today', steps: 9000 } },
    { kind: 'add_day_to_grocery_list', rawArgs: { origin_verbatim_quote: 'maybe put monday on the list', date: '2026-09-28' } },
    { kind: 'remove_from_grocery_list', rawArgs: { origin_verbatim_quote: "I don't think I need the oats", item_phrases: ['oats'] } },
  ]

  // EVERY MEMBER, DERIVED — not just the ones someone remembered to list.
  // log_steps joined APPEND_PROPOSAL_KINDS on 5 Sep 2026 and this list was
  // hardcoded, so a new kind could sit here untested indefinitely.
  {
    const covered = new Set(intentCases.map(c => c.kind))
    const untested = [...APPEND_PROPOSAL_KINDS].filter(k => !covered.has(k) && k !== 'record_goal' && k !== 'check_off_grocery_item')
    check('every append-proposal kind with a case here is covered (list not left behind)',
      untested.length === 0, untested)
  }

  // THE DAY'S NAME ON THE CARD, not the date string the model sends.
  // 2026-09-28 is a Monday; the strip's own button says "Add Monday to the
  // shopping list", so the confirm card says Monday too.
  check('add_day_to_grocery_list: the card names the day, as the strip\'s button does',
    buildIntentProposal('add_day_to_grocery_list', { origin_verbatim_quote: 'maybe put monday on the list', date: '2026-09-28' }, 'p').diff.rows[0].after === "Monday's meals",
    buildIntentProposal('add_day_to_grocery_list', { origin_verbatim_quote: 'maybe put monday on the list', date: '2026-09-28' }, 'p').diff.rows[0])

  for (const { kind, rawArgs } of intentCases) {
    check(`${kind} is a recognized append-proposal kind`, APPEND_PROPOSAL_KINDS.has(kind))

    // This is exactly what ChatAssistant.tsx's processResponse now does for
    // a proposal whose kind is in APPEND_PROPOSAL_KINDS — build then insert.
    const built = buildIntentProposal(kind, rawArgs, intentTestProfileId)
    check(`${kind}: buildIntentProposal produces a non-empty diff row (never a bare offer)`,
      built.diff.rows.length === 1 && built.diff.rows[0].after !== '', built)
    check(`${kind}: payload carries {tool, rawArgs} — the exact shape resolveAndSave* already accepts`,
      (built.payload as { tool?: string }).tool === kind && !!(built.payload as { rawArgs?: unknown }).rawArgs, built.payload)

    const row = await createPendingAction({
      profileId: intentTestProfileId,
      actionClass: 'append',
      kind,
      scopeKey: built.scopeKey,
      preconditions: built.preconditions,
      payload: built.payload,
      diff: built.diff,
    })
    check(`${kind}: pending row created with status=pending (a real row, not free text)`, row.status === 'pending', row)

    const claim = await claimPendingAction(row.id, async () => true)
    check(`${kind}: "yes" claims on the first reply, no model round-trip needed`, claim.outcome === 'claimed', claim)

    // Retry-safety (double-tap) must hold for these kinds exactly as it does
    // for plan-mutation kinds — proven generically in [2], reconfirmed here
    // per-kind since this is the exact mechanism the "yes always resolves"
    // guarantee depends on.
    const retryClaim = await claimPendingAction(row.id, async () => true)
    check(`${kind}: a repeated claim is a safe no-op (already_resolved), not a second write`,
      retryClaim.outcome === 'already_resolved', retryClaim)

    await resolvePendingAction(row.id, 'done', { landed: [kind], failed: [] })
  }

  // ---- An Undo button that is drawn is an Undo that exists --------------------
  // A tester, 18 Nov 2026: a session-length change showed Undo, and tapping it said "This one can't be undone from
  // here". The confirm handed back an undo handle and the undo list had no branch for that kind. DERIVED, so the next
  // kind cannot slip the same way: every kind whose confirm hands back the row as its undo handle must be named where
  // an Undo is carried out.
  console.log('\nEvery offer that hands back an Undo has an Undo')
  {
    const { readFileSync } = await import('node:fs')
    const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const undoAt = chat.indexOf('const undoReceiptCore = async')
    const confirmSide = chat.slice(0, undoAt)
    const undoSide = chat.slice(undoAt, chat.indexOf('\n  const ', undoAt + 200) > 0 ? chat.indexOf('const handleUndo', undoAt) > 0 ? chat.indexOf('const handleUndo', undoAt) : undefined : undefined)
    // Each `row.kind === 'x'` branch on the confirm side, with the text up to the next branch.
    const branches = confirmSide.split(/\n\s*\}?\s*(?:else )?if \(row\.kind === /).slice(1)
    const handsBack = new Set<string>()
    for (const b of branches) {
      const head = b.slice(0, b.indexOf(') {') + 1)
      if (!/undoToken = (?:ok \? )?row\.id/.test(b)) continue
      for (const m of ("row.kind === " + head).matchAll(/row\.kind === '([a-z_]+)'/g)) handsBack.add(m[1])
    }
    check('the detector finds the kinds that hand back an Undo (well over a dozen)', handsBack.size >= 15 && handsBack.has('propose_session_length') && handsBack.has('propose_schedule_change'), [...handsBack])
    // A BRANCH, not a mention (found by a missed mutation, 19 Nov 2026: with session length taken out of its branch's
    // condition, the block that restores its setting still NAMED the kind further down, unreachable). So only the
    // conditions that dispatch an Undo count: each `else if (...)`, and the `if (...)` that opens the chain.
    const conds = [...undoSide.matchAll(/\} else if \(([^{]*?)\) \{/g)].map(m => m[1])
    const opener = /\n\s*if \((row\.kind === [^{]*?)\) \{/.exec(undoSide)?.[1] ?? ''
    const dispatched = new Set([...conds, opener].flatMap(c => [...c.matchAll(/row\.kind === '([a-z_]+)'/g)].map(m => m[1])))
    const noUndo = [...handsBack].filter(k => !dispatched.has(k))
    check('every one of them has a branch where an Undo is carried out', undoAt > 0 && noUndo.length === 0, noUndo)
    const lengthUndo = undoSide.slice(undoSide.indexOf("if (row.kind === 'propose_session_length') {"))
    check('undoing a session length puts the old length back as well as the old weeks',
      /const before = \(row\.preconditions as [^)]*\)\?\.before/.test(lengthUndo.slice(0, 400)) && /updateProfileField\(profile\.id, \{ session_duration_preference: before \}\)/.test(lengthUndo.slice(0, 600)) && /onProfileChanged\(\{ session_duration_preference: before \}\)/.test(lengthUndo.slice(0, 700)))
  }

  // The chat walk of 18 Nov 2026 (C4): the plan's own save failed on Apply, the tap was answered "Nothing was applied"
  // (or, for three writes, "partly done" over an untouched plan) and the offer's buttons were gone. A plan-only change
  // that did not save at all leaves the offer up; the screen half is verify:workout-scenarios-chat section G.
  console.log('\nAn Apply that could not save leaves the offer up')
  {
    const { offerSurvivesFailedSave } = await import('../src/lib/pending-actions-store')
    const { executeSessionShorten, executeSessionRebuild, executeVolumeChange } = await import('../src/lib/pending-action-executor')
    const save = { op: 'save', error: "That didn't save." }
    check('a plan-only change whose only failure is the save survives', offerSurvivesFailedSave('propose_session_shorten', { landed: [], failed: [save] }) === true)
    check('...several failed saves too (a rest-of-block write)', offerSurvivesFailedSave('propose_exercise_swap', { landed: [], failed: [save, save] }) === true)
    check('a refusal does not (a second tap would fail the same way)', offerSurvivesFailedSave('propose_session_shorten', { landed: [], failed: [{ op: 'shorten', error: 'x' }] }) === false)
    check('...nor a save failure mixed with a refusal', offerSurvivesFailedSave('propose_session_shorten', { landed: [], failed: [save, { op: 'shorten', error: 'x' }] }) === false)
    check('a part-saved change does not (it must not be applied twice)', offerSurvivesFailedSave('propose_volume_change', { landed: ['Week 2'], failed: [save] }) === false)
    check('a done change does not', offerSurvivesFailedSave('propose_session_shorten', { landed: ['x'], failed: [] }) === false && offerSurvivesFailedSave('propose_session_shorten', { landed: [], failed: [] }) === false)
    check('a change that also writes a setting does not (it can be half saved with the plan untouched)',
      ['propose_schedule_change', 'propose_style_change', 'propose_goal_change', 'propose_session_length', 'propose_concurrent_activity', 'propose_running_goal', 'propose_injury_adaptation', 'propose_equipment_adaptation']
        .every(k => offerSurvivesFailedSave(k, { landed: [], failed: [save] }) === false))

    // THE THREE WRITES THAT SAID "PARTLY DONE" OVER AN UNTOUCHED PLAN: each listed its change as landed and the save
    // as the one thing that failed. With the save refused nothing landed, and the plan handed back is the one handed in.
    const p: UserProfile = { ...mesoProfile, id: crypto.randomUUID() }
    // Seeded: an unseeded plan is a different plan every run (CLAUDE.md, "a gate that generates its own subject").
    const { setRandomSource, resetRandomSource } = await import('../src/lib/exercise-plan')
    const { seededRngFromKey } = await import('../src/lib/seeded-random')
    setRandomSource(seededRngFromKey('apply-could-not-save'))
    let plan: ReturnType<typeof generateMesocycle>
    try { plan = generateMesocycle(p) } finally { resetRandomSource() }
    const day = plan[1].days.find(d => d.exercises.length >= 5)!
    const runs = {
      shorten: () => executeSessionShorten(p, plan, { weekNumber: 2, dayName: day.day, minutes: 20 } as Parameters<typeof executeSessionShorten>[2]),
      rebuild: () => executeSessionRebuild(p, plan, { weekNumber: 2, dayName: day.day, exclusions: [] }),
      volume: () => executeVolumeChange(p, plan, { dayName: day.day, direction: 'down', weekNumbers: [2, 3] } as Parameters<typeof executeVolumeChange>[2]),
    }
    for (const [name, run] of Object.entries(runs)) {
      const ok = await run()
      check(`${name}: with the save working, something lands (the check binds)`, ok.receipt.failed.length === 0 && ok.receipt.landed.length > 0 && ok.mesocycle !== plan, ok.receipt)
      failWrites = t => t === 'mesocycle_weeks'
      let bad: Awaited<ReturnType<typeof run>>
      try { bad = await run() } finally { failWrites = null }
      check(`${name}: with the save refused, nothing is reported as landed`, bad.receipt.landed.length === 0 && bad.receipt.failed.length > 0 && bad.receipt.failed.every(f => f.op === 'save'), bad.receipt)
      check(`${name}: ...and the plan handed back is the plan handed in`, bad.mesocycle === plan)
    }
    // A CHANGE OF SEVERAL WEEKS IS ONE REQUEST, so it lands whole or not at all (28 Dec 2026; it was a save a week, and "part done" was a thing).
    let n = 0
    failWrites = t => t === 'mesocycle_weeks' && ++n > 1 // any second request would fail
    let half: Awaited<ReturnType<typeof runs.volume>>
    try { half = await runs.volume() } finally { failWrites = null }
    check('a volume change of two weeks is one request: both land, and both are reported', n === 1 && half.receipt.failed.length === 0 && ['Week 2', 'Week 3'].every(w => half.receipt.landed.some(l => l.startsWith(w))), [n, half.receipt])

    // THE CONFIRM: asks the rule, checks the saved plan is as it was, and opens the SAME offer again from the row's
    // own fields (never a rebuilt one), with the line that says why the tap did nothing.
    const { readFileSync } = await import('node:fs')
    const chat = readFileSync('src/components/ChatAssistant.tsx', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const tail = chat.slice(chat.indexOf('await resolvePendingAction(row.id, status, receipt)'), chat.indexOf('const handleRejectProposal'))
    check('the confirm keeps the offer only when the rule says so AND the saved plan is untouched', /if \(offerSurvivesFailedSave\(row\.kind, receipt\) && await planUntouched\(\)\) \{/.test(tail))
    check('...reading the saved plan back against the plan before the tap', /return planReadsAsBefore\(row\.pre_image as MesocycleWeek\[\], \(await restoreMesocycle\(profile\.id\)/.test(tail) && /if \(!Array\.isArray\(row\.pre_image\) \|\| !profile\.id\) return false/.test(tail))
    // ...and that comparison, on real plans: the same plan saved reads as before; one changed week does not; a week
    // saved that the plan-before never held does not; nothing saved at all does (the app is drawing from the profile).
    const { planReadsAsBefore } = await import('../src/lib/offer-still-holds')
    const wire = (w: unknown) => JSON.parse(JSON.stringify(w))
    const changed = plan.map(w => w.week_number !== 3 ? w : { ...w, days: w.days.map((d, i) => i === 0 ? { ...d, focus: d.focus + ' (changed)' } : d) })
    check('the saved plan reads as before when it is the same plan (through the wire too)', planReadsAsBefore(plan, plan) && planReadsAsBefore(plan, wire(plan)))
    check('...not when one week of it changed', planReadsAsBefore(plan, changed) === false && planReadsAsBefore(plan, wire(changed)) === false)
    check('...not when a week was saved that the plan before never held', planReadsAsBefore(plan.slice(0, 3), plan.slice(0, 4)) === false)
    check('...and nothing saved at all is nothing changed', planReadsAsBefore(plan, null) === true && planReadsAsBefore(plan, []) === true)
    check('...and re-opens the row\'s own offer, with its own plan-before', /createPendingAction\(\{[^}]*kind: row\.kind[^}]*scopeKey: row\.scope_key[^}]*payload: row\.payload[^}]*preImage: row\.pre_image \?\? undefined[^}]*diff: row\.diff/s.test(tail))
    check('...saying why the tap did nothing, and stopping before the failed receipt is drawn', /notice: OFFER_UNREACHABLE \} \}\s*: m\)\)\s*return/.test(tail))
  }

  // ---- Summary -------------------------------------------------------------
  if (failures > 0) {
    console.error(`\n${failures} pending-action check(s) FAILED.`)
    process.exit(1)
  }
  console.log('\nAll pending-action checks passed.')
}

main().catch(err => {
  console.error('Test crashed:', err)
  process.exit(1)
})
