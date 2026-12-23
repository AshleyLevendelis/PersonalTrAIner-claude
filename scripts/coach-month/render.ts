// The transcripts, for a person to read on a phone: every message in order with where it went and why, its buttons and
// what was done with it, and the quiet days folded into a line. Words only; nothing here decides anything.
import type { FindingId, Silent } from '../../src/lib/coach-decide'
import { addDays, dayNameOf } from '../../src/lib/session-move'
import { SIM_DAYS, SIM_FROM, clockOf, type Msg, type Run } from './month'

const day = (date: string) => `${dayNameOf(date).slice(0, 3)} ${Number(date.slice(8))} ${date.slice(5, 7) === '03' ? 'March' : 'April'}`

/** A MESSAGE'S SHAPE: its words with the lift, the session, the day, every number and every weight taken out. Two alike read the same. */
export function skeleton(m: Msg): string {
  const d = (m.data ?? {}) as { lift?: { on: string; set: string }; session?: string; next?: { lift?: { on: string } } }
  const names = [d.session, d.next?.lift?.on, d.lift?.on, d.lift?.set].filter((x): x is string => !!x).sort((a, b) => b.length - a.length)
  return names.reduce((t, n) => t.split(n.toLowerCase()).join('X'), m.message.text.toLowerCase())
    .replace(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/g, 'DAY').replace(/\b(?:one|two|three|four|five|six|seven|eight|nine|ten|both|all)\b/g, 'N')
    .replace(/\+?\d+(?:\.\d+)?(?:kg)?(?: per hand| per leg| each side)?/g, 'N').replace(/N(?:, N)*(?: and N)?/g, 'N').replace(/\s+/g, ' ')
}

/** What a message was for, as somebody would say it. */
const FOR: Partial<Record<FindingId, string>> = {
  ask_time: 'the one question about training time', not_logged: 'a session that is not logged', stuck_lift: 'a lift that has stopped moving', block_done: 'the end of a block',
  week: 'the week', short_nights: 'short nights', raised_rhr: 'a raised resting heart rate', too_hard: 'sessions piling up', protein_low: 'low protein',
  comeback: 'a few quiet days', door_open: 'two weeks away', welcome_back: 'the first day back',
}
const why = (m: Msg): string => FOR[m.message.finding]
  ?? (m.message.kind === 'after' ? 'after the session' : `before ${m.message.forDate === m.date ? "today's" : "tomorrow's"} session`)

const KINDS: [string, (m: Msg) => boolean][] = [
  ['before a session', m => m.message.kind === 'before'], ['after a session', m => m.message.kind === 'after'], ['other', m => !['before', 'after'].includes(m.message.kind)],
]

export function tally(run: Run): string {
  return [0, 1, 2, 3].map(w => {
    const from = addDays(SIM_FROM, w * 7), to = addDays(from, 6)
    const ms = run.messages.filter(m => m.date >= from && m.date <= to)
    return `- Week ${w + 1}: ${ms.length}${ms.length ? ` (${KINDS.map(([k, is]) => [ms.filter(is).length, k] as const).filter(([n]) => n > 0).map(([n, k]) => `${n} ${k}`).join(', ')})` : ''}`
  }).join('\n')
}

/** A quiet stretch, with a reason only where it is one a reader would ask about. */
const QUIET: [Silent, string][] = [
  ['gone_quiet', 'The coach leaves the door open and says nothing more until they train or write.'],
  ['red_flag', 'The coach goes quiet for two days after a pain like that.'],
  ['unanswered', 'The last message is still unanswered, so nothing more is sent.'],
]

export function transcript(run: Run, other: Run): string {
  const name = run.person.name
  const events = (d: string) => run.events.filter(e => e.date === d).map(e => e.text)
  const out: string[] = []
  let quiet: string[] = []
  const flush = () => {
    if (quiet.length === 0) return
    const [from, to] = [quiet[0], quiet[quiet.length - 1]]
    const did = quiet.flatMap(d => (events(d).length ? [`${dayNameOf(d)}: ${events(d).join(', ')}.`] : []))
    const reason = QUIET.find(([r]) => quiet.some(d => run.silent.get(d)?.has(r)))?.[1]
    out.push(`\n**${from === to ? day(from) : `${day(from)} ${quiet.length === 2 ? 'and' : 'to'} ${day(to)}`}:** no message. ${[...did, reason].filter(Boolean).join(' ')}`.trimEnd())
    quiet = []
  }
  for (let i = 0; i < SIM_DAYS; i++) {
    const date = addDays(SIM_FROM, i), ms = run.messages.filter(m => m.date === date)
    if (i % 7 === 0) { flush(); out.push(`\n## Week ${i / 7 + 1}`) }
    if (ms.length === 0) { quiet.push(date); continue }
    flush()
    out.push(`\n### ${day(date)}`)
    const lines = [...run.events.filter(e => e.date === date).map(e => ({ at: e.at, text: `\n_${name} ${e.text}._` })), ...ms.map(m => ({ at: m.at, text: messageLines(m) }))].sort((a, b) => a.at - b.at)
    out.push(...lines.map(l => l.text))
  }
  flush()

  function messageLines(m: Msg): string {
    const buttons = [...(m.message.shortcut === 'exercise' && m.message.kind === 'before' ? ["Open today's session"] : []), ...m.message.chips]
    return `\n**${m.surface === 'phone' ? 'Phone' : 'In the app'}, ${clockOf(m.at)}, ${why(m)}**\n\n> ${m.message.text}\n\nButtons: ${buttons.join(' / ')}. ${m.did ? `${name} ${m.did}.` : `${name} left it.`}`
  }

  const key = (m: Msg) => `${m.date} ${m.message.kind} ${m.message.point} ${m.message.forDate}`
  const only = (a: Run, b: Run) => { const theirs = new Set(b.messages.map(key)); return a.messages.filter(m => !theirs.has(key(m))) }
  const lines = (ms: Msg[]) => ms.map(m => `- ${day(m.date)}, ${clockOf(m.at)}: "${m.message.text}"`).join('\n')
  const more = only(other, run), fewer = only(run, other)
  const choice = more.length + fewer.length === 0 ? '' : `
## Your choice

When ${name} leaves a note after a session untapped, the coach waits, as you asked, and the next heads-up is not sent. If you would rather that heads-up still came:

${more.length ? `These would be sent as well:\n${lines(more)}\n` : ''}${fewer.length ? `\nThese would not:\n${lines(fewer)}\n` : ''}`

  return `# ${run.person.title}

These are the coach's messages to ${name}, an invented person, over four weeks, ${day(SIM_FROM)} to ${day(addDays(SIM_FROM, SIM_DAYS - 1))}.
The timing, weights and facts are the app's real rules; the words are its own plain version, before the coach rewrites them; what ${name} does is made up.

**Messages a week**

${tally(run)}
${out.join('\n')}
${choice}`
}
