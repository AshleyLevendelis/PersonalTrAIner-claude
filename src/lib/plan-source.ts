// WHERE A NEW PLAN COMES FROM: the old generator ('scored', the default) or the session blueprints (docs/plans/session-blueprints/
// build-plan.md). The app's build writes the answer in as a constant (vite.config.ts), so with it off none of the blueprint code is
// shipped. In Node (gates and the print tools) PLAN_SOURCE=blueprint turns it on. A saved plan is not read by this: its own days say.
declare const __PLAN_SOURCE__: string | undefined

/** False only where the build has settled it as 'scored'. */
export const BLUEPRINTS_IN_BUILD: boolean = !(typeof __PLAN_SOURCE__ === 'string' && __PLAN_SOURCE__ === 'scored')
/** The same answer the build gives, or the one this process was started with. */
export function planSource(): 'scored' | 'blueprint' {
  const said = typeof __PLAN_SOURCE__ === 'string' ? __PLAN_SOURCE__
    : (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.PLAN_SOURCE
  return said === 'blueprint' ? 'blueprint' : 'scored'
}
