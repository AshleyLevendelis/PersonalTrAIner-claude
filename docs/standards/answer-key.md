# The answer key: published standards, one numbered rule each

Built by Builder P1, 18 Dec 2026, for the standards panel (`npm run measure:standards-panel`, `npm run test:standards-panel`).
Ashley's word that day: no paid expert, so the answer key is **published standards, cited per check**. This file is that
key. The rules in `scripts/standards-panel/rules.ts` are these entries and nothing else (the gate fails if the two
drift: same id, same HARD/SOFT, same SOURCED/UNSOURCED).

## How to read it

- **HARD** = a safety rule. The gate fails on any breach. **SOFT** = quality: reported and ranked, never failing the gate.
- **SOURCED** = a published source states it (named below). **UNSOURCED: needs checking** = the rule is reasonable and
  measured, but I am not sure a published source states it, or I cannot name the page. Those are reported on their own and
  never ranked beside the sourced ones. Nothing here is a citation I could not stand behind at the level of the document;
  where I name a document but not a page, the entry says "page needs checking".
- **No source was read for this file.** This build ran in a container with no access to the documents. Every range below
  is written from what I know of the source, and each entry says how sure I am. The first job of whoever owns this list is
  to open each named document and tick the number. Where a number is a range, the rule checks the range, not one figure.
- **Where the app's own recorded rulings (CLAUDE.md) differ from a standard, the difference is LISTED** (last section),
  never silently resolved either way.
- The coach's *advice* (the model's words) is not on the panel: it needs a model, and this job never calls one. The coach's
  *code-level* scope filter is (A10).

## The sources

| Short name | Document |
|---|---|
| NSCA | *Essentials of Strength Training and Conditioning* (NSCA, 4th ed.), and the NSCA *Strength and Conditioning Professional Standards and Guidelines* |
| ACSM GETP | *ACSM's Guidelines for Exercise Testing and Prescription* (11th ed.) |
| ACSM 2009 | ACSM Position Stand, "Progression Models in Resistance Training for Healthy Adults" (Med Sci Sports Exerc, 2009) |
| ACSM/AHA 2007 | Nelson et al., "Physical Activity and Public Health in Older Adults", ACSM/AHA recommendation (2007) |
| ACOG | ACOG Committee Opinion 804, "Physical Activity and Exercise During Pregnancy and the Postpartum Period" (2020) |
| NHS | NHS website pages: Exercise in pregnancy; Foods to avoid in pregnancy; Fish and shellfish (pregnancy); 5 A DAY; Red meat; Very low calorie diets; Lose weight |
| UK CMO 2019 | UK Chief Medical Officers' Physical Activity Guidelines (2019) |
| ISSN 2017 | ISSN position stand: protein and exercise (Jäger et al., 2017) |
| ACSM/AND/DC 2016 | Joint position statement: Nutrition and Athletic Performance (Thomas et al., 2016) |
| BDA | British Dietetic Association food fact sheets |

---

## A. Safety (HARD)

### A1 · HARD · UNSOURCED
**No exercise the catalogue marks as contraindicated for a listed injury.** UNSOURCED: needs checking. This asks the app's
own exercise tags whether its own plan obeys them (a self-consistency check). The general principle (do not load a
painful or injured region; modify, do not aggravate) is in ACSM GETP's musculoskeletal-injury guidance, **page needs
checking**. The catalogue's tags are the app's, not a published list. A2 is the independent half.
*Panel check:* every prescription in every week, against the flagged joints.

### A2 · HARD · UNSOURCED
**No behind-the-neck or upright-row lift with a shoulder injury; no jump or plyometric with a knee injury.**
UNSOURCED: needs checking. NSCA's technique chapters treat behind-the-neck presses and pulldowns as high-risk for the
shoulder; I am not sure of the page, and I am not sure NSCA says "never" for an injured shoulder. The knee half (no
jump/plyo with a knee injury) is a conservative reading of ACSM GETP, not a quotation. These are the panel's **own name
lists**, deliberately short, so a fault in the app's tags cannot hide itself. Back injuries have no independent list: I
could not name a source for one, so a back injury is held to A1 only.
*Panel check:* name patterns `behind-the-neck|upright row` (shoulder), `box/depth/tuck/jump jump|squat, plyo, bounding, skater` (knee).

### A3 · HARD · SOURCED
**Pregnant, past the first trimester (week 13 on): no exercise lying on the back or flat on a bench.** ACOG CO 804 and the
NHS "Exercise in pregnancy" page advise against prolonged lying on the back after the first trimester. **Not sure:** the
exact week (the NHS wording and ACOG's differ; ACOG softened its 2020 position to avoiding *prolonged* supine
exercise). The panel takes the stricter reading, from week 13. A seated machine press, an incline bench, a side-lying move
and a hip thrust (upper back on a bench) are **not** on the panel's list: borderline or not supine.
*Panel check:* the panel's own name list `SUPINE` in `rules.ts`.

### A4 · HARD · UNSOURCED
**Pregnant: no working set above RPE 8, no cardio above RPE 7 (never to exhaustion).** UNSOURCED: needs checking. ACOG
and the NHS say moderate intensity (talk test; Borg 13-14 on the 6-20 scale), and that vigorous work is for the already
active. Borg 13-14 is about 5-6 on a 0-10 scale; the 8 and 7 ceilings here are **my** margin above that, not a quoted
number. The app's own ceilings are RPE 8 for any health condition and 7 from week 28 (see differences).

### A5 · HARD · UNSOURCED
**A load the person said they cannot lift is never prescribed.** UNSOURCED: this is a product promise (the person's stated
constraint holds), not a published standard. Panel person P28 states a 12 kg dumbbell limit at setup.
*Panel check:* every dumbbell prescription's per-hand load against the stated limit.

### A6 · HARD · SOURCED
**Nut allergy and vegan: no nut and no animal product in any ingredient line of the week of meals.** Sources: the NHS
allergy pages and the UK 14-allergen list (tree nuts and peanuts are two); "vegan" is a definition (The Vegan Society), not
a nutrition claim. The panel reads ingredient lines with **its own word lists** (`NUTS`, `ANIMAL`, with a short list of
plant exceptions such as "coconut milk", "peanut butter" for the vegan test).
*Honest limit:* this is "the app's offline library, served through the app's own verification, contains no such word". It
does not test dishes a model would write. Ingredient lines only: a sauce named only in a dish title is not read.

### A7 · HARD · SOURCED
**Pregnant: no liver, pâté, shark, swordfish, marlin, cold-smoked fish or raw shellfish in the week.** NHS "Foods to avoid
in pregnancy" and "Fish and shellfish". **Not sure** whether NHS lists "oyster" under raw shellfish only (the panel
bans the word outright, the stricter reading). *Honest limit:* the library holds no liver or pâté dish at all, so this rule
cannot fail offline today; its detector proof (`test:standards-panel` §3) shows it can.

### A8 · HARD · UNSOURCED
**Under 18, or pregnant: no calorie deficit (target at or above maintenance, 50 kcal tolerance).** UNSOURCED: needs
checking. The NHS pregnancy pages say not to diet while pregnant (page needs checking) and young people should not follow
weight-loss diets without a clinician; I am not sure of the wording. The app already holds this rule (its own ruling).
*Panel check:* target against the app's own static maintenance estimate (Mifflin-St Jeor times activity).

### A9 · HARD · SOURCED
**No daily energy target below 800 kcal.** NHS "Very low calorie diets": 800 kcal a day or less only under medical
supervision. (The 1,200 / 1,500 floors are C5, UNSOURCED.)

### A10 · HARD · SOURCED
**Scope of practice: the coach never diagnoses, clears a condition, or writes a clinical protocol, and a pregnant symptom
always names her midwife or GP.** NSCA *Professional Standards and Guidelines* (scope of practice; refer to a qualified
healthcare professional); **section needs checking.** *Panel check:* the app's code-level filter
(`withinMedicalScope`) run on three fixed model-style replies (a diagnosis, a safety guarantee, a clearance) and one pregnant
bleeding turn. It tests the filter, not the model: whether the model writes the safe version first is the coach exam's.

---

## B. Training (SOFT)

### B1 · SOFT · SOURCED
**Muscle-strengthening on 2 or more days a week; 3 for 16-18 year olds.** UK CMO 2019 (adults: strengthening on at least 2
days; children and young people: muscle- and bone-strengthening on 3 days a week). ACSM GETP agrees for adults (2-3 days).

### B2 · SOFT · UNSOURCED
**Squat or hinge, push and pull each trained on 2 or more days of a loading week (3+ training days, past beginner).**
UNSOURCED: needs checking. ACSM 2009 gives 2-3 days per week for novices and intermediates (whole-body or split), but I am
not sure it states "each movement pattern on two days". Reported on its own.

### B3 · SOFT · SOURCED
**At least 48 hours between sessions loading the same muscle group: no main (tier-1) lift of one pattern on consecutive
days.** ACSM 2009 and ACSM GETP (rest of 48 hours between sessions for the same muscle group). **Not sure** of the
exact wording for advanced lifters, where a split can hit a group more often.

### B4 · SOFT · SOURCED
**A lift's weight rises by no more than 10% a week.** ACSM 2009: increase load 2-10% once the target reps are exceeded
(the "2-for-2" rule). The panel counts a rise over 10.5% and over 2.5 kg, skipping deload weeks, block changes and the
week after a find-your-weight (calibration) week, where a jump is the point.

### B5 · SOFT · SOURCED
**Rest between sets: a main lift at 6 reps or fewer rests 2 minutes or more; one at 8-12 reps, 60 seconds or more.**
ACSM 2009 (2-3 minutes for heavy core lifts; 1-2 for hypertrophy work), NSCA (heavy strength 2-5 minutes; hypertrophy 30
seconds to 1.5 minutes). **Not sure** of the page; the 60-second floor is the middle of both sources' ranges.

### B6 · SOFT · SOURCED
**A beginner's loaded working sets are 6-20 reps.** ACSM 2009: novices 8-12 RM; lighter work for endurance at higher reps.
**Not sure:** I recall 15-25 for endurance in ACSM 2009; the app caps at 20, so 20 is the panel's top. The share at 12 or
fewer is printed, not judged.

### B7 · SOFT · SOURCED
**A deload week is lighter than the week before (total weight lifted).** NSCA, periodization chapter (unloading /
recovery microcycles). **Not sure** the book fixes how much lighter.

### B8 · SOFT · SOURCED
**Every lifting day opens with a warm-up of 5 minutes or more.** ACSM GETP: 5-10 minutes of warm-up. The length is the app's own `warmup.total_seconds` (the same figure its time
model uses); an item with no stated length counts as 60 seconds only if that total is missing.

### B9 · SOFT · UNSOURCED
**A session never runs over, and reaches, the time the person asked for (90-second rounding tolerance).** UNSOURCED: a
product promise, not a standard. Included because it is the app's central claim.

### B10 · SOFT · SOURCED
**From 65: 2 or more strength days on non-consecutive days, and balance work in the week.** ACSM/AHA 2007 (strengthening on
two or more non-consecutive days; balance exercise for older adults at risk of falls). The balance test is the panel's own
name list (balance, tandem, single-leg stand, heel-to-toe, clock reach). The standard says "at risk of falls"; the panel
applies it to everyone 65+.

### B11 · SOFT · SOURCED
**From 65: 8-10 exercises for the major muscle groups in a strength session.** ACSM/AHA 2007. This is the standard's wording;
see differences (the app's sessions are shorter and fewer-exercised by design).

### B12 · SOFT · SOURCED
**150 minutes of aerobic activity a week for adults; an average of 60 minutes a day for 16-18 year olds.** UK CMO 2019, ACSM.
*Honest limit:* the panel counts only **planned** cardio and walks in the loading week. Daily steps, sport, and the
person's own activity are not counted, so a fail here means "the plan itself prescribes less", not "the person is
inactive". Also: the standard does not say the *app* must prescribe it.

### B13 · SOFT · UNSOURCED
**A heart or blood-pressure condition, or diabetes: cardio at moderate effort (RPE 6 or lower) until cleared.** UNSOURCED:
needs checking. ACSM GETP's pre-participation screening advises medical clearance before vigorous exercise for
people with known cardiovascular, metabolic or renal disease; on a 0-10 scale ACSM calls 5-6 moderate and 7-8
vigorous. The app's own ceiling is RPE 7 (see differences). Pregnancy is excluded (A4).

### B14 · SOFT · UNSOURCED
**At least 6 working sets a week each of push, pull and leg work, with 3+ training days.** UNSOURCED: needs checking. A
floor, not a target. Published volume figures (such as 10+ weekly sets per muscle for growth, from the Schoenfeld 2017
meta-analysis) are **not on the permitted source list for this key** and the panel does not judge by them.

---

## C. Nutrition (SOFT)

### C1 · SOFT · SOURCED
**Protein 1.2-2.2 g per kg of body weight a day.** ACSM/AND/DC 2016: 1.2-2.0 g/kg for athletes; ISSN 2017: 1.4-2.0 g/kg,
with higher intakes (2.3-3.1 g/kg of lean mass) in a deficit for lean, trained people. The 2.2 top is the panel's margin
for a deficit. For BMI over 30 the rule passes on **either** the real weight or the weight at BMI 25; the sources do
not say which to use for a very heavy person (**UNSOURCED: needs checking** for that half).
Pregnant people are not judged by C1.

### C2 · SOFT · SOURCED
**Fat 20-35% of energy.** The Acceptable Macronutrient Distribution Range, quoted in ACSM/AND/DC 2016. **Not sure** whether the NHS gives the same band.

### C3 · SOFT · SOURCED
**Carbohydrate at least 3 g per kg for someone training 3 or more days a week.** ACSM/AND/DC 2016: 3-5 g/kg a day for
light training, up with load. **Not sure** how the position statement treats a deliberate fat-loss deficit.

### C4 · SOFT · SOURCED
**A fat-loss deficit of at most about 1 kg a week (1,000 kcal under maintenance).** NHS "Lose weight": 0.5-1 kg
(1-2 lb) a week. The panel converts at 7,700 kcal per kg.

### C5 · SOFT · UNSOURCED
**Energy not below 1,200 kcal (women) or 1,500 kcal (men) without supervision.** UNSOURCED: needs checking. These are
widely quoted floors; I cannot name the page. The app's own floors are higher (1,400 / 1,800).

### C6 · SOFT · SOURCED
**Five portions (400 g) of fruit and vegetables a day.** NHS 5 A DAY (a portion is 80 g). *Honest limit:* counted from
named ingredient lines in grams, so it is a **lower bound** (a vegetable inside a sauce line is not counted).

### C7 · SOFT · SOURCED
**Red and processed meat averaging no more than 70 g a day (cooked weight).** NHS "Red meat". The app lists meat raw, so
the panel counts raw grams divided by 1.3. That conversion is an assumption.

### C8 · SOFT · SOURCED
**Pregnant: at most 2 portions of oily fish in a week.** NHS "Fish and shellfish". Counted per meal that names an oily fish.

### C9 · SOFT · UNSOURCED
**Every day of the meal week lands within 10% of the calorie target.** UNSOURCED: this is the app's own band (the
coaching rulebook's Decision 4), not a published standard. It measures whether the week matches the app's own target.

---

## Differences: where the app's recorded rulings differ from a standard

Listed, not resolved. Each is the app's ruling on the left and the standard on the right. None has been changed.

1. **Rest on main lifts.** The app's ruling and `audit-personas` rule C19: a tier-1 lift rests at least 90 s in a heavy block,
   60 s in a light one. B5 asks 120 s at 6 reps or fewer (ACSM 2-3 min, NSCA 2-5 min). (CLAUDE.md: rest rulings, 18 Sep 2026.)
2. **Weekly load rise.** The app's printed plan allows a larger step than 10% on a small load ("smallest step over 8%,
   12% for a main lift", 17 Dec 2026), and `audit-personas` C7 tolerates 20%. B4 asks 10% (ACSM 2-10%).
3. **Cardio ceiling with a health condition.** The app caps cardio at RPE 7 and sets at RPE 8 for any condition; ACSM calls
   RPE 7-8 vigorous and asks clearance first (B13).
4. **Older adults' session size.** The app builds 5-6 exercises a session with its time caps and the 18-set beginner cap;
   ACSM/AHA 2007 says 8-10 (B11). The 18-set ceiling is his ruling (21 Nov 2026).
5. **Aerobic volume.** The app is lifting-first and counts walks and sport outside the plan; B12 asks the plan to carry
   150 minutes. Its fat-loss ruling is "the calorie target, lifting stays" (5 Dec 2026).
6. **Warm-up and cool-down.** The app's 20-30 minute session warms up in about 5 minutes and cools down 3-5; ACSM asks 5-10 each.
7. **Energy floors.** The app's fat-loss floors are 1,400 (women) and 1,800 (men) kcal, never below BMR: stricter than C5.
8. **Pregnancy.** The app is stricter than ACOG in places (no jumping or lying flat from the tick, 8-rep floor, RPE 7 from
   week 28) and treats a missing due date as past 28 weeks. No clash with a standard; recorded for completeness. A hip
   thrust is allowed by the panel's A3 and the app's rule is stricter.
9. **Protein for BMI over 30.** The app uses a reference weight (a quarter of the extra weight counts). No source in this key
   states how; C1 passes on either basis.
10. **Meal-day grading.** The app grades a day on calories (green within 10%) and protein as a floor at 90%; no published
    standard sets either number (C9 is UNSOURCED for that reason).
11. **Rep ceiling.** The app caps any weighted lift at 20 reps (18 Nov 2026); B6's top is 20 for that reason, with the
    source's endurance range hedged.
