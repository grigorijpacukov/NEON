import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split(".")[1];
  if (!part) throw new Error("Invalid access token");
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  return JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=")));
}

async function listAllFiles(admin: any, bucket: string, prefix: string): Promise<string[]> {
  const files: string[] = [];
  let offset = 0;
  while (true) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, {
      limit: 100,
      offset,
      sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error("Storage listing failed");
    if (!data?.length) break;
    for (const item of data) {
      const path = prefix ? prefix + "/" + item.name : item.name;
      if (item.id === null) files.push(...await listAllFiles(admin, bucket, path));
      else files.push(path);
    }
    if (data.length < 100) break;
    offset += data.length;
  }
  return files;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405, headers: cors });

  const authorization = req.headers.get("Authorization") || "";
  const accessToken = authorization.replace(/^Bearer\s+/i, "");
  if (!accessToken) return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anon || !service) return Response.json({ error: "Server is not configured" }, { status: 503, headers: cors });

  const userClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);
  if (userError || !userData.user) return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });

  let claims: Record<string, unknown>;
  try { claims = decodeJwtPayload(accessToken); }
  catch { return Response.json({ error: "Invalid session" }, { status: 401, headers: cors }); }
  const authTime = Number(claims.auth_time || 0);
  if (!authTime || Math.floor(Date.now() / 1000) - authTime > 15 * 60) {
    return Response.json({ error: "For security, sign in again before deleting your account." }, { status: 403, headers: cors });
  }

  let body: any;
  try { body = await req.json(); }
  catch { return Response.json({ error: "Invalid JSON" }, { status: 400, headers: cors }); }
  if (body?.confirmation !== "DELETE") return Response.json({ error: "Confirmation required" }, { status: 400, headers: cors });

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const userId = userData.user.id;

  // Deleting auth.users cascades through the application's user-owned rows.
  // Storage objects are outside Postgres FK cascades and are cleaned separately.
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId);
  if (deleteError) return Response.json({ error: "Account deletion failed. No success was reported." }, { status: 500, headers: cors });

  let storageCleanupPending = false;
  for (const bucket of ["neon-avatars", "neon-chat-files", "neon-stories"]) {
    try {
      const paths = await listAllFiles(admin, bucket, userId);
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
        if (error) throw new Error("Storage removal failed");
      }
    } catch (error) {
      storageCleanupPending = true;
      console.error("Account storage cleanup requires follow-up", bucket, error);
    }
  }

  return Response.json({ ok: true, storage_cleanup_pending: storageCleanupPending }, { headers: cors });
});
