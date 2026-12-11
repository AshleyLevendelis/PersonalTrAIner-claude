-- PAST PLAN PAUSES (11 Dec 2026, the lead's CSCS ruling: resuming continues from where he stopped). Each element is
-- { "from": first paused day, "to": the day he resumed }, local dates. A day inside one reads "paused" on the week
-- strips after he resumes, instead of "missed". Read with select('*'); the app's resume saves without it until this lands.
alter table public.fitness_profiles add column if not exists plan_pauses jsonb not null default '[]'::jsonb;
