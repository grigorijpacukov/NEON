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

    await loadReports();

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

async function loadReports() {
  const host=document.querySelector("#reportsList");
  if(!host)return;
  const {data,error}=await db.from("user_reports").select("id,reporter_id,reported_user_id,reason,details,message_id,status,created_at").order("created_at",{ascending:false}).limit(50);
  if(error){host.textContent="Не удалось загрузить жалобы: "+error.message;return;}
  if(!data?.length){host.textContent="Новых жалоб нет.";return;}
  const labels={spam:"Спам",scam:"Мошенничество",harassment:"Оскорбления или угрозы",inappropriate:"Неприемлемый контент",other:"Другое"};
  host.innerHTML=data.map(r=>'<article class="report-item"><b>'+labels[r.reason]+'</b><small>На пользователя: '+r.reported_user_id+'</small><small>Отправитель жалобы: '+r.reporter_id+'</small><small>'+new Date(r.created_at).toLocaleString("ru-RU")+' · '+r.status+'</small><p>'+String(r.details||"Без дополнительных сведений").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))+'</p>'+(r.status==="open"?'<button class="secondary" type="button" data-report-id="'+r.id+'">Отметить рассмотренной</button>':'')+'</article>').join("");
  host.querySelectorAll("[data-report-id]").forEach(btn=>btn.addEventListener("click",async()=>{btn.disabled=true;const {error}=await db.from("user_reports").update({status:"reviewed"}).eq("id",btn.dataset.reportId);if(error){btn.disabled=false;alert("Не удалось обновить жалобу: "+error.message);return;}loadReports();}));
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
