import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const GROUP_ID = Deno.env.get("TELEGRAM_GROUP_ID") ?? "";
const WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
const SETUP_SECRET = Deno.env.get("TELEGRAM_SETUP_SECRET") ?? "";
const FUNCTION_URL = "https://jqxaqqikervjyvizfnmn.supabase.co/functions/v1/kuzbass-news-bot";

async function telegram(method: string, body: Record<string, unknown>) {
  const response = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || !result.ok) throw new Error(result.description ?? "Telegram API error");
  return result;
}

function displayName(from: any): string {
  const name = [from?.first_name, from?.last_name].filter(Boolean).join(" ") || "Не указано";
  return from?.username ? `${name} (@${from.username})` : name;
}

Deno.serve(async (req: Request) => {
  if (req.method === "GET") return Response.json({ ok: true, service: "kuzbass-news-bot" });

  // One-time/admin setup uses a separate secret in a header, never in the URL.
  if (req.method === "POST" && SETUP_SECRET && req.headers.get("x-neon-setup-secret") === SETUP_SECRET) {
    if (!TOKEN || !WEBHOOK_SECRET) return new Response("Server is not configured", { status: 503 });
    try {
      const result = await telegram("setWebhook", {
        url: FUNCTION_URL, secret_token: WEBHOOK_SECRET,
        allowed_updates: ["message"], drop_pending_updates: false,
      });
      return Response.json({ ok: true, webhook: result });
    } catch {
      return Response.json({ ok: false, error: "Webhook setup failed" }, { status: 500 });
    }
  }

  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  if (!TOKEN || !GROUP_ID || !WEBHOOK_SECRET) return new Response("Server is not configured", { status: 503 });
  if (req.headers.get("x-telegram-bot-api-secret-token") !== WEBHOOK_SECRET) return new Response("Unauthorized", { status: 401 });

  try {
    const update = await req.json();
    const message = update?.message;
    if (!message?.chat || message.chat.type !== "private") return new Response("ok");
    const chatId = message.chat.id;
    const from = message.from ?? {};
    const sender = displayName(from);
    const date = new Date((message.date ?? Math.floor(Date.now() / 1000)) * 1000)
      .toLocaleString("ru-RU", { timeZone: "Asia/Kemerovo" });
    const caption = message.text ?? message.caption ?? "";
    const header = `📩 НОВАЯ НОВОСТЬ\nОт: ${sender}\nTelegram ID: ${from.id ?? "—"}\nПолучено: ${date}${caption ? `\n\nТекст/подпись: ${caption.slice(0, 2500)}` : ""}`;

    if (message.text?.startsWith("/start")) {
      await telegram("sendMessage", { chat_id: chatId, text: "Здравствуйте! Это бот редакции «КУЗБАСС | НАШ ГОРОД». Отправьте сюда текст новости, фото или видео. Материал будет передан редакции на проверку." });
      return new Response("ok");
    }
    if (message.text?.startsWith("/help") || message.text?.startsWith("/sendnews")) {
      await telegram("sendMessage", { chat_id: chatId, text: "Пришлите сообщение с новостью. Можно приложить фотографии или видео. Не отправляйте заведомо ложную информацию и указывайте место и примерное время события." });
      return new Response("ok");
    }
    const hasContent = Boolean(message.text || message.photo || message.video || message.document || message.voice || message.audio);
    if (!hasContent) {
      await telegram("sendMessage", { chat_id: chatId, text: "Пока принимаю текст, фотографии и видео. Отправьте материал одним сообщением." });
      return new Response("ok");
    }
    await telegram("sendMessage", { chat_id: GROUP_ID, text: header });
    await telegram("copyMessage", { chat_id: GROUP_ID, from_chat_id: chatId, message_id: message.message_id });
    await telegram("sendMessage", { chat_id: chatId, text: "✅ Спасибо! Новость получена и передана редакции. После проверки мы решим, публиковать ли её." });
    return new Response("ok");
  } catch (error) {
    console.error("Telegram update failed:", error);
    return new Response("Processing failed", { status: 500 });
  }
});
