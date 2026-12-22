const SUPABASE_URL = "https://jqxaqqikervjyvizfnmn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_rONnRhh62frS0AcpuOjfKQ_-5xg8BDj";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const grid = document.querySelector("#adminGrid");
const errorBox = document.querySelector("#adminError");
const updated = document.querySelector("#updated");
const refreshButton = document.querySelector("#refresh");
let statsRequestInFlight = false;
let statsTimer = null;

function showError(message) {
  grid.innerHTML = "";
  errorBox.textContent = message;
}

async function loadStats() {
  if (statsRequestInFlight || document.visibilityState === "hidden") return;
  statsRequestInFlight = true;
  refreshButton.disabled = true;
  errorBox.textContent = "Обновляем статистику…";

  try {
    const { data: { session }, error: sessionError } = await db.auth.getSession();
    if (sessionError || !session) {
      showError("Сначала войди в NEON под аккаунтом администратора.");
      return;
    }

    const { data, error } = await db.functions.invoke("admin-stats", { method: "GET" });
    if (error || !data || data.error) {
      showError(data?.error === "Forbidden"
        ? "Доступ запрещён. Этот раздел доступен только владельцу NEON."
        : (data?.error || error?.message || "Не удалось загрузить статистику. Проверь соединение и обнови страницу."));
      return;
    }

    const cards = [
      ["Всего зарегистрировано", data.totalUsers],
      ["Новые за сегодня", data.today],
      ["Новые за 7 дней", data.last7Days],
      ["Сейчас онлайн*", data.onlineUsers],
      ["Активны за 24 часа", data.active24h],
      ["Всего сообщений", data.messagesTotal]
    ];
    grid.innerHTML = cards.map(([label, value]) =>
      `<div class="stat"><small>${label}</small><strong>${Number(value ?? 0).toLocaleString("ru-RU")}</strong></div>`
    ).join("");
    errorBox.textContent = "";
    updated.textContent = "Обновлено: " + new Date(data.updatedAt || Date.now()).toLocaleString("ru-RU") + " · автообновление каждые 10 секунд";
  } catch (err) {
    showError("Ошибка загрузки статистики: " + (err?.message || "неизвестная ошибка"));
  } finally {
    statsRequestInFlight = false;
    refreshButton.disabled = false;
  }
}

function startAutoRefresh() {
  if (statsTimer) clearInterval(statsTimer);
  statsTimer = setInterval(loadStats, 10000);
}

refreshButton.addEventListener("click", loadStats);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") loadStats();
});
window.addEventListener("online", loadStats);

loadStats();
startAutoRefresh();
