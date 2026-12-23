// sim:coach-messages: four weeks of coach messages for three invented people, as Markdown (docs/plans/coach-messages-that-coach.md
// section 7). `npm run sim:coach-messages -- --out <folder>`; without it they go to a folder under the system's temporary one.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { PEOPLE, simulateMonth } from './coach-month/month'
import { tally, transcript } from './coach-month/render'

async function main() {
  const at = process.argv.indexOf('--out')
  const dir = at > 0 ? process.argv[at + 1] : join(tmpdir(), 'coach-month-transcripts')
  mkdirSync(dir, { recursive: true })
  for (const person of PEOPLE) {
    const run = await simulateMonth(person, true)
    const other = await simulateMonth(person, false)
    const file = join(dir, `${person.key}.md`)
    writeFileSync(file, transcript(run, other))
    console.log(`\n${person.title}\n${tally(run)}\n-> ${file}`)
  }
}
main().catch(e => { console.error(e); process.exit(1) })
