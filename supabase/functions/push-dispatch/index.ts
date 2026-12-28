import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-neon-hook-secret", "Access-Control-Allow-Methods": "POST, OPTIONS" };

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });

  const url = Deno.env.get("SUPABASE_URL")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(url, service);

  const { data: secrets, error: secretError } = await admin.rpc("neon_get_push_secrets");
  const expected = secrets?.neon_push_webhook_secret;
  if (secretError || !expected || req.headers.get("x-neon-hook-secret") !== expected) {
    return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });
  }

  let payload: any;
  try { payload = await req.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400, headers: cors }); }
  const row = payload?.record;
  const table = payload?.table;
  const isCall = table === "call_signals";
  if (isCall) {
    if (row?.event_type !== "offer" || !row?.callee_id || !row?.caller_id || !row?.payload?.session_id) {
      return Response.json({ ok: true, skipped: true }, { headers: cors });
    }
  } else if (!row?.sender_id || !["messages", "chat_group_messages"].includes(table)) {
    return Response.json({ ok: true, skipped: true }, { headers: cors });
  }

  let recipientIds: string[] = [];
  if (isCall) {
    recipientIds = [row.callee_id];
  } else if (table === "messages") {
    if (!row.recipient_id || row.sender_id === row.recipient_id) return Response.json({ ok: true, skipped: true }, { headers: cors });
    recipientIds = [row.recipient_id];
  } else {
    if (!row.group_id) return Response.json({ ok: true, skipped: true }, { headers: cors });
    const { data: members, error } = await admin.from("chat_group_members")
      .select("user_id").eq("group_id", row.group_id).neq("user_id", row.sender_id);
    if (error) return Response.json({ error: "Could not load group members" }, { status: 500, headers: cors });
    recipientIds = [...new Set((members || []).map((m: any) => m.user_id).filter(Boolean))];
  }

  if (!recipientIds.length) return Response.json({ ok: true, sent: 0 }, { headers: cors });
  const { data: subscriptions, error } = await admin.from("push_subscriptions")
    .select("id,user_id,endpoint,p256dh,auth").in("user_id", recipientIds);
  if (error) return Response.json({ error: "Could not load subscriptions" }, { status: 500, headers: cors });

  const publicKey = secrets?.neon_vapid_public_key;
  const privateKey = secrets?.neon_vapid_private_key;
  const subject = secrets?.neon_vapid_subject || "mailto:admin@neon-messenger.app";
  if (!publicKey || !privateKey) return Response.json({ error: "VAPID is not configured" }, { status: 503, headers: cors });

  webpush.setVapidDetails(subject, publicKey, privateKey);
  const sessionId = isCall ? String(row.payload.session_id) : null;
  const callKind = isCall && row.payload.kind === "video" ? "video" : "audio";
  const message = JSON.stringify(isCall ? {
    type: "call",
    title: callKind === "video" ? "Входящий видеозвонок NEON" : "Входящий звонок NEON",
    body: "Вам звонят. Нажмите, чтобы открыть NEON.",
    url: "./?neonCall=1",
    tag: "neon-call-" + sessionId,
    session_id: sessionId,
    kind: callKind,
  } : {
    type: "message",
    title: table === "chat_group_messages" ? "Новое сообщение в группе NEON" : "Новое сообщение NEON",
    body: "Вам пришло новое сообщение.",
    url: "./",
    tag: table === "chat_group_messages" ? "neon-group-message" : "neon-message",
  });

  let sent = 0;
  const stale: string[] = [];
  for (const sub of subscriptions || []) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        message,
        { TTL: isCall ? 45 : 60 },
      );
      sent++;
    } catch (e) {
      const status = (e as any)?.statusCode;
      if (status === 404 || status === 410) stale.push(sub.id);
      else console.error("Push delivery failed", status || "unknown");
    }
  }
  if (stale.length) await admin.from("push_subscriptions").delete().in("id", stale);
  return Response.json({ ok: true, sent, removed: stale.length }, { headers: cors });
});