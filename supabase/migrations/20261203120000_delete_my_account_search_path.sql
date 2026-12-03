-- ---------------------------------------------------------------------------
-- DELETE MY ACCOUNT: pin the search path (the lead's review of b1575ff, 3 Dec 2026).
-- A SECURITY DEFINER function should name every schema it resolves through, and pg_temp LAST, so nothing a caller puts
-- in a temporary schema can stand in for a table the function deletes from. Nothing else about it changes.
-- ---------------------------------------------------------------------------
ALTER FUNCTION public.delete_my_account() SET search_path = public, auth, pg_temp;
