# Integrity: the coach's internal notes, and duplicate memories

Report and plan, 21 Dec 2026. **Nothing has been built or changed.** It waits for "build it".

## In plain words

**One thing needs fixing first.** The cleaner added to setup on 21 Dec can delete safety advice. In made-up test
replies it removed "if you get chest pain, stop and call 999", "stop if you feel faint", "call your midwife before you
train" and "see your GP first". It also turned "250 mL" into "250" and deleted the word "iPhone". This code is on the
main branch. I have not checked whether the coach has ever written one of these sentences on a real phone.

**Internal notes can still get through.**
- Setup catches the exact leaks you saw. It misses the same notes written a little differently (for example "Still
  unknown:" in ordinary letters, or "Thought: they seem tired").
- The main coach chat has no filter for these at all.
- Reminders catch some and miss others.
- Notes and goals the coach writes to memory are saved without being checked.

**Removals are mostly silent.** We cannot say how often any of this happens.

**Memories can still double up.**
- "13k steps" and "13,000 steps" make one note in setup, but two in the main chat.
- Telling the coach the same food dislike or goal twice adds a second row.
- **Forget** removes one copy. The coach's running summary of older chats can still hold it.

## Decisions for you

**1. If the app can't tell whether a line is an internal note or a safety warning:**
- **A. Keep it (recommended).** A stray odd line is far better than a lost warning.
- B. Remove it and show the app's own question instead.

**2. The setup cleaner that deletes warnings:**
- **A. Fix it first, on its own (recommended).** It is small, and it is the only part here that can hurt someone.
- B. Fix it together with everything else.

**3. When you tap Forget:**
- **A. Remove every copy, drop it from the coach's summary, and only save it again if you say it again
  (recommended).** Your old chat messages stay, so the coach can still see it in the most recent ones.
- B. Remove it from the list only.
- C. Also delete the old chat messages that mention it. This goes against your "history is permanent" rule.

**4. The same thing said in different words:**
- **A. Merge only what the app can be sure of (recommended):** numbers written differently, and a short list of
  topics (steps, sleep hours, night shifts, children, an upcoming event). The newest wins. It will never wrongly merge
  two different things, but some rewordings will still show twice.
- B. Let the AI judge what is the same. It catches more, costs more, and can wrongly merge two different notes.

**5. Where the count of removals is kept:**
- **A. In the server's logs only (recommended).** No database change.
- B. In a new database table you can query. This needs a database step from you.

---

## Technical plan (for the builder)

### Step 1: stop the setup cleaner removing safety wording

The causes, in `src/lib/setup-reply-clean.ts`:
- `CAPS_LABEL` (:42) matches any capitalised label: "IMPORTANT:", "WARNING —", "HIIT:".
- `STAGE_WORDS` (:45) includes "call", "note" and "record", so "(call your midwife…)" reads as a note to self.
- `CAMEL` (:39) with the generic test at :60 treats "mL", "kJ" and "iPhone" as internal names.
- The one-question cut (:84-91) drops every later sentence, safety ones included.
- `mostlyDebris` (:94) then swaps the whole reply for the app's question.

The guarantee is built from structure, not from a better list:
1. Split the reply into sentences. Mark each **safety sentence** first (999, 111, GP, doctor, midwife, "stop", pain and
   symptom words, allergy and label wording). Reuse the existing lists (`_shared/symptom-words.ts`, the referral lines
   in `chat-gemini/medical-scope.ts`).
2. No removal rule may touch a marked sentence, including the one-question cut. The only exception is a line made of an
   internal label followed by nothing but internal question names.
3. Every removal rule names what it removes (a closed list). Drop the generic capitals and camelCase rules: use the
   exact slot keys, tool names and known labels ("still unknown", "slot catalog", "parked so far", case-insensitive).
4. Last check: every marked input sentence must appear unchanged in the output. If one does not, keep the original
   reply and log it.

Question order and gating are not touched.

### Step 2: one cleaning point at the boundary

A new `src/lib/model-text.ts`, with no imports, copied to `_shared/` by `scripts/sync-shared-code.mjs`:
`cleanModelText(raw, { slotKeys, toolNames }) → { text, removed: { rule: count }, unreadable }`.
`cleanSetupReply` becomes this plus the setup-only one-question rule.

Added rules, all closed lists: thinking or debug tags, `[internal …]` and `[debug …]` brackets, `*stage directions*`,
internal labels, `null`/`undefined` assignments, empty bullets.

Where it runs, always before showing **and** before storing:

| Route | Point |
|---|---|
| Setup reply | the existing `sanitizeLeg` in `onboarding-chat/reply-resolver.ts` |
| Setup notes, goals, typed values | the returned action arguments, same function |
| Chat reply, offer and card text, memory text | the one door, `cleanCoachResponse`, extended to named free-text fields |
| Chat summary | before `summaryProblem`; a summary with debris is not kept |
| Reminders and opener | `checkCoachLine`: if cleaning would change it, send the fixed sentence |
| Browser | the same function where each response arrives, so it holds before the deploys |

Never cleaned: the user's quoted words (`origin_verbatim_quote`, `raw_phrase`) and names used to look up a meal or
exercise. Changing them would break the app's "did they really say this?" checks.

### Step 3: count and log, no silent fallback

- One line per strip: `model-text fn=… surface=… rule=… n=…`. No words from the person or the reply.
- Replace the current log that prints the first 300 characters of the reply (`reply-resolver.ts:210`). It can carry
  health details into server logs.
- Every fallback logs a reason: app question used, fixed reminder sent, note replaced by the user's own words, summary
  refused.
- Browser strips go to the console, which the opt-in tester log already records.

### Step 4: canonical keys for memories and facts

No migration: the key is worked out from the row when read.

| Kind | Key |
|---|---|
| Fact (food, exercise, timing, availability) | kind + resolved names (or timing fields, or weekday) |
| Goal, measurable | metric + lift |
| Goal, directional | normalised text |
| Context note | topic (steps, sleep hours, night shifts, children, event), else normalised text |

- One save function in `src/lib/memory-store.ts`, used by every writer (chat, Profile, setup hand-over, ban, kit). Same
  key: update that row. Opposite like/dislike still asks, as today.
- Undo after an update must **restore the old values**, not retire the row (today Undo retires it,
  `ChatAssistant.tsx:11436`).
- Forget (on 3A): retire or delete every row with the key, drop matching summary lines, and keep a "forgotten" list in
  the setup draft so the coach cannot re-note it from earlier in the same conversation.
- Lists show one row per key, which also hides duplicates already saved.

### Step 5: checks (each one mutation-tested)

`test:model-text`, one case each:
- Every leak shape in the appendix is removed.
- Every app-written safety sentence comes through unchanged, alone, after a label, inside brackets and after a question.
- "mL", "kJ", "iPhone" and "HIIT:" are untouched; a clean reply is byte for byte the same.
- Quoted user words are never altered.
- Each removal is counted and logged, and the log holds no reply text.
- Each route in the table above actually calls the cleaner (proved by output, not by finding its name in the file).

`test:memory-keys`, one case each:
- "13k" then "13,000" is one row.
- A repeated fact or goal updates one row.
- Two different notes in one sentence stay two.
- Undo restores the old row.
- Forget removes every copy, and it stays gone after a reload and on the next turn.

Browser: `verify:onboarding-live-dec21` (extended with a warning reply), a chat save-and-Forget run, and
`verify:reach-out-function`. Then `tsc`, `test:bundle`, `test:functions-parse`, the gates that read each changed file,
and a full sweep before any merge.

### Deploys and how chat is verified

- No database step (on 5A).
- Website on merge. **All three functions need deploying**, to TEST, by Ashley: `onboarding-chat`, `chat-gemini`,
  `coach-reach-out` (they share the new file). Whether the 21 Dec setup fix has been deployed was not checked.
- Chat, before deploy: `test:functions-parse`, `test:coach-tics`, `test:coach-texting`, `test:coach-texts-you`,
  `test:medical-scope`, and the `scripts/smoke-chat-*.ts` runs, which drive the real handler with a fake AI.
- Chat, after deploy: a short live probe on TEST, then read the function log for the `model-text` lines.
- A change to the chat function's main file marks the coach exam scores out of date (`scripts/coach-fingerprint.ts:60-64`),
  so an exam re-run would follow. That costs money.

---

## Appendix: evidence

Run on the real functions with constructed replies, from a throwaway script outside the repo. No live AI and no database.
These are possible outputs, not ones seen on a phone. No repo checks were run, since nothing changed.

### A. Where the AI's text goes

| Text | Shown or stored | Cleaned today |
|---|---|---|
| Setup reply | screen; phone draft | Yes: `reply-resolver.ts:204-215` and `ConversationalOnboarding.tsx:1531` |
| Setup typed values (name, foods, usual meals, kit) | summary; profile and facts | Form checks only, `ConversationalOnboarding.tsx:1072`. Lifts, ceilings and kit are checked against the user's words |
| Setup note ("What I'll remember") | summary; `user_context_facts` (`App.tsx:2485`) | Only verdict words, `:1157-1163`, `save-reply.ts:41` |
| Setup goal | `user_goals` (`App.tsx:2498`) | No, `ConversationalOnboarding.tsx:1165` |
| Setup parked question | first chat | Safe: only the user's own words are kept |
| Setup option buttons | screen | Written by the app |
| Chat reply and its buttons | screen; `chat_messages`; phone notification | The door: `index.ts:3399`, `text-like-a-coach.ts:60,100`. Looks only at `reply` |
| Saved copy and notification | `reply-push.ts:97-98` | App tags only, after the door |
| Offer and card text (reason, meal name, activity, preparation) | cards, plan, meals | No, e.g. `index.ts:4181` sends the raw arguments |
| Chat memory (note, fact, goal, display name) | memory tables, Profile | No, `index.ts:6237,6276,6319`; `ChatAssistant.tsx:7291,7393,7544` |
| Running chat summary | profile and phone; sent back to the coach | Numbers and labels only, `chat-summary.ts:46`; refusals are logged, `ChatAssistant.tsx:1249` |
| Chat opener | screen | `checkCoachLine` |
| Reminders | `chat_messages` and notification (`reach-out.ts:391-397`) | `checkCoachLine` in `reminder-writer.ts` |
| Browser side | screen | `cleanReplyText` removes app tags only (`ChatAssistant.tsx:374`) |

Not audited: meal names and cooking steps from the meal writer (`generate-meals`), outside this brief.

### B. Leaks that get through ("How many meals a day?" after each)

| Constructed text | Setup | Chat | Reminder check |
|---|---|---|---|
| `STILL UNKNOWN: …` | removed | **shown** | **passes** |
| `Still unknown: meals, sex.` | **shown** | **shown** | **passes** |
| `Checklist:` with `[x] goal` | **shown** | **shown** | refused |
| `*nods and makes a note*` | **shown, half-stripped** | **shown** | refused |
| `[internal: ask sex next]` | **shown** | **shown** | refused |
| `<thinking>…</thinking>` | **shown** | **shown** | **passes** |
| `(Wait, let me present gender)` | removed | **shown** | **passes** |
| `DEBUG turn=3 leg=2.` | **shown** | **shown** | refused (number) |
| `set_slot then present_slot.` | **shown** | shown as "set slot then present slot" | refused |
| empty bullets | **partly shown** | **shown** | refused |
| `mealsPerDay next.` | name removed, "next." left | **shown** | **passes** |
| `SLOT sex = null.` | **shown** | **shown** | **passes** |
| `Thought: they seem tired.` | **shown** | **shown** | **passes** |

`sanitizeReply` (the shared reply-parts file, :49-53) removes only a trailing "(Note: …)". The tool-leak check does not
catch `set_slot`. Memory text is stored as written for `STILL UNKNOWN: …`, `(Note: user seems tired)`, a leading dash
and `record_context_fact: …`. The summary check accepts `STILL UNKNOWN` and `record_fact pending`.

### C. Safety and ordinary wording the setup cleaner removes

| In | Out |
|---|---|
| `IMPORTANT: if you get chest pain, stop and call 999. How are you sleeping?` | `How are you sleeping?` |
| `WARNING — stop if you feel faint. …` | warning gone |
| `Good to know (call your midwife before you train). …` | bracket gone |
| `Noted (Note: stop if you feel dizzy). …` | bracket gone |
| `Have you had any pain lately? If it is sharp, see your GP first. And how is your sleep?` | first question only |
| `HIIT: short hard bursts are fine for you. …` | sentence gone |
| `Aim for 250 mL of water and about 800 kJ. …` | `Aim for 250 of water and about 800. …` |
| `Do you track it on your iPhone? How are you sleeping?` | `Do you track it on your?` |

In the server's own chain, the "WARNING" reply came out as `Right, next thing I need — How is your sleep?`. The chat
function kept every one of these sentences.

### D. What is logged today

- **Logged:** a setup reply that was mostly debris (server only, with its text); tool-call leaks (`index.ts:2631`);
  allergen-free and photo claims (`:2648`, `:2669`); medical scope (`medical-scope.ts:482`); a refused reminder
  (`reach-out.ts:392`); a refused summary.
- **Silent:** every partial setup strip (a test strip wrote 0 log lines); the screen's setup cleaner; the trailing-note
  strip; every chat tidy (tags, internal names, stock phrases, markup); notes replaced by the user's words.

### E. Memory keys

- There is no canonical key. Each save gets a random id (`memory-store.ts:134,225,291`), so the "no duplicate on retry"
  comment does not hold.
- Setup notes: `sameContextNote` (`onboarding-capture.ts:265-275`). "13k" = "13,000": yes. "about 13 000", "13000
  steps" worded differently, "daily" vs "a day", "two kids" vs "2 kids": two notes.
- Chat notes: `alreadyNoted` (`sport-offer.ts:43`). "13k" vs "13,000": **two rows**.
- The setup health note compares exact text (`ConversationalOnboarding.tsx:1557-1558`).
- Facts: the only check is for the opposite like/dislike (`memory-reconcile.ts:29`). The same dislike again: no
  conflict, so a second row (`ChatAssistant.tsx:7389-7393`).
- Goals: asks only if the starting number differs by over 10% (`memory-reconcile.ts:65`); the same goal again is a
  second row. Setup merges alike goals (`onboarding-capture.ts:213`), but "get stronger on squats" and "squat more
  weight" stay two.
- Profile adds a note with no check (`ProfileScreen.tsx:284`).
- Forget: Profile deletes one row by id (`ProfileScreen.tsx:816-818`); chat Undo retires one row; setup removes exact
  text matches (`ConversationalOnboarding.tsx:2586`) and keeps no record, so the coach can note it again. None touches
  the chat summary. The chat has no "forget that" action.
