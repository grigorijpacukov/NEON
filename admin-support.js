const SUPABASE_URL="https://jqxaqqikervjyvizfnmn.supabase.co",SUPABASE_PUBLISHABLE_KEY="sb_publishable_rONnRhh62frS0AcpuOjfKQ_-5xg8BDj",ADMIN_ID="02d25657-e83a-4064-8a08-a11bc214f732";
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY),$=s=>document.querySelector(s);
const labels={open:"Открыто",in_progress:"В работе",answered:"Есть ответ",closed:"Закрыто"};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
async function load(){
 const {data:{session}}=await db.auth.getSession();if(!session){$("#error").textContent="Войди в NEON под аккаунтом владельца.";$("#list").textContent="";return;}
 if(session.user.id!==ADMIN_ID){$("#error").textContent="Доступ запрещён.";$("#list").textContent="";return;}
 const {data,error}=await db.from("support_tickets").select("id,user_id,category,subject,message,status,admin_reply,created_at").order("created_at",{ascending:false}).limit(100);
 if(error){$("#error").textContent="Не удалось получить обращения. Проверь SQL-настройку поддержки в Supabase.";$("#list").textContent="";return;}
 $("#error").textContent="";
 $("#list").innerHTML=data.length?data.map(t=>'<article class="ticket" data-id="'+t.id+'"><b>'+esc(t.subject)+'</b><br><small>'+esc(t.category)+' · '+esc(t.user_id)+' · '+new Date(t.created_at).toLocaleString("ru-RU")+'</small><p>'+esc(t.message)+'</p><label>Статус<select class="status"><option value="open" '+(t.status==="open"?"selected":"")+'>Открыто</option><option value="in_progress" '+(t.status==="in_progress"?"selected":"")+'>В работе</option><option value="answered" '+(t.status==="answered"?"selected":"")+'>Есть ответ</option><option value="closed" '+(t.status==="closed"?"selected":"")+'>Закрыто</option></select></label><label>Ответ<textarea class="reply">'+esc(t.admin_reply||"")+'</textarea></label><button class="primary save">Сохранить ответ</button></article>').join(""):'<p class="muted">Новых обращений пока нет.</p>';
 document.querySelectorAll(".ticket .save").forEach(button=>button.addEventListener("click",async()=>{const card=button.closest(".ticket"),id=card.dataset.id;button.disabled=true;const {error}=await db.from("support_tickets").update({status:card.querySelector(".status").value,admin_reply:card.querySelector(".reply").value.trim()||null,updated_at:new Date().toISOString()}).eq("id",id);button.disabled=false;if(error){$("#error").textContent="Не удалось сохранить ответ: "+error.message;return;}$("#error").textContent="Ответ сохранён.";load();}));
}
load();