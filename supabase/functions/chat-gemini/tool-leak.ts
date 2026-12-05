// ---------------------------------------------------------------------------
// A TOOL CALL WRITTEN AS TEXT IS A FAILED TOOL CALL, NEVER A REPLY (AI testers, 5 Dec 2026). Asked "why are my squats
// only 35kg? I normally do 50", the whole reply was
//   an exercise dose{day:Thursday,exercise:Barbell Squats,origin verbatim quote:why are my squats only 35kg? ...,weight kg:50}
// with no card: the model wrote propose_exercise_dose{...} as words, and stock-phrases.ts then turned the tool name
// into "an exercise dose", so the leak reached him half in English.
//
// Three shapes, any one is a leak:
//   payload    a {key:value ...} or {"key": value} object, whatever its keys
//   tool name  a declared tool's own name (propose_exercise_dose, "propose exercise dose", default_api.log_meal(...))
//   args       two or more of a declared tool's argument names written as key:value / key=value pairs
// Read on the model's OWN text, before any tidying: a leak found here is retried once with the tools (the model told to
// call the tool properly), then once more in words, and never shown; the reply door (index.ts) holds the last line.
// No imports, so the gate can read it from node.
// ---------------------------------------------------------------------------

export interface DeclaredTool { name: string; params: readonly string[] }

/** What the door needs from the coach's tool declarations: each tool's name and argument names. */
export function declaredToolsOf(declarations: readonly unknown[]): DeclaredTool[] {
  return declarations.flatMap((d) => {
    const t = d as { name?: unknown; parameters?: { properties?: Record<string, unknown> } }
    if (typeof t?.name !== 'string') return []
    return [{ name: t.name, params: Object.keys(t.parameters?.properties ?? {}) }]
  })
}

// {key:value}, {"key": "value"}, {'key': 1}: a brace, a key (words, spaces or underscores, quoted or not), a colon.
const PAYLOAD = /\{\s*["']?[A-Za-z_][\w ]{0,40}["']?\s*:\s*[^{}\n]{1,400}\}/
const norm = (s: string) => s.trim().toLowerCase().replace(/["'`]/g, '').replace(/[\s-]+/g, '_')

/** Why this text is a tool call written as text, or null. `tools` is the declared list (declaredToolsOf). */
export function toolCallLeak(text: string | null | undefined, tools: readonly DeclaredTool[]): string | null {
  const t = String(text ?? '')
  if (!t.trim()) return null
  if (PAYLOAD.test(t)) return 'payload'
  // A declared tool's name, as a whole name. With underscores always; with spaces or hyphens only for a "propose_" or
  // "ban_" name ("propose exercise dose" is never prose), because "log water" or "log steps" is how a coach texts.
  for (const { name } of tools) {
    if (!name.includes('_')) continue
    const words = name.split('_').map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    const joiner = /^(?:propose|ban)_/.test(name) ? '[_\\s-]' : '_'
    if (new RegExp(`(?<![A-Za-z])${words.join(joiner)}(?![A-Za-z])`, 'i').test(t)) return `tool name ${name}`
  }
  // Arguments with no braces: two or more key:value / key=value pairs whose keys are declared argument names, in a run
  // joined by commas. A coach's own "Sets: 3" in a sentence is one pair and never a run, so it never matches.
  const params = new Set(tools.flatMap((x) => x.params.map(norm)))
  const PAIR = /([A-Za-z_][A-Za-z_ ]{0,30}?)\s*[:=]\s*("[^"\n]*"|'[^'\n]*'|[^,\n{}]+?)\s*(?=,|$|\n|\})/g
  for (const line of t.split('\n')) {
    const pairs = [...line.matchAll(PAIR)]
    const keys = pairs.map((m) => norm(m[1])).filter((k) => params.has(k))
    // A run joined by commas with no space after the colon ("day:Thursday,exercise:Squats"), or any key with an
    // underscore ("weight_kg=50"), or a quoted value: none of those is how a coach texts.
    const machineShaped = pairs.some((m) => /_/.test(m[1]) || /^["']/.test(m[2])) || /[A-Za-z_]:[^\s]/.test(line) && line.includes(',')
    if (new Set(keys).size >= 2 && machineShaped) return 'arguments'
  }
  return null
}

/** The retry when the model wrote a tool call as text: tools stay ON, so a real call goes through every check. */
export const TOOL_LEAK_RETRY_NUDGE =
  '(System: your last reply wrote a tool call out as TEXT (a tool name, or {key:value} arguments), and they would have ' +
  'seen it as gibberish, with no card to tap. Nothing was offered or changed. If you meant to offer a change, CALL THE ' +
  'TOOL properly now. If not, answer them in plain words as their coach texting. Never write a tool name, braces or ' +
  'key:value arguments in a reply.)'

/** The retry in words only, after the first retry leaked again or was refused. */
export const TOOL_LEAK_WORDS_NUDGE =
  '(System: your reply wrote a tool call out as text, and nothing was offered or changed. Answer them now in plain ' +
  'words as their coach texting: what they asked, with the reason, from their plan. If a change would help, say what ' +
  'you can do and ask in one short question. Never write a tool name, braces or key:value arguments. Never say ' +
  'anything was changed, logged or saved. Plain text only on this attempt; tool calls are unavailable.)'

/** The app's last resort: honest that nothing changed, never blaming him. */
export const TOOL_LEAK_FLOOR =
  "I couldn't put that change together just now, so nothing has changed. Tell me what you'd like and I'll set it up as a card for you to check first."
