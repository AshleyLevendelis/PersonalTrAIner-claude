-- The setup health and training screen (his ruling 25 Dec 2026; docs/plans/setup-health-and-training-screen.md).
-- Additive only. Row security is the table's own (fitness_profiles is readable and writable by its owner alone).
-- health_symptoms: null = never asked, {} = "None of these", else the codes ticked (gp-hold.ts).
alter table public.fitness_profiles add column if not exists health_symptoms text[];
alter table public.fitness_profiles add column if not exists health_symptoms_on date;
-- The moment that answer was made: which of two phones' answers is the newer (gp-hold-store.ts).
alter table public.fitness_profiles add column if not exists health_symptoms_at timestamptz;
-- The day he said his GP is happy for him to train. Cleared again when a symptom is ticked.
alter table public.fitness_profiles add column if not exists gp_cleared_on date;
-- The day his easy walks began; null again once he says yes to the training plan offered when his GP is happy.
alter table public.fitness_profiles add column if not exists gp_walks_since date;
-- 'none' | 'one_two' | 'three_plus'; null = never asked.
alter table public.fitness_profiles add column if not exists current_training text;
alter table public.fitness_profiles add column if not exists current_training_at timestamptz;
