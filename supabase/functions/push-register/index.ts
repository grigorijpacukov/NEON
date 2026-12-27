import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const ALLOWED_PUSH_HOSTS = [
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "push.apple.com",
  "notify.windows.com",
];

function isAllowedPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443" || url.hash) return false;
    const host = url.hostname.toLowerCase().replace(/\.$/, "");
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[?::1\]?)/i.test(host)) return false;
    return ALLOWED_PUSH_HOSTS.some((domain) => host === domain || host.endsWith("." + domain));
  } catch {
    return false;
  }
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");

async function getOrCreateVapid(admin: any) {
  const { data, error } = await admin.rpc("neon_get_push_secrets");
  if (error) throw new Error("Could not read push configuration");
  const current = data as { neon_vapid_public_key?: string; neon_vapid_private_key?: string } | null;
  if (current?.neon_vapid_public_key && current?.neon_vapid_private_key) {
    return { publicKey: current.neon_vapid_public_key, privateKey: current.neon_vapid_private_key };
  }
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const publicBytes = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const privateJwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  if (!privateJwk.d) throw new Error("Could not export VAPID private key");
  const publicKey = b64url(publicBytes);
  const privateKey = privateJwk.d;
  const { error: saveError } = await admin.rpc("neon_set_push_vapid_keys", {
    p_public_key: publicKey,
    p_private_key: privateKey,
    p_subject: "mailto:admin@neon-messenger.app",
  });
  if (saveError) throw new Error("Could not save VAPID configuration");
  return { publicKey, privateKey };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });

  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });

  let body: any;
  try { body = await req.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400, headers: cors }); }
  const admin = createClient(url, service);

  try {
    const vapid = await getOrCreateVapid(admin);
    if (body.action === "config") return Response.json({ ok: true, publicKey: vapid.publicKey }, { headers: cors });
    if (body.action === "remove") {
      if (typeof body.endpoint !== "string") return Response.json({ error: "Invalid endpoint" }, { status: 400, headers: cors });
      const { error } = await admin.from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", body.endpoint);
      if (error) return Response.json({ error: "Could not remove subscription" }, { status: 500, headers: cors });
      return Response.json({ ok: true }, { headers: cors });
    }

    const s = body.subscription;
    if (!s || !isAllowedPushEndpoint(s.endpoint) || typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") {
      return Response.json({ error: "Unsupported push subscription endpoint" }, { status: 400, headers: cors });
    }
    const { error } = await admin.from("push_subscriptions").upsert({
      user_id: user.id, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth,
      updated_at: new Date().toISOString(),
    }, { onConflict: "endpoint" });
    if (error) return Response.json({ error: "Could not save subscription" }, { status: 500, headers: cors });
    return Response.json({ ok: true, publicKey: vapid.publicKey }, { headers: cors });
  } catch (error) {
    console.error("Push registration failed", error);
    return Response.json({ error: "Push configuration is unavailable" }, { status: 503, headers: cors });
  }
});
