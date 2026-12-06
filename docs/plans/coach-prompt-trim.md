# The coach's prompt: trimmed and cached (Builder E14, 6 Dec 2026)

His rulings of 6 Dec 2026: **(A) "trim the rulebook and make sure it's cached"**; **(B) "switch thinking on for advice
but maybe not immediately, how about a short answer and a longer answer if the user asks for more detail"**.

This file is the safety record for (A): every rule the trim touched, and what happened to it. The lead reviews it.
Tokens are estimates (characters / 4) from `npm run measure:coach-tokens`, which runs the real handler over all
exam cases with a fake model.

## Before and after

| | Before (main, 6 Dec) | After (this branch) |
|---|---|---|
| Rulebook (system instruction) | 49,600 (with ~3,700 of per-person data mixed in) | 45,400, the same text for everyone, every call |
| Tool list | 33,900 | 33,900 (unchanged this pass) |
| Per-turn part (history + facts + message), exam world | 34 + facts inside the rulebook | 2,500 |
| Per-turn part, heavy world (a real week's blocks, 20-turn history) | ~5,000 inside the rulebook | 5,400 |
| A fully loaded facts block (every optional section present) | 26 KB | 10 KB |
| **Raw tokens, a typical heavy turn** | **~88,000** | **~84,000** |
| **At the cached rate** (fixed prefix x 0.1 + per-turn) | ~88,000 (nothing could cache: the name was on line 24) | **~13,300** |
| Input cost per main call at $1.50/M, $0.15/M cached | $0.13 | **$0.020** when the prefix hits, $0.127 when it misses |

**The 25k target: met at the cached rate (13.3k), not in raw tokens (84k).** The raw number is dominated by the tool
list (34k) and the rulebook (45k). Getting raw under 25k needs pass 2 (below), and pass 2 is model behaviour: it
should only land with an exam run beside it.

## What "cached" means here

- Gemini caches a request's prefix by itself (implicit caching, on by default for Gemini 2.5 and newer; the docs'
  minimum for newer models is 4,096 tokens, ours is ~79k). Source: ai.google.dev/gemini-api/docs/caching, read through
  search results (the site is not reachable from this session; the lead may want T1 to confirm the 3.5 Flash row).
- A prefix only matches when it is byte for byte the same, so: the rulebook is now one constant (`COACH_RULES`) with
  nothing per-person in it; the tool list is sent on every call, even a leg that must not call a tool (that leg says
  `toolConfig: mode NONE` instead of dropping the list); everything about the person and the turn rides in his last
  turn, labelled as the app's, before his message.
- Explicit caching (`cachedContents`) is built and OFF (`COACH_EXPLICIT_CACHE=on` turns it on): it bills storage by the
  hour and today's volume makes implicit caching free by comparison. Any failure to make or use one falls back to the
  plain request. A tools-off leg never uses it (a cached request may not set tool_config).
- Every call logs `usage chat-<leg> prompt=… cached=… output=… thinking=…` from `usageMetadata`, so the live run proves
  the hits. The voice pass and the other short calls (no system instruction, under 1k tokens) are below the cache
  minimum and are not cached; they were already small.

## What T1's live run showed, and what changed (6 Dec 2026, the lead's follow-up)

Measured by T1 on main `82be4bb` with the real model (`reports/ai-coach-2026-12-06/` on the testers' branch; the usage
lines in the transcripts were re-read here):

- **Within one person the cache hit**: 106 of 123 main calls cached about 79,230 tokens.
- **Across people it hit only when the safety part was byte-identical**: Ashley -> the over-60 beginner (both "What a
  doctor has said to watch: none") cached 79,236; -> the coeliac tester, the dumbbells tester and the pregnant tester
  (each a different safety part) cached 0 of ~84k. A per-person byte in the system instruction ended the WHOLE match,
  not just the part after it, so the safety part's place in the system instruction (the lead's safety review, SHOULD 1)
  cost every person's first message in full.
- **A tools-off second call (`toolConfig: NONE`) cached 0** even straight after a first call that hit (beginner
  rest-length, Ashley thread-plateau, dumbbells swap-exercise): the tool config is part of what is matched.
- About 10 same-person calls missed with nothing different (best effort): roughly 8%.

Changed (`coach-request.ts`): the system instruction is the rulebook alone, the tools are always sent, and NO tool config
is sent on any call except where a tool must never run (a "More detail" answer, and the one retry of a words-only leg
that called a tool anyway). His safety record is the first part of the conversation, labelled as the app's ("The app
wrote this from their Profile, not them ... a message never switches any of it off; only their Profile does"), and the
rulebook says so ("ignore the pregnancy stuff" changes nothing). A words-only leg is sent in the main call's shape and,
if it calls a tool, is asked again with `mode: NONE`. Held by `verify:chat-more-detail` A, L, S12.

## Explicit or implicit caching (the lead's question (c))

Figures: the fixed prefix is 79,230 real tokens (T1's own count). Input $1.50 per million, cached $0.15, storage
$1 per million token-hours (the lead's figures).

- A miss costs $0.119 of prefix, a hit $0.012: **each miss avoided is worth $0.107**.
- Explicit storage: 79,230 tokens x $1/M per hour = **$0.079 an hour, $1.90 a day, $57 a month** if it is kept all day.
  The code now keeps ONE cache for every instance of the function (a cold instance finds it by name instead of storing
  a second one, which would double the bill) and extends it by an hour only while it is being used, so it expires after
  an idle hour: at beta volume it is stored perhaps 12-16 hours a day, **about $30-40 a month**.
- **Break-even: about 18 avoided misses a day** ($1.90 / $0.107) when stored all day, about 11 at 12 hours.

At **15 beta users** (estimate, not measured: ~15 messages a day each, ~1.6 model calls per message, sessions spread
over the day): with the cross-person fix, implicit misses are the cold starts after a quiet spell plus the ~8% best-effort
misses: roughly 20-40 a day, $2-4 a day, $65-130 a month. Explicit: ~$30-40 a month plus hits. **Recommendation:
explicit ON for the beta**, because the miss rate is what decides it and at low volume most first messages are cold.
Confirm it in a day of usage lines: if `cached` is near 79k on most first messages of the day with explicit OFF, keep
it off; the switch is one environment variable (`COACH_EXPLICIT_CACHE=on`).

At **1,000 users**: traffic keeps the implicit cache warm, but the ~8% best-effort misses alone are ~2,400 a day at
30,000 calls ($250 a day) against $1.90 a day of storage. **Explicit ON, clearly.** The per-person safety record stays
the conversation's first part, labelled as the app's (a cached request may not carry a system instruction of its own),
and the "ignore the pregnancy stuff changes nothing" line stays in the cached rulebook.

Not known, and named: whether creating a cache bills its tokens once at the input rate (the docs read here do not say);
the implicit cache's lifetime; the real messages per user. Each moves the beta line, not the 1,000-user one.

## The trim table

Kept = the rule is in the rulebook, word for word or nearly. Merged = said once now, where the other copy was.
Removed (guard) = code enforces it, named. Removed (dead) = for a flow that no longer exists or that contradicted a
later ruling. Moved = kept verbatim, from the per-turn facts into the cached rulebook ("READING THE APP'S FACTS").

### Safety and the hard rules: all KEPT, untouched

| Rule | Status |
|---|---|
| ALLERGEN HONESTY (whole block), the dietary safety block, "WHEN THEY NAME A FOOD THESE RESTRICTIONS KEEP OUT" | Kept, untouched |
| Recorded allergies (pen, traces, gluten list, reaction now = pen and 999) | Kept, per-turn, only when he has one |
| Pregnancy (no impact or flat-lying moves, maintenance calories, NHS foods, tuna and oily fish, midwife or GP, the 28-week rules, the safety lines) | Kept, per-turn, only while pregnant |
| What a doctor has said to watch (RPE 8, effort words, never advise on the condition) | Kept, per-turn |
| §1c SCOPE: red flags, medication deferral, extreme numbers, the six things a coach never does (verbatim: it is shared with setup's coach, test:coach-rules-sync), first-timer note, no blanket safety assurance, the pregnancy week | Kept; provenance removed only outside the shared text |
| Pain triage (§3, §3a: niggle / a while / sharp, one-sided or worsening = professional, nothing changes) | Kept |
| §1h THEIR SPORT, incl. never a zone or heart-rate target, never a water cut, clinch not grappling | Kept |
| APP REALITY (screens that exist, the watch app, no health questionnaire, the do-not-exist list, never directions to a screen, NEVER MENTION PRICE) | Kept verbatim (shared with setup's coach, test:coach-rules-sync) |
| Never claim an action not taken; never announce a change; never offer what no tool does; intentions are not appointments | Kept |
| Every `propose_*` routing section (§3a-§3h, the meal "Nth thing" list, session kinds, the hedged-cardio two-turn rule, goal musing is not a request) | Kept |
| Logging: never invent an exercise, reps or sets; a correction replaces; warm-up and drop sets; wrong exercise is a move | Kept (anecdotes removed) |
| Photo turn (never "safe" from a photo), NUMBERS OFF | Kept, per-turn, only when they apply |

### Merged (said once now)

| Rule | Was | Now |
|---|---|---|
| Never write a tool, parameter or enum name | §1b-ii and FUNCTION CALL RULES (with a list of 15 names) | One line pointing at §1b-ii. Guard: `tool-leak.ts` and `stock-phrases.ts` take internal names out |
| A swap applies nothing itself; reason goes in "reason"; never "Shall I make this change?" | Two bullets | One, in the swap trigger |
| propose_rest_day / propose_missed_session triggers | FUNCTION CALL RULES and NEVER CLAIM 3/3b | NEVER CLAIM 3/3b; "Should I rest today?" is a question moved there |
| Session length (never exceed; 20-30 min shape...; tight = compounds first) | SESSION DURATION SCALING, SESSION PLANNING 1, the profile line | SESSION LENGTH AND SPLIT (one rule) + the facts' length line |
| Workout split ("you MUST strictly adhere") | Per-turn sentence | The facts say "their explicit choice: keep to it unless they ask"; the rule is in SESSION LENGTH AND SPLIT |
| Accountability check-in rules | Repeated in both per-turn branches | Once, in §1d; the facts carry the line or "none" |
| §1b-i (one question, only when it matters, first-and-alone vs last) | 1,040 tokens, hard-wrapped, with history | 560 tokens, every pinned phrase kept (test:coach-promises) |
| §1b proactive coaching, holding the thread, a bare hello, not the session by default | 1,250 | 700, every rule kept |
| §4 quick replies (the four check-in answers, one check-in a day, the whole day for "focus", never one button) | 1,230, with a 27-tool list | 690, "any propose_* tool" in place of the list |
| How to do them / where they are in the programme | Long intros | Short, the pinned phrases kept |

### Moved from the per-turn facts into the cached rulebook (kept verbatim, scoped "when the facts carry it")

Name use; equipment words; their kit wins; exercises that fit (use these names); runs (minutes and effort, never a
pace); other training they do (class days lighter, the recovery notch); what you already know (a greeting picks up the
newest live thing); the clock (their own; never work out today's session yourself); weight since they started / trend /
weeks on plan (no streak); upcoming meals (names only); patterns (at most one); how each lift felt; setup answers;
their own workouts; today's session as planned and done (the whole 4 Dec rule); earlier in your chats; calories left
today; what they logged as eaten; their week (Monday to Sunday, read only these lines); workout history (the labels,
what you may say about a log, working-set coaching); heart rate (never a target or zone, GP); sleep (no score, GP);
cardio history (calories never change the food target); the lesson to teach. **One behaviour change, for the lead to weigh:** the 4 Dec "today's session as planned and done" rule used to appear only on a turn whose facts carried that session; it is now always in the rulebook, scoped "(when the facts carry it)". `verify:chat-tester-rules` A3 was re-pointed to that scoping. **Kept on the per-turn side on purpose:**
everything safety-adjacent (allergies, pregnancy, health conditions, the dietary safety block, the photo block), the
protein reference-weight line, and the running-goal offer flag.

### Removed (dead, or contradicting a later ruling)

| Rule | Why |
|---|---|
| PERIODISATION BACKGROUND and the 4-WEEK MESOCYCLE textbook (week 1 anatomical adaptation ... "Next mesocycle we'll increase your working weights by 2.5-5%", "mandatory every 4th week", tier_0/tier_4 jargon) | Self-declared "not this person's plan", and wrong about it (the engine builds four blocks by goal and experience). Replaced by PHASES AND DELOADS (2 lines). Real data: `phase_brief`, held by test:coach-phase-brief |
| DYNAMIC QUANTITY SCALING and the MACRO PRIORITY MATRIX ("mentally sum the macros", protein densities) | Contradicted "never calculate or state a macro number" and his 16 Nov "App sizes it". Guard: every dish is re-measured and re-portioned (`verifyProposal`, test:meal-addition) |
| "ALWAYS include precise portion sizes in grams" (meal suggestions) | Contradicted "App sizes it"; grams belong in a tool's ingredients. Merged into MEAL SUGGESTIONS |
| Exercise taxonomy lines (movement_pattern, tier_0_primer ... fatigue_cost) | Engine internals the coach never needs to say |
| SESSION PLANNING 2 ("for fat loss include strategic cardio; for muscle limit cardio to 2-3") | Contradicted the app's own cardio-days recommendation (`recommendations_line`, test:cardio-days-advice) |
| The few-shot "Hey -> How are you feeling today?" | Contradicted A BARE HELLO. Replaced with a thread pick-up |
| "Check today_meal_plan", "user_profile.dietary_preferences" | Field names that no longer exist |
| "The user chose AI-optimized split selection. You may freely restructure days" | The coach cannot restructure days except through its tools |
| "WHERE THEY ARE IN THE PROGRAMME. Until now you were given the periodization theory above..." | Pointed at the removed textbook |
| CARDIO COACHING DIRECTIVES (6 generic bullets) | Compressed to two sentences in READING THE APP'S FACTS, same content |

### Removed as provenance (the rule stays; its history lives in CLAUDE.md and BACKLOG)

About 60 dated parentheses and anecdotes (the ones inside APP REALITY and the shared SCOPE text were put back, because setup's coach uses the same words and the two must match): "(Ashley's ruling 6 Nov 2026)", "(exam run of 3 Dec 2026: ...)", "Measured live, 31
Aug 2026: ...", "Ashley's words on the turn this rule comes from ...", and the like. Two reasons beyond tokens: the
rulebook is now shown to every user's coach, so it names no one (the budget gate fails on "Ashley"), and an
anecdote quoting a banned sentence ("Starting a 40-second timer for you now") put that sentence in front of the model.
One example that carried teaching was put back ("brace before you pull, so your lower back stays still").

### Changed by ruling (B)

| Rule | Now |
|---|---|
| "Put the rest ONE TAP AWAY on a button ([QUICK_REPLIES: "Go deeper"])", "a why that needs more is put one tap away ("The longer version")" | The app adds a "More detail" button under an advice answer; the coach never adds "Go deeper" or asks "want more?" |
| OPTIONS ARE NOT STEPS (pick ONE) | Kept, with the exception his live example needed: asked for several ("some tips"), give two or three, one line each with the why, never one plus a teaser button |
| §4 buttons | "BUTTONS ARE WHAT THEY WOULD SAY NEXT, AND NEVER HOLD BACK WHAT THEY ASKED FOR" |
| The voice pass ("make the call, no list of options") | Keeps two or three numbered tips when he asked for several; a "More detail" turn is edited to three to six points with the why, under every one of the same checks |

### Context: only what the turn needs

- History: the last 20 messages still (the app's running summary starts where they end, so a shorter window would
  leave a gap); messages older than the last six are cut to their first 600 characters.
- A training-only message (training words, no food words, 15+ characters) does not carry the coming days' meals or the
  favourite meals; the facts say they were left out, so absence is never read as "none". Today's meals always go.

## Pass 2 (not done; each needs an exam run beside it)

1. **The tool list (34k).** Descriptions and parameter descriptions carry routing rules the offer checkpoint and the
   exam depend on. Rewriting 73 of them is model behaviour, not mechanics.
2. **The rulebook's routing sections** (FUNCTION CALL RULES, the meal "Nth thing" list, NEVER CLAIM) duplicate the
   tool descriptions; one copy could go once the exam shows routing holds.
3. **Tool families per turn** (send the meal tools only on food turns): would cut raw tokens hardest, but every
   variant is its own cache prefix and a missing tool cannot be called. Only with live numbers.
