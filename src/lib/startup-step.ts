// ---------------------------------------------------------------------------
// ONE START-UP CHECK THAT FAILS NEVER SKIPS THE REST (the lead's #11, 12 Dec 2026). App's load runs its plan checks
// in a chain (the adaptation sweep, block review, consistency hold, ceilings, load suggestions, the weight-basis offer,
// the testing-week catch-up), each reading the plan the one before left. One catch sat at the end, so a check that threw
// (the rebuild road now throws REBUILD_READ_FAILED when what he trained cannot be read) silently skipped every check after
// it. Each step now has its own catch: a failure is logged with its name and the chain goes on with the step's "nothing
// to do" answer, on the plan as it stood.
// ---------------------------------------------------------------------------

/** Runs one start-up check; a throw or a rejection becomes `nothing`, logged with the check's name. */
export async function startupStep<T>(label: string, run: () => Promise<T> | T, nothing: T): Promise<T> {
  try {
    return await run()
  } catch (err) {
    console.error(`Start-up check "${label}" failed; the next checks still run:`, err)
    return nothing
  }
}
