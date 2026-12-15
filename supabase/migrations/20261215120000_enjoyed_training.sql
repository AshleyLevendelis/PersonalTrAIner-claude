-- The training he enjoys (his ruling 15 Dec 2026, "One optional setup question (Recommended)"; src/lib/workout-types.ts):
-- any of 'circuits', 'hiit', 'classes', 'jumps'. Empty (or null, never asked) plans exactly as before. Asked once in
-- setup (optional, Skip), editable on Profile and through the coach's card. The app reads it with select('*') and drops
-- it on a retry until this runs.
alter table public.fitness_profiles
  add column if not exists enjoyed_training text[] not null default '{}'
  check (enjoyed_training <@ array['circuits', 'hiit', 'classes', 'jumps']::text[]);
