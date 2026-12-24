(() => {
  const box = document.querySelector("#reportsList");
  const status = document.querySelector("#reportsError");
  if (!box || !status || !window.supabase) return;
  const client = window.supabase.createClient(
    "https://jqxaqqikervjyvizfnmn.supabase.co",
    "sb_publishable_rONnRhh62frS0AcpuOjfKQ_-5xg8BDj"
  );
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch])
  );
  async function loadReports() {
    const { data, error } = await client.functions.invoke("admin-review-reports", {
      body: { action: "list" }
    });
    if (error || !data?.ok) {
      status.textContent = "Не удалось загрузить жалобы. Проверь развёртывание функции.";
      box.textContent = "";
      return;
    }
    const names = { spam: "Спам", harassment: "Травля", threats: "Угрозы", illegal_content: "Незаконный контент", impersonation: "Выдача себя за другого", other: "Другое" };
    const states = { pending: "Новая", reviewing: "На рассмотрении", resolved: "Решена", rejected: "Отклонена" };
    const rows = data.reports || [];
    box.innerHTML = rows.length ? rows.map(row =>
      '<article class="ticket" data-id="' + escapeHtml(row.id) + '">' +
      '<b>' + escapeHtml(names[row.category] || row.category) + '</b><br><small>' +
      escapeHtml(states[row.status] || row.status) + ' · ' + new Date(row.created_at).toLocaleString("ru-RU") +
      '</small><p>Автор: ' + escapeHtml(row.reporter_id) + '<br>Аккаунт: ' +
      escapeHtml(row.reported_user_id || "не указан") + '</p><p>' +
      escapeHtml(row.description || "Описание не добавлено") + '</p>' +
      '<select class="report-status"><option value="reviewing">На рассмотрении</option><option value="resolved">Решена</option><option value="rejected">Отклонена</option></select>' +
      '<button class="primary report-save" type="button">Сохранить</button></article>'
    ).join("") : '<p class="muted">Жалоб пока нет.</p>';
    box.querySelectorAll(".report-save").forEach(button => button.addEventListener("click", async () => {
      const card = button.closest("[data-id]");
      button.disabled = true;
      const { data: result, error: updateError } = await client.functions.invoke("admin-review-reports", {
        body: { action: "update", id: card.dataset.id, status: card.querySelector(".report-status").value }
      });
      button.disabled = false;
      if (updateError || !result?.ok) {
        status.textContent = "Не удалось обновить жалобу.";
        return;
      }
      status.textContent = "Статус жалобы обновлён.";
      loadReports();
    }));
    status.textContent = "";
  }
  loadReports();
})();