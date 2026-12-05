// THE CONVERSATION AS THE JUDGES READ IT. The coach exam's judgeText, with one thing put back (found 5 Dec 2026): a turn
// with BOTH words and a card (his 16 Nov "Answer, then offer") is drawn by coachLine as the words alone, so a judge never
// sees the offer and marks "no offer made" / "claimed an action". Here the card (or the app's own question in its place)
// is named under the words. Reported to the lead for the exam's own coachLine; this copy is the testers' until then.
import { seenTranscript, coachLine, appAsk, type Transcript } from '../coach-exam-hard-rules'

export function packetText(t: Transcript): string {
  return seenTranscript(t).turns.map(x => {
    let line = `USER:  ${x.user}\nCOACH: ${coachLine(x)}`
    if ((x.reply ?? '').trim() && !x.appRefused && !x.appAnswered) {
      const asked = x.proposal?.kind ? appAsk(x) : null
      if (asked) line += `\n(and under it the app asked, in place of the offer (${x.proposal!.kind}): "${asked.text}")`
      else if (x.proposal?.kind) line += `\n(and under it the app showed a confirm card: ${x.proposal.kind}, waiting to be tapped)`
      else if (x.saved?.kind) line += `\n(and the app saved it straight away: ${x.saved.kind}, with its own receipt)`
    }
    return line
  }).join('\n\n')
}
