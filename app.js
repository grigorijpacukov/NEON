const $=s=>document.querySelector(s);
const translations={
 ru:{
  welcome:"ТВОЁ ОБЩЕНИЕ. ТВОИ ПРАВИЛА.",messages:"Сообщения",search:"Поиск чатов",demo:"Демо-режим: сообщения сохраняются только на этом устройстве.",
  online:"был недавно",chats:"Чаты",contacts:"Контакты",profile:"Профиль",type:"Написать сообщение…",empty:"Пока здесь тихо",newName:"Имя нового собеседника:",
  contactsTitle:"Контакты",searchContacts:"Поиск по имени или NEON ID",contactsDemo:"Демо-контакты хранятся только на этом устройстве.",
  noContacts:"Контакты не найдены",addId:"Введи NEON ID нового контакта (например, @alex):",addName:"Как зовут этого человека?",idExists:"Такой NEON ID уже есть в контактах.",
  neonMember:"Участник NEON",writeMessage:"Написать",yourProfile:"Твой профиль NEON",added:"Контакт добавлен!"
 },
 en:{
  welcome:"YOUR CONVERSATIONS. YOUR RULES.",messages:"Messages",search:"Search chats",demo:"Demo mode: messages are stored only on this device.",
  online:"last seen recently",chats:"Chats",contacts:"Contacts",profile:"Profile",type:"Write a message…",empty:"Nothing here yet",newName:"Name of your new chat:",
  contactsTitle:"Contacts",searchContacts:"Search by name or NEON ID",contactsDemo:"Demo contacts are stored only on this device.",
  noContacts:"No contacts found",addId:"Enter the new contact's NEON ID (for example, @alex):",addName:"What is this person's name?",idExists:"This NEON ID is already in your contacts.",
  neonMember:"NEON member",writeMessage:"Message",yourProfile:"Your NEON profile",added:"Contact added!"
 }
};
let lang="ru",active=null,selectedContact=null;
const initial=[
 {id:1,name:"Алекс",letter:"А",preview:"Йо! Как тебе NEON?",messages:[{text:"Йо! Как тебе NEON?",mine:false}]},
 {id:2,name:"Команда NEON",letter:"N",preview:"Здесь появятся обновления проекта",messages:[{text:"Здесь появятся обновления проекта",mine:false}]}
];
const demoContacts=[
 {id:"c1",name:"Алекс",neonId:"@alex_neon",letter:"А"},
 {id:"c2",name:"Кирилл",neonId:"@kirill_neon",letter:"К"},
 {id:"c3",name:"Команда NEON",neonId:"@neon_team",letter:"N"}
];
let chats=JSON.parse(localStorage.getItem("neon_chats")||"null")||initial;
let contacts=JSON.parse(localStorage.getItem("neon_contacts")||"null")||demoContacts;
function save(){localStorage.setItem("neon_chats",JSON.stringify(chats));localStorage.setItem("neon_contacts",JSON.stringify(contacts))}
function applyLang(){
 document.documentElement.lang=lang;
 document.querySelectorAll("[data-i18n]").forEach(el=>{const key=el.dataset.i18n;if(translations[lang][key])el.textContent=translations[lang][key]});
 document.querySelectorAll("[data-placeholder]").forEach(el=>{const key=el.dataset.placeholder;if(translations[lang][key])el.placeholder=translations[lang][key]});
 $("#langBtn").textContent=lang==="ru"?"EN":"RU";
}
function showScreen(name){
 ["home","contacts","contactDetail","conversation","profile"].forEach(id=>$("#"+id).classList.toggle("hidden",id!==name));
 $(".tabs").classList.toggle("hidden",name==="conversation"||name==="contactDetail");
 document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("active",t.dataset.tab===name));
}
function renderChats(){
 const q=$("#search").value.toLowerCase();$("#chatList").innerHTML="";
 const list=chats.filter(c=>c.name.toLowerCase().includes(q));
 if(!list.length)$("#chatList").innerHTML=`<p class="empty">${translations[lang].empty}</p>`;
 list.forEach(c=>{
  const el=document.createElement("div");el.className="chat-item";
  el.innerHTML=`<div class="avatar">${escapeHtml(c.letter)}</div><div class="chat-meta"><b>${escapeHtml(c.name)}</b><p>${escapeHtml(c.preview)}</p></div><span class="time">NEON</span>`;
  el.onclick=()=>openChat(c.id);$("#chatList").append(el);
 });
}
function renderContacts(){
 const q=$("#contactSearch").value.trim().toLowerCase();$("#contactList").innerHTML="";
 const list=contacts.filter(c=>c.name.toLowerCase().includes(q)||c.neonId.toLowerCase().includes(q));
 if(!list.length)$("#contactList").innerHTML=`<p class="empty">${translations[lang].noContacts}</p>`;
 list.forEach(c=>{
  const el=document.createElement("div");el.className="chat-item";
  el.innerHTML=`<div class="avatar">${escapeHtml(c.letter)}</div><div class="chat-meta"><b>${escapeHtml(c.name)}</b><p>${escapeHtml(c.neonId)}</p></div><span class="time">›</span>`;
  el.onclick=()=>openContact(c.id);$("#contactList").append(el);
 });
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function openChat(id){
 active=id;const c=chats.find(x=>x.id===id);if(!c)return;
 $("#peerName").textContent=c.name;$("#peerAvatar").textContent=c.letter;
 showScreen("conversation");renderMessages();
}
function renderMessages(){
 const c=chats.find(x=>x.id===active);if(!c)return;
 $("#messages").innerHTML="";
 c.messages.forEach(m=>{const b=document.createElement("div");b.className="bubble"+(m.mine?" mine":"");b.textContent=m.text;$("#messages").append(b)});
 $("#messages").scrollTop=$("#messages").scrollHeight;
}
function openContact(id){
 selectedContact=contacts.find(c=>c.id===id);if(!selectedContact)return;
 $("#detailName").textContent=selectedContact.name;$("#detailAvatar").textContent=selectedContact.letter;
 $("#detailNameLarge").textContent=selectedContact.name;$("#detailAvatarLarge").textContent=selectedContact.letter;
 $("#detailId").textContent=selectedContact.neonId;$("#detailIdLarge").textContent=selectedContact.neonId;
 showScreen("contactDetail");
}
function startContactChat(){
 if(!selectedContact)return;
 let chat=chats.find(c=>c.contactId===selectedContact.id);
 if(!chat){chat={id:Date.now(),contactId:selectedContact.id,name:selectedContact.name,letter:selectedContact.letter,preview:"",messages:[]};chats.unshift(chat);save();renderChats()}
 openChat(chat.id);
}
$("#back").onclick=()=>{showScreen("home");renderChats()};
$("#contactBack").onclick=()=>{showScreen("contacts");renderContacts()};
$("#messageContact").onclick=startContactChat;
$("#sendForm").onsubmit=e=>{
 e.preventDefault();const input=$("#messageInput"),text=input.value.trim();if(!text||!active)return;
 const c=chats.find(x=>x.id===active);c.messages.push({text,mine:true});c.preview=text;input.value="";save();renderMessages();
};
$("#search").oninput=renderChats;
$("#contactSearch").oninput=renderContacts;
$("#newChat").onclick=()=>{
 const name=prompt(translations[lang].newName);if(!name||!name.trim())return;
 const n=name.trim(),c={id:Date.now(),name:n,letter:n[0].toUpperCase(),preview:"",messages:[]};
 chats.unshift(c);save();renderChats();openChat(c.id);
};
$("#addContact").onclick=()=>{
 let neonId=prompt(translations[lang].addId);if(!neonId)return;
 neonId=neonId.trim().toLowerCase();if(!neonId.startsWith("@"))neonId="@"+neonId;
 if(contacts.some(c=>c.neonId.toLowerCase()===neonId)){alert(translations[lang].idExists);return}
 const name=prompt(translations[lang].addName);if(!name||!name.trim())return;
 const n=name.trim();contacts.unshift({id:"c"+Date.now(),name:n,neonId,letter:n[0].toUpperCase()});save();renderContacts();alert(translations[lang].added);
};
document.querySelectorAll(".tab").forEach(t=>t.onclick=()=>{
 const target=t.dataset.tab;showScreen(target==="chats"?"home":target);
 if(target==="chats")renderChats();if(target==="contacts")renderContacts();
});
$("#langBtn").onclick=()=>{lang=lang==="ru"?"en":"ru";applyLang();renderChats();renderContacts()};
applyLang();renderChats();renderContacts();
// Демо-авторизация: профиль хранится локально. Пароль не сохраняется.
const authUserKey="neon_demo_user";
function showAuth(mode){
 $("#auth").classList.remove("hidden");
 $("#mainApp").classList.add("hidden");
 $("#registerForm").classList.toggle("hidden",mode!=="register");
 $("#loginForm").classList.toggle("hidden",mode!=="login");
 $("#showRegister").classList.toggle("active",mode==="register");
 $("#showLogin").classList.toggle("active",mode==="login");
 $("#authMessage").textContent="";
}
function enterApp(user){
 $("#auth").classList.add("hidden");
 $("#mainApp").classList.remove("hidden");
 const name=user.name||"Гриша";
 const id=user.neonId||"@grisha123";
 const avatar=name.trim().charAt(0).toUpperCase()||"G";
 document.querySelector(".profile-card h2").textContent=name;
 $("#profileNeonId").textContent=id;
 document.querySelector(".profile-avatar").textContent=avatar;
}
$("#showLogin").onclick=()=>showAuth("login");
$("#showRegister").onclick=()=>showAuth("register");
$("#registerForm").onsubmit=e=>{
 e.preventDefault();
 const name=$("#regName").value.trim();
 const contact=$("#regContact").value.trim();
 let neonId=$("#regId").value.trim().toLowerCase();
 const password=$("#regPassword").value;
 if(!neonId.startsWith("@"))neonId="@"+neonId;
 if(!/^[a-z0-9_]{3,24}$/.test(neonId.slice(1))){
  $("#authMessage").textContent="NEON ID: используй 3–24 символа, латинские буквы, цифры и _.";
  return;
 }
 if(password.length<6){$("#authMessage").textContent="Пароль должен содержать минимум 6 символов.";return}
 const user={name,contact,neonId,createdAt:Date.now()};
 localStorage.setItem(authUserKey,JSON.stringify(user));
 $("#authMessage").textContent="Демо-аккаунт создан!";
 enterApp(user);
};
$("#loginForm").onsubmit=e=>{
 e.preventDefault();
 const user=JSON.parse(localStorage.getItem(authUserKey)||"null");
 const contact=$("#loginContact").value.trim().toLowerCase();
 const password=$("#loginPassword").value;
 if(!user || ![user.contact.toLowerCase(),user.neonId.toLowerCase()].includes(contact)){
  $("#authMessage").textContent="Демо-аккаунт с такими данными не найден на этом устройстве.";
  return;
 }
 if(password.length<6){$("#authMessage").textContent="Проверь пароль (минимум 6 символов).";return}
 $("#authMessage").textContent="Демо-вход выполнен. Пароль не проверяется сервером.";
 enterApp(user);
};
$("#logoutBtn").onclick=()=>showAuth("login");
const savedDemoUser=JSON.parse(localStorage.getItem(authUserKey)||"null");
if(savedDemoUser)enterApp(savedDemoUser);else showAuth("register");

if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
