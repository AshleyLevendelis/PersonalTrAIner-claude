// WHICH MODEL THE COACH ANSWERS WITH (Ashley's request 18 Dec 2026, "exam first, prepare the comparison run").
//
// The coach exam plays fixed conversations against the chat function deployed to TEST. To compare candidate models
// on the same exam, TEST alone may be told to answer with another model through one secret, COACH_MODEL_OVERRIDE.
// PRODUCTION NEVER HONOURS IT, whatever is set there: the override is read only when the function's own project URL
// is the TEST project. Anything that is not a plain Gemini model name is ignored. No override, or any doubt: the
// app's own model (GEMINI_MODEL), exactly as before.
//
// Pure (no Deno): the edge function passes its environment in, and scripts/test-coach-model.ts calls it directly.

export const TEST_PROJECT_REF = "vswuurrtbzbrgubddefv";

const MODEL_NAME = /^gemini-[a-z0-9][a-z0-9.-]{0,60}$/;

export function coachModelFor(defaultModel: string, override: string | null | undefined, projectUrl: string | null | undefined): string {
  const name = (override ?? "").trim();
  if (!name) return defaultModel;
  if (!MODEL_NAME.test(name)) return defaultModel;
  let host = "";
  try { host = new URL(projectUrl ?? "").hostname } catch { return defaultModel }
  if (host !== `${TEST_PROJECT_REF}.supabase.co`) return defaultModel;
  return name;
}
