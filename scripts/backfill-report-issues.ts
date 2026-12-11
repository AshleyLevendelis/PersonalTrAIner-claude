// ---------------------------------------------------------------------------
// backfill:report-issues — files a GitHub issue for every report saved BEFORE report-email learnt to (his ruling
// 11 Dec 2026, "Auto to GitHub"). One-off, run on Ashley's machine. Oldest first.
//
//   DRY RUN (the default): reads the reports and PRINTS the title of each issue it would file. Nothing is written
//   anywhere, and GitHub is not called.
//   --file        files them, through the SAME function report-email uses (_shared/report-issue.ts), so a report that
//                 already has an issue (its row, or its marker file on the media branch) is never filed again.
//   --write-back  only with --file: also writes each new issue number onto the report's row (github_issue). This is the
//                 ONE database write the script can make, and it says so for every row. Without it the database is
//                 read only; the marker files alone stop a second issue.
//
// Needs, in the environment for this one command (never in a file, never pasted into a chat):
//   SUPABASE_URL                the project's URL (https://<ref>.supabase.co)
//   SUPABASE_SERVICE_ROLE_KEY   its service key (the reports of every tester are behind row-level security)
//   GITHUB_REPORTS_TOKEN, GITHUB_REPORTS_REPO   only with --file
// ---------------------------------------------------------------------------
import { buildIssue, fileReportIssue, sha256Hex, type AnyReportRow, type ReportKind } from '../supabase/functions/_shared/report-issue'

const args = new Set(process.argv.slice(2))
const FILE = args.has('--file')
const WRITE_BACK = args.has('--write-back')
const base = process.env.SUPABASE_URL ?? ''
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
const token = process.env.GITHUB_REPORTS_TOKEN ?? ''
const repo = process.env.GITHUB_REPORTS_REPO ?? ''

const db = { apikey: key, Authorization: `Bearer ${key}` }

async function readAll(table: string): Promise<AnyReportRow[]> {
  const out: AnyReportRow[] = []
  for (let from = 0; ; from += 500) {
    const r = await fetch(`${base}/rest/v1/${table}?select=*&order=created_at.asc&offset=${from}&limit=500`, { headers: db })
    if (!r.ok) throw new Error(`could not read ${table}: ${r.status}`)
    const rows = (await r.json()) as AnyReportRow[]
    out.push(...rows)
    if (rows.length < 500) return out
  }
}

async function main() {
  if (!base || !key) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for this command.'); process.exit(1) }
  if (WRITE_BACK && !FILE) { console.error('--write-back only goes with --file.'); process.exit(1) }
  if (FILE && (!token || !repo)) { console.error('--file needs GITHUB_REPORTS_TOKEN and GITHUB_REPORTS_REPO.'); process.exit(1) }
  console.log(FILE ? `FILING issues in ${repo}${WRITE_BACK ? ', and WRITING each issue number back to its report row' : ' (the database is only read)'}` : 'DRY RUN: nothing is written, GitHub is not called')

  const all: { kind: ReportKind; row: AnyReportRow }[] = [
    ...(await readAll('tester_reports')).map(row => ({ kind: 'tester_report' as const, row })),
    ...(await readAll('coach_reply_reports')).map(row => ({ kind: 'coach_reply' as const, row })),
  ].sort((a, b) => String(a.row.created_at).localeCompare(String(b.row.created_at)))
  const todo = all.filter(x => !x.row.github_issue)
  console.log(`${all.length} reports, ${all.length - todo.length} already have an issue, ${todo.length} to file.\n`)

  // A name that could not be read is NOT cached: null means "try again", and the issue waits rather than going out
  // with the name possibly in it.
  const names = new Map<string, string[]>()
  const readNames = async (id: string): Promise<string[] | null> => {
    if (names.has(id)) return names.get(id)!
    const r = await fetch(`${base}/rest/v1/fitness_profiles?select=*&id=eq.${encodeURIComponent(id)}`, { headers: db }).catch(() => null)
    if (!r || !r.ok) return null
    const rows = (await r.json()) as { display_name?: string | null }[]
    const got = rows[0]?.display_name ? [rows[0].display_name] : []
    names.set(id, got)
    return got
  }

  let filed = 0, skipped = 0, failed = 0
  for (const { kind, row } of todo) {
    if (!FILE) {
      const owner = (kind === 'coach_reply' ? row.user_id : row.profile_id) ?? ''
      const who = owner ? await readNames(owner) : []
      if (who == null) { console.log(`  would wait: ${row.created_at} ${row.id}  (the name could not be read)`); continue }
      const issue = buildIssue(kind, row, { accountHash: owner ? (await sha256Hex(owner)).slice(0, 10) : 'unknown', names: who })
      console.log(`  would file: ${row.created_at} ${row.id}  ${issue ? `"${issue.title}" [${issue.labels.join(', ')}]` : '(not a report: skipped)'}`)
      continue
    }
    const r = await fileReportIssue(kind, row, {
      token, repo, hash: sha256Hex, readNames,
      github: async (method, path, body) => {
        const res = await fetch(`https://api.github.com${path}`, {
          method,
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'personal-trainer-reports', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
          ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
        })
        let json: unknown = null
        try { json = await res.json() } catch { json = null }
        return { ok: res.ok, status: res.status, json }
      },
      ...(WRITE_BACK ? {
        writeIssueNumber: async (table: string, id: string, issue: number) => {
          const res = await fetch(`${base}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
            method: 'PATCH', headers: { ...db, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify({ github_issue: issue }),
          })
          return res.ok
        },
      } : {}),
    })
    if (r.result === 'filed') filed++; else if (r.result === 'failed') failed++; else skipped++
    const detail = r.result === 'filed' ? ` #${r.issue}${WRITE_BACK ? (r.recorded ? ', number written to the row' : ', number NOT written (is the migration applied?)') : ''}`
      : r.result === 'already filed' ? (r.issue ? ` #${r.issue}` : '')
      : ` (${r.why})`
    console.log(`  ${row.created_at} ${row.id}: ${r.result}${detail}`)
    await new Promise(res => setTimeout(res, 1500)) // GitHub asks for a pause between content-creating calls
  }
  console.log(FILE ? `\nFiled ${filed}, already filed or skipped ${skipped}, failed ${failed}.` : `\nDry run done. Run again with --file to file them.`)
  if (failed > 0) process.exit(1)
}
main().catch(e => { console.error(e instanceof Error ? e.message : e); process.exit(1) })
