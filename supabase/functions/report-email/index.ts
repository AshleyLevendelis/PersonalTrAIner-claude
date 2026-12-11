import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { handleReportEmail } from "../_shared/report-email.ts";
import { fileReportIssue, sha256Hex } from "../_shared/report-issue.ts";

// ---------------------------------------------------------------------------
// report-email — a reported coach reply, emailed to Ashley (his request 22 Nov 2026); since 25 Nov 2026 also each tester
// report as it arrives and a daily summary of tester errors (the tester toolkit).
//
// Called by the database (the coach_reply_reports insert trigger, through pg_net), never by the app, so it carries
// no user's sign-in: the deploy turns the gateway's sign-in check off (scripts/deploy-functions.mjs NO_JWT) and this
// door checks its own shared secret instead. All the rules are in _shared/report-email.ts, held by test:report-email.
//
// Secrets it needs, set per project (the handover prompt):
//   REPORT_EMAIL_SECRET  — the same value stored in Vault as report_email_secret
//   RESEND_API_KEY       — from resend.com (the free plan sends to the account's own address)
//   REPORT_EMAIL_TO      — where the reports go
//   REPORT_EMAIL_FROM    — optional; defaults to Resend's own test sender
//   GITHUB_REPORTS_TOKEN — optional; a fine-grained token for the app's repository only (Issues and Contents, read and
//                          write). With GITHUB_REPORTS_REPO ("owner/name") every report also becomes a GitHub issue
//                          (his ruling 11 Dec 2026, "Auto to GitHub"); without them that step is skipped. The rules
//                          are in _shared/report-issue.ts, held by test:report-issue.
// ---------------------------------------------------------------------------

// The GitHub issue step's calls. The token is never logged; a missing token or repo skips the step.
function issueDeps() {
  const token = Deno.env.get("GITHUB_REPORTS_TOKEN") ?? "";
  const repo = Deno.env.get("GITHUB_REPORTS_REPO") ?? "";
  const base = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const db = { apikey: key, Authorization: `Bearer ${key}` };
  return {
    token, repo, hash: sha256Hex,
    github: async (method: string, path: string, body?: unknown) => {
      const r = await fetch(`https://api.github.com${path}`, {
        method,
        headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "personal-trainer-reports", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      let json: unknown = null;
      try { json = await r.json(); } catch { json = null; }
      return { ok: r.ok, status: r.status, json };
    },
    // select=* so the read works before the github_issue column exists (CLAUDE.md, a SELECT names no column).
    readIssueNumber: async (table: string, id: string) => {
      if (!base || !key) return undefined;
      const r = await fetch(`${base}/rest/v1/${table}?select=*&id=eq.${encodeURIComponent(id)}`, { headers: db });
      if (!r.ok) return undefined;
      const rows = await r.json() as { github_issue?: number | null }[];
      return rows[0]?.github_issue ?? null;
    },
    // Before the migration the column is missing and PostgREST refuses: the issue stands, the marker file on the
    // media branch still stops a second one.
    writeIssueNumber: async (table: string, id: string, issue: number) => {
      if (!base || !key) return false;
      const r = await fetch(`${base}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
        method: "PATCH", headers: { ...db, "Content-Type": "application/json", Prefer: "return=minimal" }, body: JSON.stringify({ github_issue: issue }),
      });
      return r.ok;
    },
    readNames: async (profileId: string) => {
      if (!base || !key) return [];
      const r = await fetch(`${base}/rest/v1/fitness_profiles?select=*&id=eq.${encodeURIComponent(profileId)}`, { headers: db });
      if (!r.ok) return [];
      const rows = await r.json() as { display_name?: string | null }[];
      return rows[0]?.display_name ? [rows[0].display_name] : [];
    },
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  let body: unknown = null;
  try { body = await req.json(); } catch { body = null; }
  const { status, result } = await handleReportEmail(req.headers.get("x-report-email-secret"), body, {
    secret: Deno.env.get("REPORT_EMAIL_SECRET") ?? "",
    apiKey: Deno.env.get("RESEND_API_KEY") ?? "",
    to: Deno.env.get("REPORT_EMAIL_TO") ?? "",
    from: Deno.env.get("REPORT_EMAIL_FROM") ?? "Personal TrAIner <onboarding@resend.dev>",
    send: async ({ url, init }) => {
      const r = await fetch(url, init);
      return { ok: r.ok, status: r.status };
    },
    // The daily summary's read (tester toolkit, 25 Nov 2026). The service key is the function's own, set by Supabase;
    // the read names the table and the time only, because the summary is about every tester at once.
    readEvents: async (since) => {
      const base = Deno.env.get("SUPABASE_URL") ?? "";
      const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      if (!base || !key) return null;
      const r = await fetch(`${base}/rest/v1/tester_events?select=profile_id,session_id,at,kind,screen,detail&created_at=gte.${encodeURIComponent(since)}&order=at.asc&limit=20000`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      return r.ok ? await r.json() : null;
    },
    fileIssue: (kind, record) => fileReportIssue(kind, record, issueDeps()),
  });
  console.log(`report-email: ${result}`);
  return new Response(JSON.stringify({ result }), { status, headers: { "Content-Type": "application/json" } });
});
