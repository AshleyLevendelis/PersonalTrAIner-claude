# Tester reports as GitHub issues: switching it on (11 Dec 2026)

Ashley's ruling, 11 Dec 2026, "Auto to GitHub". Paste the block below into the local Claude Code session. The token and
the service key are typed by Ashley in his own terminal, never pasted into a chat.

```
GOAL: switch on "every tester report also becomes a GitHub issue" (Ashley's ruling 11 Dec 2026). Today tester reports
(the bug button, "Report a problem" on an exercise, the meal flag, a reported coach reply) are saved and emailed to an
inbox the build sessions cannot read, so none reach the people fixing them. The code is on branch
claude/builder-r1-report-issues: supabase/functions/_shared/report-issue.ts (the rules), report-email/index.ts (wiring),
migration supabase/migrations/20261211120000_report_github_issue.sql (a nullable github_issue column on tester_reports
and coach_reply_reports), scripts/backfill-report-issues.ts (one-off, for reports already saved). Nothing works until
all four steps below are done. Do NOT run anything that prints a secret's value.

0. git fetch origin && git checkout claude/builder-r1-report-issues && git pull. (If it is merged to main by now, use
   main.) Run: npm run test:report-issue   -> must end "53 checks ran." and the "Every report becomes one GitHub
   issue" line. Stop and tell Ashley if not.

1. THE TOKEN (Ashley does this in his browser; you just tell him the clicks):
   github.com -> his picture (top right) -> Settings -> Developer settings (bottom of the left list) -> Personal access
   tokens -> Fine-grained tokens -> Generate new token.
     Token name: personal-trainer-reports     Expiration: 1 year (put a reminder in the calendar)
     Resource owner: AshleyLevendelis
     Repository access: Only select repositories -> PersonalTrAIner-claude
     Repository permissions: Contents = Read and write; Issues = Read and write (Metadata read-only is added for you)
   Generate token, copy it. It is shown once.
   The token DELIBERATELY has no Administration permission. GitHub only lets an admin delete an issue, so when a
   report is deleted (its account deleted, or a year old) the nightly purge will close the issue and blank its title,
   body and labels instead of deleting it, and keep it queued; its picture IS taken out of the media branch. That is
   expected and acceptable: nothing of the report survives on the issue.

2. THE TWO SECRETS ON PRODUCTION. Ashley types this in HIS OWN terminal (you cannot, and must not see the token):
     npx supabase secrets set GITHUB_REPORTS_TOKEN=<the token> GITHUB_REPORTS_REPO=AshleyLevendelis/PersonalTrAIner-claude --project-ref sdkhuczcfnqqimdgfiks
   VERIFY (you may run this, it prints names only):
     npx supabase secrets list --project-ref sdkhuczcfnqqimdgfiks
   -> both GITHUB_REPORTS_TOKEN and GITHUB_REPORTS_REPO are listed. REPORT_EMAIL_SECRET must also be listed (the
   database uses it to call the function); if it is missing, stop and tell Ashley: no report reaches the function.

3. THE MIGRATION, then THE DEPLOY. Both need Ashley to type the confirm phrase, so ask him to run, in his terminal:
     npm run db:push-both                         (types the phrase; applies 20261211120000 to TEST then PRODUCTION)
     npm run deploy:functions:prod -- report-email   (types yes-production)
   VERIFY: npm run test:schema-parity -> both projects list the same migrations, 20261211120000 included. The deploy
   output must name report-email and the production ref sdkhuczcfnqqimdgfiks.
   Then ask Ashley to run in the Supabase dashboard's SQL editor (PRODUCTION): select jobname from cron.job;
   -> report-issue-purge is listed (the nightly deletion of a deleted report's issue and picture).

4. THE LIVE CHECK. Ashley opens the app on his phone (Profile -> App -> Help test the app must be ON), taps the bug
   button, writes "GitHub issue test", leaves the picture ticked, sends.
   VERIFY within a minute: gh api "repos/AshleyLevendelis/PersonalTrAIner-claude/issues?labels=tester-report&state=all" --jq '.[0] | {number,title}'
   -> an issue titled "Bug · <screen> · GitHub issue test", labels tester-report and report:bug, with a picture.
   If nothing appears: Supabase dashboard -> Edge Functions -> report-email -> Logs; the line "report-email: ..."
   says why ("issue skipped (not set up)" = secrets missing; "issue failed (GitHub said 401/403 ...)" = token
   permissions). Report that line to Ashley. Close the test issue afterwards.

5. THE BACKFILL (reports saved before today). Needs the PRODUCTION service key: Supabase dashboard -> project
   sdkhuczcfnqqimdgfiks -> Project Settings -> API Keys -> service_role (secret). Ashley runs these in HIS terminal,
   the key and token typed by him, never put in a file:
     export SUPABASE_URL=https://sdkhuczcfnqqimdgfiks.supabase.co
     export SUPABASE_SERVICE_ROLE_KEY=<service key>
     npm run backfill:report-issues                       (DRY RUN: prints each issue it would file; writes nothing)
   Read the list with him. Then:
     export GITHUB_REPORTS_TOKEN=<the token>  GITHUB_REPORTS_REPO=AshleyLevendelis/PersonalTrAIner-claude
     npm run backfill:report-issues -- --file --write-back
   --file files the issues (oldest first); --write-back also writes each issue number onto its report row, the ONLY
   database write it makes. Running it twice files nothing new. It ends "Filed N, already filed or skipped M, failed
   0." Then close the terminal (the exports go with it).

DONE means: the live test report became an issue with its picture, the backfill printed failed 0, and
`gh api "repos/AshleyLevendelis/PersonalTrAIner-claude/issues?labels=tester-report&state=all&per_page=100" --jq length`
equals the number of reports. Tell Ashley the count.
```
