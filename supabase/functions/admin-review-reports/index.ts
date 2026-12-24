import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: cors });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\\s+/i, "");
  if (!token) return json({ error: "Unauthorized" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const adminIds = (Deno.env.get("NEON_ADMIN_USER_IDS") || "")
    .split(",").map((id) => id.trim()).filter(Boolean);

  // Fail closed. Admin identity must be configured server-side, never in client metadata.
  if (!url || !anon || !service) return json({ error: "Server is not configured" }, 503);
  if (!adminIds.length) return json({ error: "Admin allowlist is not configured" }, 503);

  const authClient = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: authError } = await authClient.auth.getUser(token);
  const userId = userData.user?.id;
  if (authError || !userId) return json({ error: "Unauthorized" }, 401);
  if (!adminIds.includes(userId)) return json({ error: "Forbidden" }, 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const admin = createClient(url, service, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (body.action === "list") {
    const { data, error } = await admin.from("user_reports")
      .select("id,reporter_id,reported_user_id,message_id,category,description,status,created_at,reviewed_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) return json({ error: "Could not load reports" }, 500);
    return json({ ok: true, reports: data || [] });
  }

  if (body.action === "update") {
    const id = String(body.id || "");
    const status = String(body.status || "");
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["reviewing", "resolved", "rejected"].includes(status)) {
      return json({ error: "Invalid report update" }, 400);
    }
    const { data, error } = await admin.from("user_reports")
      .update({ status, reviewed_at: new Date().toISOString() })
      .eq("id", id).select("id").maybeSingle();
    if (error) return json({ error: "Could not update report" }, 500);
    if (!data) return json({ error: "Report not found" }, 404);
    return json({ ok: true });
  }

  return json({ error: "Unknown action" }, 400);
});
