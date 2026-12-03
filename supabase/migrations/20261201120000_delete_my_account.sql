-- ---------------------------------------------------------------------------
-- DELETE MY ACCOUNT: everything, including the sign-in (his ruling 1 Dec 2026, "Yes, full delete").
--
-- Profile's "Delete everything" removed the plan and every logged row but left the sign-in (and its email) behind, so
-- somebody who wanted to leave could not, and Google Play requires an account made in the app to be deletable from it.
--
-- ONE TRANSACTION, data first and the sign-in last: a plpgsql function runs as one statement, so either every row and
-- the sign-in are gone, or (on any error) nothing is, and the app says so. Never half-deleted.
--   1. the rate-limit counters (they deliberately have no foreign key, so nothing cascades to them);
--   2. every profile the caller owns, and with each every row that references it (every user table cascades from
--      fitness_profiles, the rule user-data.ts deleteAllUserData already relies on);
--   3. the sign-in itself (auth.users), whose own references cascade.
-- It acts only on the caller (auth.uid()), never on an id it is handed, and refuses a call with no sign-in.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $fn$
DECLARE
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not signed in' USING ERRCODE = '28000';
  END IF;
  DELETE FROM ai_usage_daily
    WHERE scope IN (SELECT 'profile:' || p.id::text FROM fitness_profiles p WHERE p.owner_id = uid);
  DELETE FROM fitness_profiles WHERE owner_id = uid;
  DELETE FROM auth.users WHERE id = uid;
END
$fn$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC;
DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION public.delete_my_account() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated';
  END IF;
END
$grants$;
