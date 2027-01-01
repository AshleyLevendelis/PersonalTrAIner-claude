// deno run --allow-all serve.ts <repo root> <port> <out.jsonl> [capture], with COACH_SHORT unset, on or low.
// live: the real handler with the real model behind it, every layer traced.
const ROOT = Deno.args[0], PORT = Number(Deno.args[1]), OUT = Deno.args[2], VAR = Deno.args[3] ?? "";
const COUNT = (Deno.env.get("TRIAL_CALLS") ?? "calls.txt"); const CAP = 1800;
// A money limit across every arm: each server keeps its own total in spend/, all are added before a call. Dollars a million: 1.50 in, 0.15 cached, 9 out.
const USD = Number(Deno.env.get("TRIAL_USD") ?? "0"); let mineUsd = 0; const ME = `spend/${Date.now()}-${PORT}`; Deno.mkdirSync("spend", { recursive: true });
const spent = () => [...Deno.readDirSync("spend")].reduce((t, f) => t + (Number(Deno.readTextFileSync("spend/" + f.name)) || 0), 0);
const pay = (u: any) => { if (!u) return; const c = u.cachedContentTokenCount ?? 0; mineUsd += ((u.promptTokenCount - c) * 1.5 + c * 0.15 + ((u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0)) * 9) / 1e6; Deno.writeTextFileSync(ME, String(mineUsd)); };
const n0 = () => { try { return Number(Deno.readTextFileSync(COUNT)) || 0 } catch { return 0 } };
let cur: any = null;
const rf = globalThis.fetch;
globalThis.fetch = (async (input: any, init?: any) => {
  const url = typeof input === "string" ? input : input.url;
  if (url.includes("generativelanguage")) {
    if (VAR === 'capture') { const b = JSON.parse(init.body); if (b.systemInstruction) Deno.writeTextFileSync(OUT + '.b', JSON.stringify({ said: cur?.said, b }) + '\n', { append: true }); return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Okay, noted for today.' }] }, finishReason: 'STOP' }] }), { headers: { 'Content-Type': 'application/json' } }) }
    let hk = ""; { const b0 = JSON.parse(init.body); if (!b0.systemInstruction && (b0.generationConfig?.maxOutputTokens ?? 99) <= 20) { const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(init.body)); hk = "hc/" + [...new Uint8Array(d)].slice(0, 10).map(x => x.toString(16)).join(""); try { const t = Deno.readTextFileSync(hk); cur?.calls.push({ kind: "edit-cached" }); await new Promise(x => setTimeout(x, 900)); return new Response(t, { headers: { "Content-Type": "application/json" } }); } catch { /* not yet */ } } }
    const n = n0() + 1; if (n > CAP) return new Response("{}", { status: 429 });
    if (spent() >= USD) { cur?.layers.push("BUDGET STOP"); return new Response("{}", { status: 402 }); }
    Deno.writeTextFileSync(COUNT, String(n));
    const u = new URL(url); u.searchParams.delete("key");
    let b = JSON.parse(init.body);
    const t0 = Date.now(); let r: Response | null = null;
    for (let i = 0; i < 3; i++) { r = await rf(u.toString(), { ...init, body: JSON.stringify(b), headers: { "Content-Type": "application/json", "x-goog-api-key": "dummy" } }); if (r.status !== 503 && r.status !== 429) break; await new Promise(x => setTimeout(x, 2500)); }
    const d = await r!.clone().json().catch(() => null);
    pay(d?.usageMetadata);
    const parts = d?.candidates?.[0]?.content?.parts ?? [];
    const last = b.contents?.at(-1)?.parts?.at(-1)?.text ?? "";
    cur?.calls.push({ shape: parts.map((p: any) => [Object.keys(p).join("+"), p.thought === true, (p.text ?? "").length]), kind: b.systemInstruction ? "coach" : "edit", ms: Date.now() - t0, status: r!.status, asked: /^\(System/.test(last) ? last.slice(0, 160) : undefined, text: parts.map((p: any) => p.text ?? "").join("").slice(0, 900), call: parts.filter((p: any) => p.functionCall).map((p: any) => p.functionCall), u: d?.usageMetadata && { p: d.usageMetadata.promptTokenCount, c: d.usageMetadata.cachedContentTokenCount ?? 0, o: d.usageMetadata.candidatesTokenCount ?? 0, t: d.usageMetadata.thoughtsTokenCount ?? 0 }, err: r!.ok ? undefined : JSON.stringify(d).slice(0, 300) });
    if (hk && r!.ok && d) Deno.writeTextFileSync(hk, JSON.stringify(d));
    return r!;
  }
  if (url.startsWith("http://fake-supabase")) return new Response("[]", { headers: { "Content-Type": "application/json" } });
  return rf(input, init);
}) as any;
Deno.env.set("GEMINI_KEY", "x"); Deno.env.set("SUPABASE_URL", "http://fake-supabase"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "k");
const say = console.log; const note = (...a: unknown[]) => { const s = a.map(x => typeof x === "string" ? x : JSON.stringify(x)).join(" "); if (cur && !/^(timing|usage)/.test(s)) cur.layers.push(s.slice(0, 400)); };
console.log = note; console.error = note;
let handler: any = null; const realServe = Deno.serve;
(Deno as any).serve = (h: any) => { handler = h; return {} as any; };
await import(`file://${ROOT}/supabase/functions/chat-gemini/index.ts`);
(Deno as any).serve = realServe;
let i = 0;
realServe({ port: PORT, onListen: () => say("up") }, async (req: Request) => {
  if (req.method !== "POST") return handler(req);
  const raw = await req.text(); const body = JSON.parse(raw);
  if (body.mode) return new Response(JSON.stringify({ reply: null, model: "x", summary: null }), { headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } });
  cur = { said: body.message, refused: body.tool_refused, hist: body.history?.length, calls: [], layers: [] }; const t0 = Date.now();
  const h = new Headers({ "Content-Type": "application/json", "x-forwarded-for": `10.3.${i >> 8}.${i++ & 255}` });
  if (body.context) body.context.profile_id = `00000000-0000-4000-8000-${String(100000000000 + i + Date.now() % 1e9).slice(0, 12)}`;
  const r: Response = await handler(new Request("http://x/", { method: "POST", headers: h, body: JSON.stringify(body) }));
  const rt = await r.text(); const mine = cur; mine.ms = Date.now() - t0; mine.status = r.status; try { mine.body = JSON.parse(rt) } catch { mine.body = rt }
  Deno.writeTextFileSync(OUT, JSON.stringify(mine) + "\n", { append: true });
  if (Deno.env.get("DUMP_CTX")) Deno.writeTextFileSync(OUT + ".req", raw);
  return new Response(rt, { status: r.status, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*" } });
});
