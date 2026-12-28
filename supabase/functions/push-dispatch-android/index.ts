import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const enc = (s: string) => new TextEncoder().encode(s);
const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

function pemBytes(pem: string) {
  return Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s/g, "")), c => c.charCodeAt(0));
}

async function accessToken(sa: any) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claim = b64url(enc(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })));
  const unsigned = head + "." + claim;
  const key = await crypto.subtle.importKey(
    "pkcs8", pemBytes(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc(unsigned)));
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: unsigned + "." + b64url(sig),
    }),
  });
  const data = await response.json();
  if (!response.ok || !data.access_token) throw new Error("Google OAuth failed");
  return data.access_token as string;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return Response.json({ error: "Server is not configured" }, { status: 503 });

  const admin = createClient(url, service);
  const { data: secrets, error: secretError } = await admin.rpc("neon_get_push_secrets");
  const expected = secrets?.neon_push_webhook_secret;
  if (secretError || !expected || req.headers.get("x-neon-hook-secret") !== expected) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let payload: any;
  try { payload = await req.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  const row = payload?.record;
  const table = payload?.table;
  const isCall = table === "call_signals";
  if (isCall) {
    if (row?.event_type !== "offer" || !row?.callee_id || !row?.caller_id || !row?.payload?.session_id) {
      return Response.json({ ok: true, skipped: true });
    }
  } else if (!row?.sender_id || !["messages", "chat_group_messages"].includes(table)) {
    return Response.json({ ok: true, skipped: true });
  }

  let recipientIds: string[] = [];
  if (isCall) {
    recipientIds = [row.callee_id];
  } else if (table === "messages") {
    if (!row.recipient_id || row.sender_id === row.recipient_id) return Response.json({ ok: true, skipped: true });
    recipientIds = [row.recipient_id];
  } else {
    if (!row.group_id) return Response.json({ ok: true, skipped: true });
    const { data: members, error } = await admin.from("chat_group_members")
      .select("user_id").eq("group_id", row.group_id).neq("user_id", row.sender_id);
    if (error) return Response.json({ error: "Could not load group members" }, { status: 500 });
    recipientIds = [...new Set((members || []).map((m: any) => m.user_id).filter(Boolean))];
  }
  if (!recipientIds.length) return Response.json({ ok: true, sent: 0 });

  const raw = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
  if (!raw) return Response.json({ error: "FCM is not configured" }, { status: 503 });
  let sa: any;
  try { sa = JSON.parse(raw); } catch { return Response.json({ error: "Invalid FCM service account secret" }, { status: 503 }); }
  const project = sa.project_id;
  if (!project || !sa.client_email || !sa.private_key) {
    return Response.json({ error: "Incomplete FCM service account" }, { status: 503 });
  }

  const { data: devices, error } = await admin.from("push_devices")
    .select("id,token").in("user_id", recipientIds);
  if (error) return Response.json({ error: "Could not load devices" }, { status: 500 });
  if (!devices?.length) return Response.json({ ok: true, sent: 0 });

  let bearer: string;
  try { bearer = await accessToken(sa); }
  catch (e) { console.error("FCM auth failed", e); return Response.json({ error: "FCM authentication failed" }, { status: 502 }); }

  let sent = 0;
  const stale: string[] = [];
  for (const device of devices) {
    const title = isCall
      ? (row.payload.kind === "video" ? "Входящий видеозвонок NEON" : "Входящий звонок NEON")
      : (table === "chat_group_messages" ? "Новое сообщение в группе NEON" : "Новое сообщение NEON");
    const body = isCall ? "Вам звонят. Нажмите, чтобы открыть NEON." : "Вам пришло новое сообщение.";
    const data = isCall ? {
      type: "call",
      url: "/?neonCall=1",
      session_id: String(row.payload.session_id),
      kind: row.payload.kind === "video" ? "video" : "audio",
    } : { type: "message", url: "/" };
    const res = await fetch("https://fcm.googleapis.com/v1/projects/" + project + "/messages:send", {
      method: "POST",
      headers: { authorization: "Bearer " + bearer, "content-type": "application/json" },
      body: JSON.stringify({
        message: {
          token: device.token,
          notification: { title, body },
          data,
          android: { priority: "high", notification: { channel_id: isCall ? "neon_calls" : "neon_messages", sound: "default", click_action: "OPEN_NEON" } },
        },
      }),
    });
    if (res.ok) sent++;
    else {
      const errorBody = await res.json().catch(() => ({}));
      const code = errorBody?.error?.details?.find((d: any) => d["@type"]?.includes("FcmError"))?.errorCode;
      if (code === "UNREGISTERED" || code === "INVALID_ARGUMENT") stale.push(device.id);
      else console.error("FCM send failed", res.status, code || "unknown");
    }
  }
  if (stale.length) await admin.from("push_devices").delete().in("id", stale);
  return Response.json({ ok: true, sent, removed: stale.length });
});