-- ---------------------------------------------------------------------------
-- EVERY TESTER REPORT ALSO BECOMES A GITHUB ISSUE (his ruling 11 Dec 2026, "Auto to GitHub").
--
-- report-email files one issue per report (_shared/report-issue.ts) and writes its number here, so a report is never
-- filed twice and the backfill (scripts/backfill-report-issues.ts) knows which are still to file. Nullable, no
-- default: every report saved before this runs reads as "not filed yet".
--
-- Only the function writes it, with the service key: the tables are append-only for their owners (no UPDATE policy),
-- and that stays so. Every read is select('*') and the function's write tolerates the column being missing, so
-- nothing breaks before this is applied; until then the marker file on the media branch is what stops a duplicate.
-- ---------------------------------------------------------------------------
ALTER TABLE tester_reports ADD COLUMN IF NOT EXISTS github_issue integer NULL;
ALTER TABLE coach_reply_reports ADD COLUMN IF NOT EXISTS github_issue integer NULL;
