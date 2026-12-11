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

-- ---------------------------------------------------------------------------
-- THE ISSUE GOES WHEN THE REPORT GOES (his ruling 11 Dec 2026, "Same rules"). A report's GitHub copy and its picture
-- are deleted when the report is: with the account (delete_my_account, the inactive-account job, Profile's delete,
-- each by cascade from fitness_profiles) or at a year old (prune_tester_data). One trigger per report table catches
-- every one of those, since a cascade fires row triggers too, so no deleting path can forget it.
--
-- The trigger only queues: report_issue_deletions holds the report's id, which table, and its issue number if the row
-- had one (else the function reads it from the report's marker on the media branch). Nothing about the person. Each
-- night report-email (kind "purge_issues") deletes the issue and rebuilds the media branch without the picture, and a
-- row leaves the queue only when both are done. Only the database and the function's service key can touch it.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS report_issue_deletions (
  id           bigserial PRIMARY KEY,
  report_id    uuid NOT NULL,
  report_table text NOT NULL CHECK (report_table IN ('tester_reports', 'coach_reply_reports')),
  issue_number integer NULL,
  queued_at    timestamptz NOT NULL DEFAULT now(),
  last_error   text NULL
);
ALTER TABLE report_issue_deletions ENABLE ROW LEVEL SECURITY;
-- No policy: row-level security then shows nobody signed in a row, and refuses their writes.

CREATE OR REPLACE FUNCTION public.queue_report_issue_deletion()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
BEGIN
  INSERT INTO report_issue_deletions (report_id, report_table, issue_number)
  VALUES (OLD.id, TG_TABLE_NAME, OLD.github_issue);
  RETURN OLD;
END
$fn$;

REVOKE ALL ON FUNCTION public.queue_report_issue_deletion() FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.queue_report_issue_deletion() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.queue_report_issue_deletion() FROM authenticated';
  END IF;
END
$grants$;

DROP TRIGGER IF EXISTS tester_reports_issue_deletion ON tester_reports;
CREATE TRIGGER tester_reports_issue_deletion
  AFTER DELETE ON tester_reports
  FOR EACH ROW EXECUTE FUNCTION public.queue_report_issue_deletion();

DROP TRIGGER IF EXISTS coach_reply_reports_issue_deletion ON coach_reply_reports;
CREATE TRIGGER coach_reply_reports_issue_deletion
  AFTER DELETE ON coach_reply_reports
  FOR EACH ROW EXECUTE FUNCTION public.queue_report_issue_deletion();

-- Nightly at 03:47 UTC, after the 03:23 prune, only where the scheduler exists (a plain Postgres has none and must
-- still apply this file). The same Vault secrets as the report emails.
DO $block$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_net') THEN
    CREATE EXTENSION IF NOT EXISTS pg_cron;
    CREATE EXTENSION IF NOT EXISTS pg_net;
    EXECUTE $sql$ SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = 'report-issue-purge' $sql$;
    EXECUTE $sql$
      SELECT cron.schedule(
        'report-issue-purge',
        '47 3 * * *',
        $job$
        SELECT net.http_post(
          url := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'project_url') || '/functions/v1/report-email',
          headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'x-report-email-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'report_email_secret')
          ),
          body := '{"kind":"purge_issues"}'::jsonb
        );
        $job$
      )
    $sql$;
  ELSE
    RAISE NOTICE 'pg_cron or pg_net is not available here — the report-issue-purge schedule was NOT created. Expected on a plain Postgres; on Supabase it means deleted reports keep their GitHub issues.';
  END IF;
END
$block$;
