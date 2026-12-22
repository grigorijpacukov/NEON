const SUPABASE_URL="https://jqxaqqikervjyvizfnmn.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_rONnRhh62frS0AcpuOjfKQ_-5xg8BDj";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY);
const $=s=>document.querySelector(s);
let currentUser=null;
const categories={problem:"Проблема в работе",account:"Вход и аккаунт",security:"Безопасность",idea:"Предложение",other:"Другое"};
const statusNames={open:"Открыто",in_progress:"В работе",answered:"Есть ответ",closed:"Закрыто"};
function escapeHtml(value){return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function statusText(message){$("#formStatus").textContent=message;}
async function loadTickets(){
 const host=$("#tickets");
 const {data,error}=await db.from("support_tickets").select("id,category,subject,message,status,admin_reply,created_at,updated_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(30);
 if(error){host.textContent="Не удалось загрузить обращения. Проверь настройку таблицы поддержки в Supabase.";console.error(error);return;}
 if(!data.length){host.innerHTML='<p class="muted">Пока обращений нет.</p>';return;}
 host.innerHTML=data.map(t=>'<article class="ticket"><div><b>'+escapeHtml(t.subject)+'</b> <span class="status-pill">'+escapeHtml(statusNames[t.status]||t.status)+'</span></div><small>'+escapeHtml(categories[t.category]||t.category)+' · '+new Date(t.created_at).toLocaleString("ru-RU")+'</small><p>'+escapeHtml(t.message)+'</p>'+(t.admin_reply?'<div class="reply"><b>Ответ NEON:</b><p>'+escapeHtml(t.admin_reply)+'</p></div>':"")+'</article>').join("");
}
async function init(){
 const {data,error}=await db.auth.getSession();
 if(error||!data.session){statusText("Сначала войди в NEON, затем открой поддержку из профиля.");$("#ticketForm").classList.add("hidden");$("#tickets").textContent="Нет активной сессии.";return;}
 currentUser=data.session.user;await loadTickets();
}
$("#ticketForm").addEventListener("submit",async e=>{
 e.preventDefault();const button=$("#ticketForm button[type=submit]");button.disabled=true;statusText("Отправляем…");
 try{const subject=$("#subject").value.trim(),message=$("#message").value.trim();if(!subject||!message)throw new Error("Заполни заголовок и сообщение.");const {error}=await db.from("support_tickets").insert({user_id:currentUser.id,category:$("#category").value,subject,message});if(error)throw error;$("#subject").value="";$("#message").value="";statusText("Обращение отправлено. Команда NEON увидит его в панели поддержки.");await loadTickets();}
 catch(err){statusText("Не удалось отправить: "+(err.message||"ошибка сервера"));}
 finally{button.disabled=false;}
});
init();