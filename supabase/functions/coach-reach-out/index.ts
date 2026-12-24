import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import type * as webpush from "jsr:@negrel/webpush@0.5.0";
import { runReachOut, COACH_SENDER, type ReachOutDeps, type PushSubscriptionRow } from "../_shared/reach-out.ts";
import { reachOutReads } from "../_shared/reach-out-reads.ts";
import { pushServer, publicKey, sendPush } from "../_shared/push.ts";
import { coachMessageLine } from "../_shared/gemini.ts";
import { isMissingColumnError } from "../_shared/missing-column.ts";

// ---------------------------------------------------------------------------
// coach-reach-out — the coach, when the app is shut.
//
// Slice 3 of docs/plans/the-coach-can-reach-you.md, reshaped by his brief of
// 22 Dec 2026, "Coach messages that actually coach".
//
// Two doors, nothing else:
//   GET  ?vapid  — the public half of the push key, which a phone needs to
//                  subscribe. Public by design; the private half never leaves.
//   POST         — one run of the loop, called hourly by pg_cron through
//                  pg_net. Refused without the shared secret, because anyone
//                  could otherwise make the app notify everybody on demand.
//                  With {"test": "<profile id>"} it sends that person's
//                  phones one test push instead, and records nothing.
//
// ALL THE DECIDING IS IN _shared/coach-decide.ts (the app's own file, copied), run by _shared/reach-out.ts, which
// test:reach-out drives end to end with a fake clock, database and push service; the reads are
// _shared/reach-out-reads.ts. This file only wires the real ones, so it holds no rule a gate cannot see.
//
// Secrets it needs, set per project (the handover prompt):
//   VAPID_KEYS         — the JSON scripts/generate-vapid-keys.mjs prints
//   REACH_OUT_SECRET   — the same value stored in Vault as reach_out_secret
//   VAPID_CONTACT      — a mailto: the push services can reach if it misbehaves
// ---------------------------------------------------------------------------

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

/** One PostgREST read with the service key. Throws on a non-2xx, so the loop's per-person catch sees it. */
async function rest<T>(path: string): Promise<T> {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
  });
  if (!res.ok) throw new Error(`${path.split("?")[0]} ${res.status}: ${await res.text()}`);
  return await res.json() as T;
}

async function restWrite(method: "POST" | "DELETE", path: string, body?: unknown): Promise<void> {
  const res = await fetch(`${supabaseUrl}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: serviceKey, Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json", Prefer: "return=minimal",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${method} ${path.split("?")[0]} ${res.status}: ${await res.text()}`);
}

function realDeps(now: Date, appServer: webpush.ApplicationServer): ReachOutDeps {
  return {
    now,
    listSubscriptions: () => rest<PushSubscriptionRow[]>("push_subscriptions?select=id,user_id,endpoint,p256dh,auth,timezone"),

    ...reachOutReads(rest, now),

    // The service worker reads title/body/moment/url/messageId and opens the chat on tap.
    send: (sub, payload) => sendPush(appServer, sub, payload, { topic: "coach" }),

    // THE SAME WORDS IN THE CHAT. Written with the service key, so the
    // person's own id is named on the row itself; the shortcut rides in
    // action_data, which the chat reads for its small button.
    insertChatMessage: async (userId, message) => {
      const res = await fetch(`${supabaseUrl}/rest/v1/chat_messages`, {
        method: "POST",
        headers: {
          apikey: serviceKey, Authorization: `Bearer ${serviceKey}`,
          "Content-Type": "application/json", Prefer: "return=representation",
        },
        body: JSON.stringify({
          profile_id: userId, role: "assistant", content: message.content, status: "complete",
          action_data: { source: "reminder", moment: message.moment, shortcut: message.shortcut, ...(message.chips && message.chips.length > 0 ? { chips: message.chips } : {}), ...(message.detail ? { detail: message.detail } : {}) },
        }),
      });
      if (!res.ok) throw new Error(`POST chat_messages ${res.status}: ${await res.text()}`);
      const rows = await res.json() as { id?: string }[];
      if (!rows[0]?.id) throw new Error("chat_messages insert returned no id");
      return rows[0].id;
    },
    deleteChatMessage: (userId, id) => restWrite("DELETE", `chat_messages?id=eq.${id}&profile_id=eq.${userId}`),
    // BEFORE THE `detail` MIGRATION the row is written without it (the chat row keeps it meanwhile).
    recordMoment: async (userId, moment, chatMessageId, detail) => {
      const row = { user_id: userId, moment, surface: "phone", chat_message_id: chatMessageId };
      try {
        await restWrite("POST", "coach_moment_log", detail ? { ...row, detail } : row);
      } catch (e) {
        if (!detail || !isMissingColumnError({ message: String(e) }, "detail")) throw e;
        await restWrite("POST", "coach_moment_log", row);
      }
    },

    // A 409 is the database refusing the reservation (a unique rule): not an
    // error, an answer — the caller sends nothing. Anything else throws, and the
    // loop skips this person for the hour.
    recordSent: async (userId, date, moment) => {
      const res = await fetch(`${supabaseUrl}/rest/v1/coach_notifications_sent`, {
        method: "POST",
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ user_id: userId, sent_on: date, moment }),
      });
      if (res.status === 409) return false;
      if (!res.ok) throw new Error(`POST coach_notifications_sent ${res.status}: ${await res.text()}`);
      return true;
    },
    unrecordSent: (userId, date, moment) =>
      restWrite("DELETE", `coach_notifications_sent?user_id=eq.${userId}&sent_on=eq.${date}&moment=eq.${encodeURIComponent(moment)}`),
    dropSubscription: (id) => restWrite("DELETE", `push_subscriptions?id=eq.${id}`),
    // THE COACH WRITES IT (her ruling 6 Nov 2026); reminder-writer.ts checks every word.
    writeWithCoach: (prompt) => coachMessageLine(prompt),
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: cors });
  const url = new URL(req.url);

  if (req.method === "GET" && url.searchParams.has("vapid")) {
    try {
      const key = await publicKey();
      return new Response(JSON.stringify({ publicKey: key }), { headers: { ...cors, "Content-Type": "application/json" } });
    } catch (err) {
      return new Response(JSON.stringify({ error: String(err) }), { status: 503, headers: { ...cors, "Content-Type": "application/json" } });
    }
  }

  if (req.method !== "POST") return new Response("Not found", { status: 404, headers: cors });
  const secret = Deno.env.get("REACH_OUT_SECRET");
  if (!secret || req.headers.get("x-reach-out-secret") !== secret) {
    return new Response("Forbidden", { status: 403, headers: cors });
  }

  try {
    const appServer = await pushServer();

    // A TEST PUSH, for proving a real phone buzzes without waiting for a
    // moment to come due. Behind the same secret as the hourly run, so only
    // whoever holds it (the handover session on Ashley's machine) can send
    // one. Not recorded as said: it is not a coaching moment, and it must not
    // use up the day's one notification.
    const body = await req.json().catch(() => ({})) as { test?: unknown };
    if (typeof body.test === "string") {
      if (!/^[0-9a-f-]{36}$/i.test(body.test)) {
        return new Response(JSON.stringify({ error: "test must be a profile id" }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
      }
      const deps = realDeps(new Date(), appServer);
      const devices = await rest<PushSubscriptionRow[]>(`push_subscriptions?user_id=eq.${body.test}&select=id,user_id,endpoint,p256dh,auth,timezone`);
      const outcomes: string[] = [];
      for (const device of devices) {
        outcomes.push(await deps.send(device, { title: COACH_SENDER, body: "Reminders are working on this phone.", moment: "test", url: "/#/tab/chat" }));
      }
      return new Response(JSON.stringify({ test: true, devices: devices.length, outcomes }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    const report = await runReachOut(realDeps(new Date(), appServer));
    console.log("[coach-reach-out]", JSON.stringify(report));
    return new Response(JSON.stringify(report), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (err) {
    console.error("[coach-reach-out] run failed:", err);
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
