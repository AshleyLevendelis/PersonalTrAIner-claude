// WHERE A NEW PLAN COMES FROM: the session blueprints (docs/plans/session-blueprints/build-plan.md; ON since 2 Jan 2027), or the old
// generator, which still serves saved plans it made, and the people the sheet does not write. PLAN_SOURCE=scored gives the old one for
// comparisons, in the app's build (vite.config.ts writes the answer in as a constant) and in Node. A saved plan is not read by this: its own days say.
declare const __PLAN_SOURCE__: string | undefined

/** False only where the build has settled it as 'scored'. */
export const BLUEPRINTS_IN_BUILD: boolean = !(typeof __PLAN_SOURCE__ === 'string' && __PLAN_SOURCE__ === 'scored')
let rebuilding: 'scored' | 'blueprint' | null = null
/** A rebuild of a saved plan is made the way that plan was made, whatever the switch says now: an old plan stays on the old generator. */
export function fromSource<T>(source: 'scored' | 'blueprint', make: () => T): T {
  const was = rebuilding
  rebuilding = source
  try { return make() } finally { rebuilding = was }
}
/** The same answer the build gives, or the one this process was started with. */
export function planSource(): 'scored' | 'blueprint' {
  if (rebuilding) return rebuilding
  const said = typeof __PLAN_SOURCE__ === 'string' ? __PLAN_SOURCE__
    : (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.PLAN_SOURCE
  return said === 'scored' ? 'scored' : 'blueprint'
}
