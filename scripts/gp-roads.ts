// THE FUNCTIONS THAT WRITE A SESSION, OPEN A LIVE ONE, START A TIMER FROM A PLAN OR REPLACE A DAY, read off the code itself
// (test:gp-hold §9): every call of a marker below, with the nearest named function round it. A new one is not in the gate's
// list until somebody has said how it asks whether he is waiting for a GP.
import ts from 'typescript'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const TABLES = new Set(['workout_sessions', 'exercise_set_logs', 'mesocycle_weeks', 'own_workouts', 'exercise_plans'])
const WRITES = new Set(['insert', 'upsert', 'update'])
/** The channels a session is started, opened, run or replaced through, by the name they are called by. */
export const CHANNELS = new Set(['startSession', 'startSessionAt', 'startRound', 'resumeRound', 'startCountdown', 'startRecording', 'resumeRecording', 'saveOwnWorkout',
  'saveTimerRecord', 'saveActiveSessionRecord', 'writeRecording', 'saveOwnPlan', 'setPlanOnDate', 'requestOwnWorkout', 'takeOwnWorkoutRequest', 'takeOwnWorkoutOpen', 'saveMesocycle', 'savePlan', 'saveWeeks', 'writeForApp', 'replacePlan', 'sendWeeks', 'sendToStore', 'saveMesocycleWeek', 'saveWeekOrKeep', 'confirmSessionKindToday', 'setOpen'])
export interface Road { file: string; fn: string; via: string[]; body: string }

const nameOf = (n: ts.Node): string | null => {
  if ((ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n)) && n.name) return n.name.getText()
  if ((ts.isArrowFunction(n) || ts.isFunctionExpression(n))) {
    let p: ts.Node = n.parent
    while (ts.isCallExpression(p) || ts.isParenthesizedExpression(p) || ts.isAsExpression(p)) p = p.parent
    if (ts.isVariableDeclaration(p) && ts.isIdentifier(p.name)) return p.name.text
    if (ts.isPropertyAssignment(p)) return p.name.getText()
  }
  return null
}
/** `file` is a label; `setOpen` counts only in the files that open a live workout's sheet. */
export function roadsIn(file: string, source: string): Road[] {
  const sf = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const out = new Map<string, Road>()
  const add = (at: ts.Node, via: string) => {
    let n: ts.Node | undefined = at.parent, fn = '(top level)', holder: ts.Node = sf
    for (; n; n = n.parent) { const name = nameOf(n); if (name) { fn = name; holder = n; break } }
    const r = out.get(fn) ?? { file, fn, via: [], body: ts.createPrinter({ removeComments: true }).printNode(ts.EmitHint.Unspecified, holder, sf) }
    if (!r.via.includes(via)) r.via.push(via)
    out.set(fn, r)
  }
  const walk = (n: ts.Node): void => {
    if (ts.isCallExpression(n)) {
      const callee = ts.isPropertyAccessExpression(n.expression) ? n.expression.name.text : ts.isIdentifier(n.expression) ? n.expression.text : ''
      if (CHANNELS.has(callee) && (callee !== 'setOpen' || /OwnWorkoutSheet/.test(source))) add(n, callee)
      if (WRITES.has(callee) && ts.isPropertyAccessExpression(n.expression)) {
        const table = /\.from\(\s*['"`](\w+)['"`]\s*\)\s*$/.exec(n.expression.expression.getText())?.[1]
        if (table && TABLES.has(table)) add(n, `${table}.${callee}`)
      }
    }
    ts.forEachChild(n, walk)
  }
  walk(sf)
  return [...out.values()]
}
const files = (d: string): string[] => readdirSync(d).flatMap(f => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) ? [p] : [] })
export const allRoads = (root = 'src'): Road[] => files(root).filter(f => !/dev-|\.test\./.test(f)).flatMap(f => {
  const s = readFileSync(f, 'utf8')
  return roadsIn(f, s)
})
