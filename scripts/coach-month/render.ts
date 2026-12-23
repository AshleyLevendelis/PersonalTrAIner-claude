// The transcripts: every message in order with its time, where it went, its buttons and what they did, and one line for
// the days nothing was said. Words only; nothing here decides anything.
import { localParts, type Silent } from '../../src/lib/coach-decide'
import { addDays, dayNameOf } from '../../src/lib/session-move'
import { SIM_DAYS, SIM_FROM, ZONE, type Msg, type Run } from './month'

const short = (date: string) => `${dayNameOf(date).slice(0, 3)} ${Number(date.slice(8))} ${date.slice(5, 7) === '03' ? 'Mar' : 'Apr'}`

/** Why a quiet day was quiet, the most telling reason first. */
const QUIET: [Silent, string][] = [
  ['gone_quiet', 'quiet after "the door is open", until they train or write'],
  ['red_flag', 'quiet for 48 hours after a red flag'],
  ['unanswered', 'waiting on their answer to the last one'],
  ['said', 'the only thing to say had been said this fortnight'],
  ['week_full', 'three other messages already this week'],
  ['before_due', 'holding back for a heads-up'],
  ['had_one', "that session's message had already gone"],
]
export const quietWhy = (reasons: Set<Silent> | undefined): string => QUIET.find(([r]) => reasons?.has(r))?.[1] ?? 'nothing worth saying'

const line = (m: Msg): string => {
  const did = m.did ? `${m.did} at ${clock(m.didAt!)}` : 'left it'
  const why = m.why === 'timeout' || m.why === 'as written' ? '' : ` _(the writer's line was refused: ${m.why})_`
  return `**${m.time}** · ${m.surface} · ${m.message.kind}${m.message.finding === m.message.kind ? '' : ` / ${m.message.finding}`}${why}\n> ${m.message.text}\n> Buttons: ${m.message.chips.map(c => `[${c}]`).join(' ')}${m.message.shortcut ? ` · opens ${m.message.shortcut}` : ''}\n\nThey ${did === 'left it' ? 'left it unanswered' : did}.`
}
const clock = (ms: number) => { const m = localParts(ms, ZONE).minute; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }

export function tally(run: Run): string {
  const kinds = ['before', 'after', 'other', 'comeback', 'door_open', 'ask_time', 'welcome_back']
  const rows = [0, 1, 2, 3].map(w => {
    const from = addDays(SIM_FROM, w * 7), to = addDays(from, 6)
    const ms = run.messages.filter(m => m.date >= from && m.date <= to)
    return `| ${short(from)} to ${short(to)} | ${ms.length} | ${kinds.map(k => ms.filter(m => m.message.kind === k).length).join(' | ')} |`
  })
  return `| Week | All | ${kinds.join(' | ')} |\n|---|---|${kinds.map(() => '---|').join('')}\n${rows.join('\n')}`
}

export function transcript(run: Run, other: Run): string {
  const out: string[] = []
  const events = (d: string) => run.events.filter(e => e.date === d).map(e => e.text)
  let quiet: { from: string; to: string; why: string; did: string[] } | null = null
  const flush = () => {
    if (!quiet) return
    out.push(`\n### ${quiet.from === quiet.to ? short(quiet.from) : `${short(quiet.from)} to ${short(quiet.to)}`}: nothing said (${quiet.why})`)
    if (quiet.did.length) out.push(`_${quiet.did.join('; ')}_`)
    quiet = null
  }
  for (let i = 0; i < SIM_DAYS; i++) {
    const date = addDays(SIM_FROM, i)
    const ms = run.messages.filter(m => m.date === date)
    if (ms.length === 0) {
      const why = quietWhy(run.silent.get(date))
      if (quiet && quiet.why !== why) flush()
      quiet ??= { from: date, to: date, why, did: [] }
      quiet.to = date
      if (events(date).length) quiet.did.push(`${dayNameOf(date).slice(0, 3)}: ${events(date).join(', ')}`)
      continue
    }
    flush()
    out.push(`\n### ${short(date)}`)
    if (events(date).length) out.push(`_${events(date).join('; ')}_`)
    for (const m of ms) out.push(`\n${line(m)}`)
  }
  flush()

  const key = (m: Msg) => `${m.date} ${m.time} ${m.surface} ${m.message.text}`
  const mine = new Set(run.messages.map(key)), theirs = new Set(other.messages.map(key))
  const onlyA = run.messages.filter(m => !theirs.has(key(m))), onlyB = other.messages.filter(m => !mine.has(key(m)))
  const diff = onlyA.length + onlyB.length === 0 ? 'Nothing changes for this person.' : [
    onlyB.length ? `Sent only with B:\n${onlyB.map(m => `- ${short(m.date)} ${m.time}, ${m.surface}: "${m.message.text}"`).join('\n')}` : '',
    onlyA.length ? `Sent only with A (B changes what follows):\n${onlyA.map(m => `- ${short(m.date)} ${m.time}, ${m.surface}: "${m.message.text}"`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n')

  return `# ${run.person.title}

Four weeks, ${short(SIM_FROM)} to ${short(addDays(SIM_FROM, SIM_DAYS - 1))} 2027. An invented person.

**Every message below is the app's own fallback sentence.** The model that would reword them was not available, so this is
the plainest the coach can be. The plan, weights, facts, timing and limits are the app's real code; what the person does
(when they train, their reps, what they tap or ignore) is made up. The app's side of sending is not built yet (step 7), so
the script does it the way the plan describes. Weeks 1 to 4 before this month are logged history${run.person.key === 'irregular' ? '' : ', mostly typed in later, so the coach starts without knowing their usual time'}.

This is built with question 1 answered **A** (an unanswered note after a session also holds back the next heads-up).

## Messages a week

${tally(run)}

## The month
${out.join('\n')}

## If question 1 were answered B instead

${diff}
`
}
