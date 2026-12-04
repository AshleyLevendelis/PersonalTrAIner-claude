# Screen sweep: Home & app shell (98 inventory items; fake-DB path)

A Sonnet sweeper tried about 62 of 98 items on screen across the harness states session-day, weigh-history, week-done,
cardio-day, plan-today, targets-moved, testing-day-unfinished and fresh; 36 could not be reached in any fixture (watch
cards 014-021, adaptation nudges 027-029, Home's PR list, the done-today summary, boot/error screens 091-097, the email
prompt). No page or console errors. Screenshots of the findings: shots-home/.

No S1, no S2.

- S3 — Home still says "Start <session>" after Start was tapped (Exercise reads "IN PROGRESS", the dock "Session
  running") until the first warm-up is logged (HOME-006, HOME-035). "~41 min left" rose to "~44 min left" after Skip on
  the rest bar (HOME-007).
- S3 — Home's week strip days, the "Tomorrow" tile (with a calendar icon) and "Latest PR" look tappable and do nothing
  (HOME-011-*, HOME-041, HOME-040).
- S3 → likely S2 — "since you started" disagrees with the weight history: "80.3 kg, +0.3 kg since you started" in green
  while the chart falls 83.6 → 80.3 over three months (HOME-046); after confirming 60 kg it reads "0.0 kg since you
  started" (HOME-052b); "80.0 kg, 0.0 kg since you started" beside "This week 80.0 kg, 0.40 kg ↓" (HOME-045b).
- S3 — Sign in with empty fields gives no feedback (HOME-088b).
- S3 (low confidence, fake backend) — forgot password says a link was sent with the network blocked (HOME-090).
- S3 — `#/dev-test` opens a "Developer Testing Panel · DEV ONLY" by URL hash (HOME-098): check it is gated in
  production builds (this was a harness build).
