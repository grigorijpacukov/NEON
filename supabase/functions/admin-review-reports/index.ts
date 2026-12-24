import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ADMIN_ID = "02d25657-e83a-4064-8a08-a11bc214f732";
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return Response.json({ error: "Server is not configured" }, { status: 503, headers: cors });

  const authClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: authError } = await authClient.auth.getUser(token);
  if (authError || userData.user?.id !== ADMIN_ID) {
    return Response.json({ error: "Forbidden" }, { status: 403, headers: cors });
  }

  let body: any;
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON" }, { status: 400, headers: cors }); }

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  if (body?.action === "list") {
    const { data, error } = await admin.from("user_reports")
      .select("id,reporter_id,reported_user_id,message_id,category,description,status,created_at,reviewed_at")
      .order("created_at", { ascending: false }).limit(100);
    if (error) return Response.json({ error: "Could not load reports" }, { status: 500, headers: cors });
    return Response.json({ ok: true, reports: data || [] }, { headers: cors });
  }

  if (body?.action === "update") {
    const id = String(body.id || "");
    const status = String(body.status || "");
    if (!/^[0-9a-f-]{36}$/i.test(id) || !["reviewing", "resolved", "rejected"].includes(status)) {
      return Response.json({ error: "Invalid report update" }, { status: 400, headers: cors });
    }
    const { error } = await admin.from("user_reports")
      .update({ status, reviewed_at: new Date().toISOString() }).eq("id", id);
    if (error) return Response.json({ error: "Could not update report" }, { status: 500, headers: cors });
    return Response.json({ ok: true }, { headers: cors });
  }

  return Response.json({ error: "Unknown action" }, { status: 400, headers: cors });
});
