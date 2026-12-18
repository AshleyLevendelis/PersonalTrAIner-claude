# Coach model comparison run (18 Dec 2026)

Ashley, 18 Dec 2026, "exam first, prepare the comparison run": before choosing a two-tier chat setup, play the coach
exam against the current coach model and each candidate, and compare the marks.

What was built (branch `claude/coach-model-compare`):
- On the TEST project only, the coach can answer with another model, set by one secret, `COACH_MODEL_OVERRIDE`.
  Production ignores it whatever is set there (`supabase/functions/_shared/coach-model.ts`). The main reply, its cached
  rulebook and the second (voice) pass all use it. The opener, the chat summary and other functions do not.
- The exam runner asks the deployed coach which model it answers with, refuses a run whose model doesn't match the one
  asked for, and stamps every transcript with the model that answered. A run for any model other than the app's own
  must go to its own folder.
- `npm run coach-exam:compare` prints all runs side by side.
- Checks: `test:coach-model` (22) and `test:coach-exam-runner` §5b (6); 16 mutations tried, 16 caught.

## The prompt for Ashley's local session

```
I'm Ashley. This is the PersonalTrAIner repo. I want to compare coach models on the coach exam before deciding
whether to split the chat across two models. This runs only against the TEST project. Never deploy to production,
never set COACH_MODEL_OVERRIDE on production, never change GEMINI_MODEL in the code.

WHY: the chat coach hasn't been good enough. Before changing models we measure: the same fixed exam conversations,
played against the current model and each candidate, marked by the same judge. The cloud lead built the switch and
the comparison table (docs/handover/coach-model-compare.md).

THE MODELS: current = whatever supabase/functions/_shared/gemini.ts names as GEMINI_MODEL.
Candidates: CANDIDATE_A = gemini-3.5-flash-lite, CANDIDATE_B = gemini-4-hydrogen.
I am not certain gemini-4-hydrogen is a real, generally available model name. Step 3 checks it before anything is spent.

STEP 1 — CHECKOUT.
  git fetch origin && git checkout main && git pull origin main
  grep -c "COACH_MODEL_OVERRIDE" supabase/functions/chat-gemini/index.ts      (expect 2 or more)
  npm run -s test:coach-model                                                (expect "all checks passed")
  npx tsx scripts/run-coach-exam.mts --dry                                   (free; lists the cases)
If the grep is 0, the comparison work isn't on main yet: stop and tell me.

STEP 2 — DEPLOY THE COACH TO TEST (no typed phrase needed for TEST):
  npm run deploy:functions:test -- chat-gemini

STEP 3 — CHECK EACH CANDIDATE NAME EXISTS, using the Gemini key the project uses (ask me for it if it isn't in
.env.local; never print it):
  curl -s "https://generativelanguage.googleapis.com/v1beta/models/<NAME>?key=$GEMINI_KEY" | head -5
A "name": "models/<NAME>" answer means it exists. An error means it doesn't: skip that candidate and tell me.

STEP 4 — ONE FOLDER PER MODEL. For each MODEL in: current model, then each candidate that exists:
  a) Point TEST at it. For the current model, remove the override:
       npx supabase secrets unset COACH_MODEL_OVERRIDE --project-ref vswuurrtbzbrgubddefv
     for a candidate:
       npx supabase secrets set COACH_MODEL_OVERRIDE=<MODEL> --project-ref vswuurrtbzbrgubddefv
     then wait about a minute.
  b) Smoke test, one case (cheap). It must print "answering: <MODEL>":
       COACH_EXAM_MODEL=<MODEL> COACH_EXAM_OUT_DIR=coach-exam-compare/<MODEL> npx tsx scripts/run-coach-exam.mts --only talk-tips-then-more-detail
     If it refuses with "answers with ...", the secret hasn't landed: wait and retry. If every COACH line is empty or
     marked transport, the model isn't usable: skip it and tell me.
  c) The full run and the marking (ANTHROPIC_API_KEY must be set for the judge):
       COACH_EXAM_MODEL=<MODEL> COACH_EXAM_OUT_DIR=coach-exam-compare/<MODEL> npx tsx scripts/run-coach-exam.mts
       COACH_EXAM_OUT_DIR=coach-exam-compare/<MODEL> npm run coach-exam:grade
     If the run reports turns lost in transport, run step c again for that model before moving on.

STEP 5 — PUT TEST BACK and compare:
  npx supabase secrets unset COACH_MODEL_OVERRIDE --project-ref vswuurrtbzbrgubddefv
  npm run coach-exam:compare

DONE means: the compare table shows one comparable row per model (no "NOT COMPARABLE"), all marked by the same judge,
and TEST has no override left. Paste me the whole table, which candidates you skipped and why, and roughly what each
run cost on the Gemini billing page (each run takes a few minutes, so note the times).

Commit nothing in coach-exam-compare/ unless I ask. Do not touch coach-exam/ or coach-exam-scores.json: the real exam
lives there.
```
