-- ---------------------------------------------------------------------------
-- CIRCUIT SCORING (his request 19 Dec 2026, "build the circuit scoring after the current work"; Builder C1;
-- docs/plans/circuit-scoring.md).
--
-- 1. exercise_set_logs.circuit: a weighted station of a designed circuit, logged to the lift's history. It counts for
--    personal bests and NEVER drives progression: every progression reader skips it (isCircuitSet, circuit-score.ts).
--    Default false, so every existing row is what it was.
-- 2. circuit_scores: one row a score saved at the end of a designed AMRAP, EMOM, For Time or rounds circuit, read back
--    beside last time's score for the same workout (workout_key: its format and stations). `score` is the score as the
--    app wrote it ({kind:'amrap',rounds,reps} etc.), `stations` the optional per-station entries, `circuit_sets` the sets
--    it logged (date, exercise_id, set_number), which also mark them as circuit sets on a phone before this migration.
--    `deleted` is a tombstone, as own_workouts'. The phone keeps its own copy first; this table is where phones meet.
--
-- Both sides of this migration work: reads use select('*') and default in JS; a set write naming `circuit` retries
-- without it on a missing-column error; a missing circuit_scores table leaves the score on the phone.
-- ---------------------------------------------------------------------------
ALTER TABLE exercise_set_logs ADD COLUMN IF NOT EXISTS circuit boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS circuit_scores (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES fitness_profiles(id) ON DELETE CASCADE,
  workout_key text NOT NULL,
  workout_name text NOT NULL DEFAULT '',
  date date NOT NULL,
  format text NOT NULL CHECK (format IN ('rounds', 'amrap', 'emom', 'fortime')),
  score jsonb NOT NULL,
  stations jsonb NOT NULL DEFAULT '[]'::jsonb,
  circuit_sets jsonb NOT NULL DEFAULT '[]'::jsonb,
  deleted boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_circuit_scores_user_key ON circuit_scores (user_id, workout_key, date);

ALTER TABLE circuit_scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "owner_select_circuit_scores" ON circuit_scores FOR SELECT
  TO anon, authenticated USING (owns_profile(user_id));
CREATE POLICY "owner_insert_circuit_scores" ON circuit_scores FOR INSERT
  TO anon, authenticated WITH CHECK (owns_profile(user_id));
CREATE POLICY "owner_update_circuit_scores" ON circuit_scores FOR UPDATE
  TO anon, authenticated USING (owns_profile(user_id)) WITH CHECK (owns_profile(user_id));
CREATE POLICY "owner_delete_circuit_scores" ON circuit_scores FOR DELETE
  TO anon, authenticated USING (owns_profile(user_id));
