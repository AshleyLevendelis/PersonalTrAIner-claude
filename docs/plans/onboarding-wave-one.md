# Onboarding wave one (his hand-off of 21 Dec 2026)

Agreed with Ashley, 21 Dec 2026. Wave one to beta testers = onboarding fixes + the existing progression logic (stall
detection, missed-session hold, overachiever bump), none of which has had a real user yet.

## Rulings in it
- Onboarding questions are tiered: safety/sizing, plan-shaping, enrichment. Only enrichment moves to after the first
  plan, and each deferred question names the field it writes and the plan change it causes.
- Circuits come AFTER wave one, behind a default-off server flag gating generation and UI (versioned circuit identity,
  round-only trimming, ratio frozen at generation, fail-closed safety cap, rounds+reps stored raw). Not in this wave;
  he will ask.
- Saving work: **"Own branch, never main"** (his answer the same day, from options, over "commit only, no push" and
  over running it on his laptop): each job pushes to its own `claude/` branch; nothing reaches main without his word.
- Prompt 6's four named sections with no "Step X of Y" REPLACES the lead's earlier "Step X of 7" call.
- Deploys to TEST and migrations are his (a cloud session has no credentials): the lead hands him a prompt.

## Order
1. Finish builder X2 (silent safety update changes weights only; his "Name the fix" wording) and merge.
2. RUN NOW, report only, wait for "build it": AUDIT (top model, high, plan mode) and PROMPT 1 integrity (cheaper
   model, medium, plan mode) side by side; PROMPT 2 progression events (cheaper model, medium, plan mode) after P1.
3. HOLD until he says go: PROMPT 3 slot gating/loops/resume (top, high), PROMPT 4 allergen and diet step (top, high),
   PROMPT 5 review screen and plan-building (cheaper, high), PROMPT 6 flow friction (cheaper, medium).

## The briefs (his words, kept whole)
### AUDIT (read-only)
1. Allergen chips: for every chip in the diet/allergy step, what selecting it does in code (enforced by a tag/filter or
   only stored). Cover celery, lupin, mustard, peanuts, sesame, sulphites. An unrecognised value?
2. Loops: why chat-first turns replay or loop ("Training 10 of 15" replaying, "14 of 15" looping). Slot tracker or the
   model's ordering? Which code decides the next question?
3. Volunteered info: what happens if a user answers a later slot early?
4. Slot table: for every required slot, which engine stage reads it and what changes in the first plan if missing.
   Grouped safety/sizing, plan-shaping, enrichment.
5. Is there an existing short "Essentials" path?
6. Could each slot carry a section field in the shared slot definition, and the progress bar read only from it?
Output: one plain-language report with his decisions as options.

### PROMPT 1: Integrity
Stop the coach's internal text and duplicate memories reaching users in chat-first onboarding. One sanitizer at the
boundary where model output reaches the user AND before anything is stored (stage directions, stray bullets, internal
slot checklists like "STILL UNKNOWN...", debug tokens); count and log every strip, no silent fallbacks. Canonical slot
keys for memories and facts ("13k" and "13,000" one value; a repeat updates one row; Forget removes it). Don't change
question order or gating. Gate tests per case; tsc and all gates; say how chat-gemini was verified. Deploy to TEST only
(his). NOTE: O1 (merged 21 Dec) already built a setup reply cleaner and memory dedupe; P1 audits and fills gaps.

### PROMPT 2: Progression events
Record an event each time stall detection, a missed-session hold or the overachiever bump fires or is answered: type,
user id, week, lift id, the numbers shown, accepted/declined. No free text. A migration (TEST first, db:push-both for
prod, his). A ready-to-run SQL query for the dashboard: counts per type per week. No UI; no behaviour change.

### PROMPT 3: Slot gating, loops and resume (HOLD)
Fix the audit's loop root cause first. Code decides eligible slots (unfilled only, never a filled one again, never
backwards); the model phrases and may order among eligible. Early answers captured and reused (lean yes; options and a
recommendation in the report, his decision). Resume reads server-side slots, no localStorage authority. A section field
on each slot; progress reads only from it, never backwards, follow-ups don't change the total. Seeded runs: loops, early
answers, refused slots (stay open, never zero or average), resume on a second device.

### PROMPT 4: Allergen and diet step (HOLD)
All 14 regulated allergens plus diets, grouped; a collapsed row names what's inside. "None" chosen explicitly and only
after the collapsed group was opened; silence never means none. A chip that can't be enforced says so and stays
visible. "Your meal plan will respect these" -> "built around these". Pregnant shown unless sex is male (unanswered or
declined: shown). Gate: every chip enforced or labelled as not checked automatically.

### PROMPT 5: Review screen and plan-building (HOLD)
One button, Generate My Plan (remove the chat-level duplicate). Unasked optional rows "Not set" or omitted; a declined
required value says its cost ("Nutrition targets need this"). Editing on Review marks the background plan stale with an
inline Rebuild, no rewind; keep the old draft until rebuilt EXCEPT an allergy, injury or safety edit, when the old plan
can't be opened or started. The building screen shows only real stages; no calorie/macro figure unless weight, age,
height and sex all exist.

### PROMPT 6: Flow friction (HOLD)
Single-choice chips advance on tap; Continue only on multi-select and multi-field cards. Days split from session
length; equipment and location one step. Docked composer quieter on structured cards. Four named sections (About,
Training, Body, Food) with a smooth fill from P3's section field; no "Step X of Y"; "Almost done" only on Review. Sign
in top-right on the first screen. The app's existing look only.
