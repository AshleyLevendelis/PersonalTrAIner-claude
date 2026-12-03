# Store listing and privacy forms: DRAFT (20 Nov 2026)

Everything here is a draft for Ashley to approve before it is pasted into the Play Console and App Store Connect.
Each answer describes what the app does today; when the app changes, these change with it.

## Names and short text

| Field | Limit | Draft |
|---|---|---|
| App name (both stores) | 30 | Personal TrAIner |
| Apple subtitle | 30 | AI coach for training & meals |
| Google short description | 80 | Your training plan, your meals, and a coach that knows both. |
| Apple keywords | 100, commas | workout,gym,meal plan,macros,personal trainer,strength,coach,nutrition,fitness,calories |
| Category | | Health & Fitness |

## Full description (both stores; Google allows 4,000 characters, Apple 4,000)

Personal TrAIner builds your training plan and your meals around you, and gives you a coach you can text.

YOUR TRAINING PLAN
- Built from your goal, experience, equipment, injuries, the days you have and how long you can train.
- Blocks, phases and lighter weeks, with a weight for every lift and rest that suits the exercise.
- Log your sets in the gym, even with no signal. The weights move up as you get stronger.
- Swap, move, add or remove any exercise, and the plan keeps its balance.

YOUR MEALS
- Meals sized to your calories and protein, from real foods, with a shopping list.
- Your likes, dislikes, diet and allergies are taken into account.
- Swap a meal, eat out, log what you ate, and the rest of the day adjusts.

YOUR COACH
- Ask anything about training or food, any time, and get an answer about YOUR plan.
- Ask the coach to change things, and it shows you the change before anything happens.

TOOLS
- Round timer for Tabata, EMOM and intervals, a countdown timer, a stopwatch and a plate calculator.
- Steps from Apple Health or Health Connect, if you allow it.

Personal TrAIner gives general fitness and nutrition guidance. It does not diagnose or treat anything. For pain, an
injury, a medical condition or pregnancy, talk to a doctor, physio or midwife.

## Google Play pictures (made 20 Nov 2026)

In `docs/store/play/`, made by `node scripts/make-store-assets.cjs` (after building the test pages):
`icon-512.png` (store icon), `feature-graphic.png` (1024 x 500 banner), `screenshot-1..5.png` (1080 x 1920: Home,
Exercise, the coach, Nutrition, Tools). The screens are the app's own, showing the test pages' made-up "Sam".

## Apple: App Privacy ("nutrition labels")

Data used to track you: **none**. Every item below is **linked to the user** and used for **App Functionality** only
(no advertising, no analytics sold or shared).

| Apple category | What the app keeps |
|---|---|
| Health & Fitness: Health | weight, height, injuries and conditions told to the app, allergies, pregnancy tick |
| Health & Fitness: Fitness | workouts and sets logged, steps (from Apple Health if allowed), meals and water |
| Contact Info: Email Address | only if saved on Profile (Account) |
| User Content: Other User Content | messages to the coach |
| Identifiers: User ID | the account's own id |

Photos sent to the coach are read once and not stored, so they are not "collected" in Apple's sense; say so in the
review notes.

## Google: Data safety form (re-derived from the code, 1 Dec 2026, Builder B1; was "steps only")

Each line names where the app reads or stores it, so the answer can be re-checked when the code changes.

- Does the app collect or share user data? **Yes, collects. Does not share** (Google's Gemini writes the coach's
  replies and Resend sends report emails, both as service providers acting for us, which the form does not count as
  sharing).
- Encrypted in transit: **Yes**. Can users ask for data to be deleted: **Yes**: in the app (Profile > Your data >
  Delete everything, which deletes the account and its sign-in once migration 20261201120000 is applied,
  `src/lib/user-data.ts` `deleteMyAccount`) and a web link (the privacy page's deletion section, wording with Ashley).
- Data types collected, all for **app functionality**; optional ones marked:
  - **Personal info: Email address** (optional; Profile > Account, Supabase auth).
  - **Health and fitness: Health info**: weight, height, date of birth, injuries and health conditions told to the app,
    allergies, the pregnancy tick and due date (`fitness_profiles`, `daily_metrics`).
  - **Health and fitness: Fitness info**: logged sets, workouts, cardio, meals and water (`exercise_set_logs`,
    `workout_sessions`, `cardio_logs`, `meal_events`, `water_logs`); **steps** (optional, `daily_steps`,
    `src/lib/health-steps.ts`); **heart rate**: each session's average and highest, from the watch or a strap
    (optional, stored on the session/cardio row, `health-steps.ts` readSamples heartRate, `heart-strap.ts`);
    **resting heart rate** (optional, `daily_resting_heart_rate`, `health-heart.ts`); **distance and active calories**
    of a recorded walk or run, and a watch workout's calories (optional, on the cardio or session row);
    **workouts the watch recorded** (optional, read to offer logging, `health-steps.ts` queryWorkouts; kept only when he
    taps Log); **sleep** (optional, read on the phone each time and NOT stored, `health-sleep.ts`; a short summary goes
    with a message he sends the coach).
  - **Location: Precise location** (optional): a walk, jog or run's route from the watch's GPS, kept with that walk,
    his alone, deletable (`workout_routes`, `src/lib/workout-routes.ts`; `android/wear` ACCESS_FINE_LOCATION).
  - **Messages: Other in-app messages**: the coach chat (`chat_messages`).
  - **Photos**: a photo sent to the coach is read once to answer and not stored (say so in the review notes; Google may
    not count it as collected).
  - **App activity: App interactions** and **App info and performance: Crash logs, Diagnostics** (optional, only for a
    tester who switches on Profile > Help test the app: screens, taps, typing except passwords, emails and marked boxes,
    errors; kept 90 days, reports 1 year; `tester_events`, `tester_reports`, `src/lib/tester-log.ts`).
  - **App activity: Other user-generated content**: a coach reply he reports, and bug reports with an optional picture of
    the screen (`coach_reply_reports`, `tester_reports`).
  - **Device or other IDs**: the phone's notification token, to send the coach's messages (optional, only when
    notifications are switched on; `push_subscriptions`, `src/lib/native-push.ts`).
- **AI-generated content** (Google's policy): the coach's replies are written by AI. Each one has a flag that reports
  it from inside the app (reason + optional note, kept for review and emailed to the developer through Resend, an
  email service acting on our behalf). Say so in the Play Console's content questions.

## Google: Health Connect declaration (re-derived 1 Dec 2026; the phone manifest declares exactly these reads)

Every read is asked only when he switches its feature on in Profile (`src/lib/health-steps.ts` requestAuthorization),
never at open; every write permission and every other type is removed in `android/app/src/main/AndroidManifest.xml`.

| Permission | What it is for | Where |
|---|---|---|
| READ_STEPS | Today's steps on Home; steps during a recorded walk or run | `health-steps.ts` queryAggregated steps |
| READ_DISTANCE | The distance of a recorded walk or run, and of a watch workout | queryAggregated distance |
| READ_ACTIVE_CALORIES_BURNED | Calories of a recorded walk or run, and of a watch workout (never changes the food target) | queryAggregated calories |
| READ_HEART_RATE | Each session's average and highest heart rate; time in heart rate zones | readSamples heartRate |
| READ_RESTING_HEART_RATE | Resting heart rate against his usual, on Progress and for the coach | readSamples restingHeartRate |
| READ_EXERCISE | Workouts the watch recorded, offered for one-tap logging | queryWorkouts |
| READ_SLEEP | Last night against his usual, on Home and for the coach (not stored) | readSamples sleep |

- Privacy policy link: https://personal-tr-a-iner-claude-yco8.vercel.app/privacy.html

## Apple: notes for the reviewer

"No sign-in is needed: the app creates an account on first open. Answer the setup questions (about two minutes) to
reach the plan. To see Apple Health: Profile > Personal TrAIner & app > Steps from your phone. The coach is on the
middle tab. Photos sent to the coach are read once to answer and are not stored."

## Open for Ashley

0. DECIDED 23 Nov 2026: the app ID is `uk.co.personaltrainerapp` (his choice, once he owned personaltrainerapp.co.uk;
   it replaces his 20 Nov `app.personaltrainer.coach`, before any upload). Permanent after the first upload.

1. DECIDED 20 Nov 2026: the public contact email is ashleylevendelis@gmail.com (his choice; on the privacy page and both listings).
2. **Apple's rule on AI (guideline 5.1.2)**: an app must say clearly when personal data is sent to a third-party AI and
   get the person's permission first. The coach sends your plan, logs and profile to Google's Gemini to write each
   reply. The privacy page says so, but the app never asks. Before the App Store submission the app needs a one-time
   "the coach uses Google's Gemini; this is what it sees" screen with an OK, before the first chat. Wording is his.
3. Screenshots: the cloud session can make them from the app at each store's sizes once the wording above is settled.
