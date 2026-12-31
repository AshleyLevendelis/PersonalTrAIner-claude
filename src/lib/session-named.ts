/**
 * WHICH SESSION HE MEANS (31 Dec 2026): "Push & Press", "push day", "Saturday's workout", "upper body" name a session of
 * his plan, never an exercise. `cells` are this week's days with what each holds; one not yet trained is meant first,
 * a missed one before one to come. Null when his words name none of them.
 */
export interface NameableDay { date: string; dayName: string; focus: string | null; trained: boolean }
const UPPER = /\b(?:upper|push|press|pull|chest|bench|back|arms?)\b/i
const LOWER = /\b(?:lower|squat|hinge|legs?|deadlift|glutes?)\b/i

export function sessionHeSays(said: string, cells: NameableDay[], opts: { except?: string } = {}): NameableDay | null {
  const t = ` ${(said ?? '').toLowerCase().replace(/[’']s\b/g, '').replace(/&/g, ' and ').replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ')} `
  const withWork = cells.filter(c => !!c.focus && c.date !== opts.except)
  const rank = (list: NameableDay[]) => list.find(c => !c.trained) ?? list[0] ?? null
  // His day name first: "Monday's push session" is Monday's, whatever else is called push.
  const day = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?(?=(?: \w+){0,3} (?:workout|session|one|training|push|pull|legs?|upper|lower|squats?)\b)/.exec(t)
  if (day) return rank(withWork.filter(c => c.dayName.toLowerCase() === day[1]))
  const words = (f: string) => f.toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ').filter(w => w.length > 2 && !['and', 'body', 'core', 'day'].includes(w))
  const full = withWork.filter(c => { const w = words(c.focus!); return w.length > 1 && w.every(x => t.includes(` ${x} `)) })
  if (full.length > 0) return rank(full)
  const asSession = /\b(push|pull|legs?|upper|lower|squat|hinge)(?: body)? (?:day|session|workout)\b/.exec(t) ?? /\b(upper|lower) body\b/.exec(t)
  if (!asSession) return null
  const w = asSession[1].replace(/s$/, '')
  const by = w === 'upper' ? withWork.filter(c => UPPER.test(c.focus!) && !LOWER.test(c.focus!))
    : w === 'lower' || w === 'leg' ? withWork.filter(c => LOWER.test(c.focus!) && !UPPER.test(c.focus!))
      : withWork.filter(c => words(c.focus!).includes(w))
  return rank(by)
}
