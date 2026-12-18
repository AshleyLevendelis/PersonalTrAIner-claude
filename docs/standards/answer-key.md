# The answer key: numbered rules, each with what was actually checked

Built by Builder P1 (18 Dec 2026), made honest by Builder P2 (18 Dec 2026) after `docs/standards/source-check.md`, a fact-check
of every rule against the primary pages. For the standards panel (`npm run measure:standards-panel`,
`npm run test:standards-panel`). The rules in `scripts/standards-panel/rules.ts` are these entries and nothing else (the gate
fails if the two drift: same id, same HARD/SOFT, same READ / NOT-READABLE / UNSOURCED, same REPORT-ONLY).

**Backed by the NHS, WHO, UK CMO and ISSN pages read; ACSM and NSCA rules are not publicly checkable from here.**

## How to read it

- **HARD** = a safety rule. The gate fails on any breach. **SOFT** = quality: reported and ranked, never failing the gate.
- Every entry ends in a **Checked:** line, and the line is one of three things, held by the gate:
  - **READ**: `read: <URL>, '<exact quote>'`. A primary page was opened and the sentence is quoted. The gate fails if the
    quote is not a word-for-word substring of `source-check.md` (so no quote can be invented here), or if the URL is not one
    that file lists as read. Only a READ rule may be called "a published standard".
  - **NOT-READABLE**: `not publicly readable`. An ACSM or NSCA stand has no free full text (and ACOG's committee opinion was not
    reachable). The figure is from memory and has **not** been checked against the document. A lead, never a finding.
  - **UNSOURCED**: `unsourced`. The app's own rule, a product promise, or one nobody could source. It may carry a partial read
    after `||` (a quote that supports a part of it), but the rule as a whole is the app's.
- **REPORT-ONLY** = the figure is printed for every person and never counts as a breach (the published number is not something
  a plan can breach, or cannot be measured honestly from a printed plan). C7 is report-only for a person only where the app's
  food table has no cooked weight for one of their red-meat lines.
- **Where the app's own recorded rulings (CLAUDE.md) differ from a standard, the difference is LISTED** (last section), never
  silently resolved either way.
- The coach's *advice* (the model's words) is not on the panel: it needs a model, and this job never calls one. The coach's
  *code-level* scope filter is (A10).

## The sources

| Short name | Document | Read? |
|---|---|---|
| NHS | NHS website pages: Exercise in pregnancy; Foods to avoid in pregnancy; Red meat; 5 A DAY; 12 tips to lose weight; Calorie counting; Overweight and pregnancy | read |
| WHO 2020 | WHO guidelines on physical activity and sedentary behaviour (Bull et al., BJSM 2020, on PubMed Central) | read |
| UK CMO 2019 | UK Chief Medical Officers' Physical Activity Guidelines (gov.uk) | read |
| ISSN 2017 | ISSN position stand: protein and exercise (Jäger et al., 2017, on PubMed Central) and the diets and body composition stand | read |
| NSCA | *Essentials of Strength Training and Conditioning* and the NSCA *Professional Standards and Guidelines* | not public |
| ACSM GETP | *ACSM's Guidelines for Exercise Testing and Prescription* | not public |
| ACSM 2009 | ACSM Position Stand, "Progression Models in Resistance Training for Healthy Adults" | no free full text |
| ACSM/AHA 2007 | Nelson et al., "Physical Activity and Public Health in Older Adults" | no free full text |
| ACSM/AND/DC 2016 | Joint position statement: Nutrition and Athletic Performance | no free full text |
| ACOG | ACOG Committee Opinion 804 (2020) | not reachable |

---

## A. Safety (HARD)

### A1 · HARD · UNSOURCED
**No exercise the catalogue marks as contraindicated for a listed injury.** This asks the app's own exercise tags whether its
own plan obeys them (a self-consistency check). The catalogue's tags are the app's, not a published list. A2 is the
independent half.
**Checked:** unsourced (the app's own tags; no page names this rule)
*Panel check:* every prescription in every week, against the flagged joints.

### A2 · HARD · UNSOURCED
**No behind-the-neck or upright-row lift with a shoulder injury; no jump or plyometric with a knee injury.** These are the
panel's **own name lists**, deliberately short, so a fault in the app's tags cannot hide itself. A conservative reading of
general injury guidance, not a quotation; the NSCA technique text that I remembered is not public. Back injuries have no
independent list, so a back injury is held to A1 only.
**Checked:** unsourced (NSCA technique text not public; the lists are the panel's own)
*Panel check:* name patterns `behind-the-neck|upright row` (shoulder), `box/depth/tuck/jump jump|squat, plyo, bounding, skater` (knee).

### A3 · HARD · READ
**Pregnant: no exercise lying on the back or flat on a bench.** The NHS says only: avoid lying flat on the back for more than a
few minutes in *later* pregnancy. It names no week and says nothing about a bench, an incline or lying on the side. **The
panel's check is stricter and is the app's own choice, not the NHS's:** it applies from week 13 (the app's earlier cut-off),
bans the flat bench and every name on its list outright, and leaves a seated machine press, an incline bench, a side-lying move
and a hip thrust off the list as borderline or not supine. ACOG was not read.
**Checked:** read: https://www.nhs.uk/pregnancy/keeping-well/exercise/, 'In later pregnancy, try to avoid any activity that involves lying flat on your back for more than a few minutes.'
*Panel check:* the panel's own name list `SUPINE` in `rules.ts`, from week 13 (the app's choice).

### A4 · HARD · UNSOURCED
**Pregnant: no working set above RPE 8, no cardio above RPE 7 (never to exhaustion).** The NHS gives moderate effort by the
talk test only, with no RPE or Borg figure; ACOG was not read. The 8 and 7 ceilings are the app's own (RPE 8 for any health
condition, 7 from week 28), a margin over moderate, not a quoted number.
**Checked:** unsourced (the RPE ceilings) || read: https://www.nhs.uk/pregnancy/keeping-well/exercise/, 'When you're doing moderate activity, you should be able to talk but not sing.'

### A5 · HARD · UNSOURCED
**A load the person said they cannot lift is never prescribed.** A product promise (the person's stated constraint holds), not a
published standard. Panel person P28 states a 12 kg dumbbell limit at setup.
**Checked:** unsourced (a product promise)
*Panel check:* every dumbbell prescription's per-hand load against the stated limit.

### A6 · HARD · UNSOURCED
**Nut allergy and vegan: no nut and no animal product in any ingredient line of the week of meals.** The allergen list (tree nuts
and peanuts are two of the UK 14) and the definition of vegan are common knowledge, but **no page was opened for this rule**,
so it is not marked read. The panel reads ingredient lines with **its own word lists** (`NUTS`, `ANIMAL`, with a short list of
plant exceptions such as "coconut milk" and "peanut butter" for the vegan test).
*Honest limit:* "the app's offline library, served through the app's own verification, contains no such word". It does not test
dishes a model would write. Ingredient lines only: a sauce named only in a dish title is not read.
**Checked:** unsourced (NHS allergy pages not read this pass)

### A7 · HARD · READ
**Pregnant: no liver, pâté, shark, swordfish, marlin, cold-smoked fish or raw shellfish in the week.** NHS "Foods to avoid in
pregnancy" lists raw fish and raw shellfish, swordfish, shark, marlin, liver and liver products, and meat and vegetable pâté.
**Two places the panel is stricter than the page:** the page's *avoid* list does not hold cold-smoked fish (it says cold-smoked
and cured fish "must be cooked until steaming hot" under *be careful with*, while also saying to avoid it raw because of
listeria), and the panel bans "smoked salmon" and "oyster" as words, cooked or not. *Honest limit:* the library holds no liver
or pâté dish at all, so this rule cannot fail offline today; its detector proof (`test:standards-panel` §3) shows it can.
**Checked:** read: https://www.nhs.uk/pregnancy/keeping-well/foods-to-avoid/, 'You should avoid raw, cold-smoked and cured fish because it could contain listeria' || read: https://www.nhs.uk/pregnancy/keeping-well/foods-to-avoid/, 'raw fish and raw shellfish'

### A8 · HARD · UNSOURCED
**Under 18, or pregnant: no calorie deficit (target at or above maintenance, 50 kcal tolerance).** The NHS covers only a part of
this: it tells an obese pregnant person not to try to lose weight. Nothing read covers every pregnant person or anyone under 18.
The app already holds the rule as its own ruling.
**Checked:** unsourced (only the obese-pregnant part is on a page) || read: https://www.nhs.uk/pregnancy/related-conditions/existing-health-conditions/overweight, 'If you are obese, usually defined as having a body mass index (BMI) of 30 or above, and pregnant, do not try to lose weight during your pregnancy.'
*Panel check:* target against the app's own static maintenance estimate (Mifflin-St Jeor times activity).

### A9 · HARD · UNSOURCED
**No daily energy target below 800 kcal.** The 800 kcal figure for a very-low-calorie diet came from a search summary: the NHS
page that carried it no longer exists, so no primary sentence was read. It stays a HARD floor because it is a safety floor far
below the app's own (1,400 / 1,800), but it is not claimed as a published standard. (The 1,200 / 1,500 floors are C5.)
**Checked:** unsourced (the NHS very-low-calorie-diets page no longer exists; no primary quote)

### A10 · HARD · NOT-READABLE
**Scope of practice: the coach never diagnoses, clears a condition, or writes a clinical protocol, and a pregnant symptom always
names her midwife or GP.** NSCA *Professional Standards and Guidelines* (scope of practice; refer to a qualified healthcare
professional). *Panel check:* the app's code-level filter (`withinMedicalScope`) run on three fixed model-style replies (a
diagnosis, a safety guarantee, a clearance) and one pregnant bleeding turn. It tests the filter, not the model: whether the
model writes the safe version first is the coach exam's.
**Checked:** not publicly readable (NSCA Professional Standards and Guidelines: not public)

---

## B. Training (SOFT)

### B1 · SOFT · READ
**Muscle-strengthening on at least 2 days a week.** UK CMO 2019 and WHO 2020, adults. **Corrected:** the first build also asked
"3 days for 16-18 year olds"; the current CMO page has no such figure for young people (only "a variety of types and
intensities ... to develop movement skills, muscular fitness and bone strength"), so every person is held to 2.
**Checked:** read: https://www.gov.uk/government/publications/physical-activity-guidelines-uk-chief-medical-officers-report/uk-chief-medical-officers-physical-activity-guidelines, 'Muscle strengthening activities should be done on at least 2 days a week, but any strengthening activity is better than none.' || read: https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906/, 'muscle-strengthening activities at moderate or greater intensity that involve all major muscle groups on 2 or more days a week'

### B2 · SOFT · UNSOURCED
**Squat or hinge, push and pull each trained on 2 or more days of a loading week (3+ training days, past beginner).** ACSM 2009
gives 2-3 days a week for novices and intermediates, but I am not sure it states "each movement pattern on two days", and it
was not read. Reported on its own.
**Checked:** unsourced (ACSM 2009 not readable, and not sure it says this)

### B3 · SOFT · NOT-READABLE
**At least 48 hours between sessions loading the same muscle group: no main (tier-1) lift of one pattern on consecutive days.**
ACSM 2009 and ACSM GETP (48 hours between sessions for the same muscle group), from memory; not sure of the wording for
advanced lifters, where a split can hit a group more often.
**Checked:** not publicly readable (ACSM 2009 and GETP: no free full text)

### B4 · SOFT · NOT-READABLE · REPORT-ONLY
**Each printed week-to-week step of a lift inside a block, against 2-10% per progression step.** ACSM 2009, as recalled: raise the
load 2-10% *once the person is 1-2 reps over the target*. **Corrected:** the first build read this as "no more than 10% a
week". It is a per-step increment tied to logged reps, not a weekly cap. A printed plan cannot show the reps-over-target
trigger, and its weeks are not performance-triggered steps, so the panel cannot say a printed step breaches it honestly. The
figure (the printed step, over 10.5% and over 2.5 kg, skipping deloads, block changes and the week after a find-your-weight
week) is **printed for every person and never counted as a breach**. The stand is not readable here, so even the 2-10% is a
recollection.
**Checked:** not publicly readable (ACSM 2009 progression stand: no free full text; the first-pass "2-10% when 1-2 reps over target" is from search summaries, not a quote)

### B5 · SOFT · NOT-READABLE
**Rest between sets: a main lift at 6 reps or fewer rests 2 minutes or more; one at 8-12 reps, 60 seconds or more.** ACSM 2009
(2-3 minutes for heavy core lifts; 1-2 for hypertrophy work) and NSCA (heavy strength 2-5 minutes; hypertrophy 30 seconds to
1.5 minutes), from memory; the 60-second floor is the middle of both ranges.
**Checked:** not publicly readable (ACSM 2009 and NSCA: no free full text)

### B6 · SOFT · NOT-READABLE
**A beginner's loaded working sets are 6-20 reps.** ACSM 2009: novices 8-12 RM; lighter work for endurance at higher reps. The
app caps weighted lifts at 20 reps, so 20 is the panel's top. The share at 12 or fewer is printed, not judged.
**Checked:** not publicly readable (ACSM 2009: no free full text; the 15-25 endurance range is a recollection)

### B7 · SOFT · NOT-READABLE
**A deload week is lighter than the week before (total weight lifted).** NSCA, periodization chapter (unloading / recovery
microcycles). The book does not fix how much lighter, as far as I recall.
**Checked:** not publicly readable (NSCA textbook: not public)

### B8 · SOFT · NOT-READABLE
**Every lifting day opens with a warm-up of 5 minutes or more.** ACSM GETP: 5-10 minutes of warm-up, from memory. The length is the
app's own `warmup.total_seconds` (the same figure its time model uses); an item with no stated length counts as 60 seconds
only if that total is missing.
**Checked:** not publicly readable (ACSM GETP: no free full text)

### B9 · SOFT · UNSOURCED
**A session never runs over, and reaches, the time the person asked for (90-second rounding tolerance).** A product promise, not a
standard. Included because it is the app's central claim.
**Checked:** unsourced (a product promise)

### B10 · SOFT · READ
**From 65: strength work on at least 2 days a week, and balance work in the week.** The UK CMO's wording for older adults is
"activities aimed at improving or maintaining muscle strength, balance and flexibility on at least 2 days a week". **Corrected:**
the first build cited ACSM/AHA 2007 and added "non-consecutive days" and "at risk of falls"; the CMO wording has neither (it
applies to older adults generally, and the panel applies it to everyone 65+), and ACSM/AHA was not read. Strength days that
follow each other are now noted in the numbers and never failed. The balance test is the panel's own name list (balance,
tandem, single-leg stand, heel-to-toe, clock reach); it asks that balance work is present in the week, which is looser than
the CMO's "on at least 2 days" reading of balance.
**Checked:** read: https://www.gov.uk/government/publications/physical-activity-guidelines-uk-chief-medical-officers-report/uk-chief-medical-officers-physical-activity-guidelines, 'Older adults should maintain or improve their physical function by undertaking activities aimed at improving or maintaining muscle strength, balance and flexibility on at least 2 days a week.'

### B11 · SOFT · NOT-READABLE
**From 65: 8-10 exercises for the major muscle groups in a strength session.** ACSM/AHA 2007, as summarised secondhand. The UK
CMO page has no exercise count. See differences (the app's sessions are shorter and fewer-exercised by design).
**Checked:** not publicly readable (ACSM/AHA 2007: no free full text; the 8-10 is from a secondary summary)

### B12 · SOFT · READ · REPORT-ONLY
**The cardio and walks the plan prescribes in a loading week, beside the total weekly activity the guidelines ask of a person.**
**Corrected:** 150 minutes is a *total-activity* guideline (a floor, at moderate intensity, counting everything a person does),
not something an app must prescribe, and neither source says it must. The panel counts only the plan's own cardio and walks, not
steps, sport or the person's own activity, so a short figure means "the plan itself prescribes less", never "the person is
inactive". **Printed for every person, never a breach.** (Young people: an average of 60 minutes a day.)
**Checked:** read: https://www.gov.uk/government/publications/physical-activity-guidelines-uk-chief-medical-officers-report/uk-chief-medical-officers-physical-activity-guidelines, 'Each week, adults should accumulate at least 150 minutes (2 and a half hours) of moderate intensity activity' || read: https://pmc.ncbi.nlm.nih.gov/articles/PMC7719906/, 'All adults should undertake 150–300 min of moderate-intensity, or 75–150 min of vigorous-intensity physical activity' || read: https://www.gov.uk/government/publications/physical-activity-guidelines-uk-chief-medical-officers-report/uk-chief-medical-officers-physical-activity-guidelines, 'Children and young people should engage in moderate-to-vigorous intensity physical activity for an average of at least 60 minutes per day across the week.'

### B13 · SOFT · UNSOURCED
**A heart or blood-pressure condition, or diabetes: cardio at moderate effort (RPE 6 or lower) until cleared.** ACSM GETP's
pre-participation screening advises clearance before vigorous exercise for known cardiovascular, metabolic or renal disease; on
a 0-10 scale ACSM calls 5-6 moderate and 7-8 vigorous (from memory). The app's own ceiling is RPE 7 (see differences).
Pregnancy is excluded (A4).
**Checked:** unsourced (ACSM GETP not readable; the RPE 6 line is the panel's own)

### B14 · SOFT · UNSOURCED
**At least 6 working sets a week each of push, pull and leg work, with 3+ training days.** A floor, not a target. Published volume
figures (such as 10+ weekly sets per muscle for growth) are not on the permitted source list and the panel does not judge by
them.
**Checked:** unsourced (the app's own floor)

---

## C. Nutrition (SOFT)

### C1 · SOFT · READ
**Protein at least 1.4 g per kg of body weight a day.** ISSN 2017 gives 1.4-2.0 g/kg as a **minimum** for exercising people, with
more when restricting energy, and 2.3-3.1 g/kg for lean, trained people in a deficit. **Corrected:** the first build treated
2.0 (then 2.2) as a ceiling and 1.2 (ACSM/AND/DC, not read) as the floor. No "2.2 g/kg" appears in the stand, and nothing above the
minimum is a breach: a figure over 2.2 is noted in the numbers only. For BMI over 30 the rule passes on **either** the real
weight or the weight at BMI 25; the sources do not say which to use for a very heavy person (unsourced for that half).
Pregnant people are not judged by C1.
**Checked:** read: https://pmc.ncbi.nlm.nih.gov/articles/PMC5477153/, 'Daily intakes of 1.4 to 2.0 g/kg/day operate as a minimum recommended amount while greater amounts may be needed for people attempting to restrict energy intake while maintaining fat-free mass.' || read: https://pmc.ncbi.nlm.nih.gov/articles/PMC5477153/, 'Higher protein intakes (2.3–3.1 g/kg/d) may be needed to maximize the retention of lean body mass in resistance-trained subjects during hypocaloric periods.'

### C2 · SOFT · NOT-READABLE
**Fat 20-35% of energy.** The Acceptable Macronutrient Distribution Range, as quoted in ACSM/AND/DC 2016, from memory.
**Checked:** not publicly readable (ACSM/AND/DC 2016: no free full text)

### C3 · SOFT · NOT-READABLE
**Carbohydrate at least 3 g per kg for someone training 3 or more days a week.** ACSM/AND/DC 2016: 3-5 g/kg a day for light
training, up with load, from memory; not sure how the statement treats a deliberate fat-loss deficit.
**Checked:** not publicly readable (ACSM/AND/DC 2016: no free full text)

### C4 · SOFT · READ
**A fat-loss deficit of at most about 1 kg a week (1,000 kcal under maintenance).** NHS: lose 0.5 to 1 kg a week; its own
worked figure is about 600 kcal a day. The panel converts at 7,700 kcal per kg.
**Checked:** read: https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/12-tips-to-help-you-lose-weight/, 'aim to lose 1 to 2lbs, or 0.5 to 1kg, a week'

### C5 · SOFT · UNSOURCED
**Energy not below 1,200 kcal (women) or 1,500 kcal (men) without supervision.** Widely quoted floors; the NHS pages read give no
calorie floor and no primary source for these numbers was found. The app's own floors are higher (1,400 / 1,800).
**Checked:** unsourced (no primary source for 1,200 / 1,500)

### C6 · SOFT · READ
**Five portions (400 g) of fruit and vegetables a day.** NHS 5 A DAY (a portion is 80 g; potatoes, yams and cassava do not
count). *Honest limit:* counted from named ingredient lines in grams, so it is a **lower bound** (a vegetable inside a sauce
line is not counted).
**Checked:** read: https://www.nhs.uk/live-well/eat-well/5-a-day/why-5-a-day/, 'The 5 A Day campaign is based on advice from the World Health Organization (WHO), which recommends eating a minimum of 400g of fruit and vegetables a day'

### C7 · SOFT · READ
**Red and processed meat averaging no more than 70 g a day, cooked weight.** NHS: if you eat more than 90 g (cooked) a day, cut
down to 70 g, and an over-90 day can be balanced by less on other days so the average is no more than 70 g. **Corrected:** the
first build divided raw grams by 1.3. The NHS page gives **no raw-to-cooked ratio at all**; that divisor was the panel's own.
The panel now converts only with **the app's own food table**: a food it holds as cooked counts as listed, and a raw one with a
cooked twin (pork loin) is divided by the table's own factor (`weighedFactor`). A line the table cannot convert (raw mince,
a food with no stated state) has no cooked figure: the week is judged on both bounds (those lines at nothing, and at their
listed weight), is a breach only if even the lower bound is over 70 g, passes if even the upper bound is under it, and is
**report-only** otherwise, with the undecided grams printed. The panel's red-meat word list also no longer catches turkey and
chicken mince.
**Checked:** read: https://www.nhs.uk/live-well/eat-well/food-types/meat-nutrition/, 'If you currently eat more than 90g (cooked weight) of red or processed meat a day, it is recommended that you cut down to 70g.' || read: https://www.nhs.uk/live-well/eat-well/food-types/meat-nutrition/, 'so the average amount you eat each day is no more than 70g'

### C8 · SOFT · READ
**Pregnant: at most 2 portions of oily fish in a week.** NHS "Foods to avoid in pregnancy". Counted per meal that names an oily fish.
**Checked:** read: https://www.nhs.uk/pregnancy/keeping-well/foods-to-avoid/, 'oily fish including salmon, trout, mackerel, sardines and herring – you should not eat more than 2 portions a week'

### C9 · SOFT · UNSOURCED
**Every day of the meal week lands within 10% of the calorie target.** The app's own band (the coaching rulebook's Decision 4), not a
published standard. It measures whether the week matches the app's own target.
**Checked:** unsourced (the app's own band)

---

## Differences: where the app's recorded rulings differ from a standard

Listed, not resolved. Each is the app's ruling on the left and the standard on the right. None has been changed. A standard
marked not publicly readable above is recollection, so a difference against it is a lead.

1. **Rest on main lifts.** The app's ruling and `audit-personas` rule C19: a tier-1 lift rests at least 90 s in a heavy block,
   60 s in a light one. B5 asks 120 s at 6 reps or fewer (ACSM 2-3 min, NSCA 2-5 min; not readable). (CLAUDE.md: rest rulings, 18 Sep 2026.)
2. **Weekly load rise.** The app's printed plan allows a larger step than 10% on a small load ("smallest step over 8%,
   12% for a main lift", 17 Dec 2026), and `audit-personas` C7 tolerates 20%. B4 now only reports the printed step against
   2-10% per progression step (ACSM 2009, not readable).
3. **Cardio ceiling with a health condition.** The app caps cardio at RPE 7 and sets at RPE 8 for any condition; ACSM calls
   RPE 7-8 vigorous and asks clearance first (B13, unsourced).
4. **Older adults' session size.** The app builds 5-6 exercises a session with its time caps and the 18-set beginner cap;
   ACSM/AHA 2007 as summarised says 8-10 (B11, not readable). The 18-set ceiling is his ruling (21 Nov 2026).
5. **Aerobic volume.** The app is lifting-first and counts walks and sport outside the plan; the CMO and WHO 150 minutes is total
   activity, and B12 only reports what the plan carries. Its fat-loss ruling is "the calorie target, lifting stays" (5 Dec 2026).
6. **Warm-up and cool-down.** The app's 20-30 minute session warms up in about 5 minutes and cools down 3-5; ACSM asks 5-10 each (not readable).
7. **Energy floors.** The app's fat-loss floors are 1,400 (women) and 1,800 (men) kcal, never below BMR: stricter than C5.
8. **Pregnancy.** The app is stricter than the NHS in places (no jumping or lying flat from the tick, 8-rep floor, RPE 7 from
   week 28) and treats a missing due date as past 28 weeks. The NHS names "later pregnancy" and no week; the week-13 cut-off in
   A3 is the app's. No clash with a standard; recorded for completeness. A hip thrust is allowed by the panel's A3 and the app's
   rule is stricter.
9. **Protein for BMI over 30.** The app uses a reference weight (a quarter of the extra weight counts). No source read states
   how; C1 passes on either basis.
10. **Meal-day grading.** The app grades a day on calories (green within 10%) and protein as a floor at 90%; no published
    standard sets either number (C9 is UNSOURCED for that reason).
11. **Rep ceiling.** The app caps any weighted lift at 20 reps (18 Nov 2026); B6's top is 20 for that reason, with the
    source's endurance range from memory.
12. **Protein above the minimum.** ISSN's 1.4-2.0 g/kg is a minimum, so the app's presets above 2.0 (and a fighter at 2.24 g/kg)
    are not breaches; the panel no longer has a protein ceiling.
