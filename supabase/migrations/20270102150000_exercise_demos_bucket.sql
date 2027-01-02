-- The exercise demonstration clips (his decision 1-2 Jan 2027; docs/plans/exercise-demonstrations-movekit.md).
-- PRIVATE: the licence lets the clips play inside the app and forbids publishing them, so nobody without a sign-in reads
-- one. Every user of the app is signed in (anonymously or with an email), which is the `authenticated` role. Nobody
-- signed in can add, change or delete a clip: there is no policy for it, so only the service key can
-- (scripts/demos-upload.mjs).
-- Safe to run twice. A database with no storage at all (a bare test one) has nothing to do here.
do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then
    raise notice 'no storage on this database: the exercise-demos bucket is skipped';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('exercise-demos', 'exercise-demos', false, 2097152, array['video/mp4', 'image/webp'])
  on conflict (id) do update
    set public = false,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  drop policy if exists "exercise demos: signed-in users read" on storage.objects;
  create policy "exercise demos: signed-in users read"
    on storage.objects for select to authenticated
    using (bucket_id = 'exercise-demos');
end
$$;
