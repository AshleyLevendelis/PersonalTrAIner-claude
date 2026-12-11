-- A FAT-LOSS STALL CHANGE HE SAID YES TO (11 Dec 2026, the coaching rulebook's rank 10; src/lib/calorie-adjustment.ts):
-- the trim in force (kcal a day), a maintenance break's dates, and the last change with what it replaced, so an Undo
-- puts back exactly that and the stall tree keeps "one change at a time". Null while nothing has been changed.
-- Read with select('*') everywhere; the app's save says "not switched on yet" on a missing-column error until this lands.
alter table public.fitness_profiles add column if not exists calorie_adjustment jsonb;
