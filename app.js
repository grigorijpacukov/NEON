const SUPABASE_URL = window.location.origin + "/supabase";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_rONnRhh62frS0AcpuOjfKQ_-5xg8BDj";
if (!window.supabase?.createClient) { const status = document.querySelector('#authMessage'); if (status) status.textContent = 'Не удалось загрузить библиотеку Supabase. Проверь интернет и обнови страницу.'; throw new Error('Supabase JS client failed to load'); }
const neonSupabaseFetch = (input, init = {}) => {
  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init.headers || {}).forEach((value, key) => headers.set(key, value));
  headers.set("x-vercel-enable-rewrite-caching", "0");
  return window.fetch(input, { ...init, headers });
};
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, { global: { fetch: neonSupabaseFetch } });
const ADMIN_USER_ID = "02d25657-e83a-4064-8a08-a11bc214f732";
const $ = s => document.querySelector(s);
const safeStorage={getItem(key){try{return window.localStorage.getItem(key);}catch(_){return null;}},setItem(key,value){try{window.localStorage.setItem(key,value);}catch(_){}}};
let pendingNeonId = (() => {
 try {
  const raw = new URLSearchParams(window.location.search).get('neon') || '';
  const id = raw.trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_]{2,24}$/.test(id) ? '@' + id : null;
 } catch (_) { return null; }
})();
let user=null, profile=null, peer=null, profileReturnScreen='contacts', blockedUserIds=new Set(), peerBlockedByMe=false, currentScreen='home', poller=null, realtimeChannel=null, realtimeReady=false, presenceChannel=null, presenceReady=false, presenceState={}, heartbeat=null, typingTimer=null, typingStopTimer=null, contacts=[], savedContactIds=new Set(), language=safeStorage.getItem('neon-language')==='en'?'en':'ru';
let notificationEnabled=safeStorage.getItem('neon-notifications')==='on';
let vapidPublicKey=null;
let replyTarget=null;
let messageRenderVersion=0,chatAutoFollow=true,forceChatBottomOnNextRender=false;
let passwordRecoveryPending=new URLSearchParams(location.hash.slice(1)).get('type')==='recovery'||new URLSearchParams(location.search).get('type')==='recovery';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function msg(s){$('#authMessage').textContent=s;}
function withTimeout(promise,ms,message){let timer;return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(message)),ms);})]).finally(()=>clearTimeout(timer));}
const I18N={ru:{tagline:'ТВОЁ ОБЩЕНИЕ. ТВОИ ПРАВИЛА.',login:'Войти',register:'Создать аккаунт',welcomeBack:'С возвращением',name:'Имя',email:'Электронная почта',password:'Пароль',yourName:'Твоё имя',minPassword:'Минимум 8 символов',createAccount:'Создать аккаунт',messages:'Сообщения',searchChats:'Поиск чатов',realMessages:'Настоящие сообщения между аккаунтами NEON.',findPeople:'НАЙДИ СОБЕСЕДНИКА',contacts:'Контакты',searchId:'Введи NEON ID, например @alex',write:'Написать',typeMessage:'Написать сообщение…',yourAccount:'ТВОЙ АККАУНТ',profile:'Профиль',displayName:'Отображаемое имя',status:'Статус',statusPlaceholder:'На связи',avatar:'Фото профиля',saveProfile:'Сохранить профиль',logout:'Выйти из аккаунта',chats:'Чаты',addContact:'Добавить в контакты',removeContact:'Удалить из контактов',saved:'В контактах',add:'Добавить ›',open:'Открыть ›',emptyChats:'Пока нет чатов. Найди друга во вкладке «Контакты».',emptyContacts:'Пока нет сохранённых контактов. Найди человека по NEON ID выше.',notFound:'Пользователи не найдены',profileSaved:'Профиль сохранён.',uploading:'Загружаем фото…',badImage:'Выбери JPG, PNG или WebP размером до 3 МБ.',profileLoad:'Профиль не найден. Проверь SQL-триггер создания профиля в Supabase.',privacyTitle:'🔒 Приватность',privacyDescription:'Решай сам, кто видит время последнего посещения и фотографию профиля.',lastSeenPrivacy:'Кто видит время посещения',avatarPrivacy:'Кто видит фото профиля',allUsers:'Все',myContacts:'Мои контакты',nobody:'Никто',savePrivacy:'Сохранить настройки приватности'},en:{tagline:'YOUR CONNECTION. YOUR RULES.',login:'Sign in',register:'Create account',welcomeBack:'Welcome back',name:'Name',email:'Email address',password:'Password',yourName:'Your name',minPassword:'At least 8 characters',createAccount:'Create account',messages:'Messages',searchChats:'Search chats',realMessages:'Real messages between NEON accounts.',findPeople:'FIND SOMEONE',contacts:'Contacts',searchId:'Enter NEON ID, for example @alex',write:'Message',typeMessage:'Write a message…',yourAccount:'YOUR ACCOUNT',profile:'Profile',displayName:'Display name',status:'Status',statusPlaceholder:'Available',avatar:'Profile photo',saveProfile:'Save profile',logout:'Sign out',chats:'Chats',addContact:'Add contact',removeContact:'Remove contact',saved:'Added',add:'Add ›',open:'Open ›',emptyChats:'No chats yet. Find someone in Contacts.',emptyContacts:'No saved contacts yet. Search by NEON ID above.',notFound:'No users found',profileSaved:'Profile saved.',uploading:'Uploading photo…',badImage:'Choose JPG, PNG or WebP up to 3 MB.',profileLoad:'Profile not found. Check the Supabase profile trigger.',privacyTitle:'🔒 Privacy',privacyDescription:'Choose who can see your last seen time and profile photo.',lastSeenPrivacy:'Who can see your last seen time',avatarPrivacy:'Who can see your profile photo',allUsers:'Everyone',myContacts:'My contacts',nobody:'Nobody',savePrivacy:'Save privacy settings'}};
function t(key){return I18N[language][key]||I18N.ru[key]||key;}
function applyAppTheme(){
  const theme=safeStorage.getItem('neon-app-theme')==='light'?'light':'dark';
  document.body.dataset.appTheme=theme;
  const btn=$('#appThemeBtn');
  if(btn)btn.textContent=theme==='dark'?'☀️ Включить светлую тему':'🌙 Включить тёмную тему';
}

function applyLanguage(){document.documentElement.lang=language;document.querySelectorAll('[data-i18n]').forEach(el=>{el.textContent=t(el.dataset.i18n)});document.querySelectorAll('[data-i18n-placeholder]').forEach(el=>el.placeholder=t(el.dataset.i18nPlaceholder));$('#langBtn').textContent=language==='ru'?'EN':'RU';if(peer&&$('#toggleContact'))$('#toggleContact').textContent=savedContactIds.has(peer.id)?t('removeContact'):t('addContact');}
const avatarUrlCache=new Map();
function avatarObjectPath(value){if(!value)return null;const raw=String(value);for(const marker of ['/storage/v1/object/public/neon-avatars/','/storage/v1/object/sign/neon-avatars/']){const i=raw.indexOf(marker);if(i>=0)return decodeURIComponent(raw.slice(i+marker.length).split('?')[0]);}return raw.startsWith('http')?null:raw.replace(/^\/+/, '');}
async function resolveAvatarUrl(value){const path=avatarObjectPath(value);if(!path)return null;const cached=avatarUrlCache.get(path);if(cached&&cached.expires>Date.now())return cached.url;const {data,error}=await db.storage.from('neon-avatars').createSignedUrl(path,300);if(error||!data?.signedUrl){console.warn('Avatar access:',error?.message||'signed URL unavailable');return null;}avatarUrlCache.set(path,{url:data.signedUrl,expires:Date.now()+240000});return data.signedUrl;}
function hydrateAvatars(root=document){root.querySelectorAll('img[data-avatar-value]').forEach(img=>{if(img.dataset.avatarLoading)return;img.dataset.avatarLoading='1';resolveAvatarUrl(img.dataset.avatarValue).then(url=>{if(url&&img.isConnected)img.src=url;else if(img.isConnected)img.remove();});});}
function paintAvatar(el,person){if(!el)return;el.innerHTML='';if(person?.avatar_url){const img=document.createElement('img');img.alt='';img.className='avatar-image';el.append(img);resolveAvatarUrl(person.avatar_url).then(url=>{if(url&&img.isConnected)img.src=url;else if(img.isConnected)img.remove();});}else{el.textContent=(person?.display_name||'N').trim().charAt(0).toUpperCase()||'N';}}
async function notifyUser(title,body,tag='neon-message'){
  if(!notificationEnabled||!('Notification'in window)||Notification.permission!=='granted')return;
  try{
    if('serviceWorker'in navigator){
      const registration=await navigator.serviceWorker.ready;
      await registration.showNotification(title,{body,tag,icon:'./icons/neon.svg',badge:'./icons/neon.svg'});
      return;
    }
    const n=new Notification(title,{body,tag});n.onclick=()=>{window.focus();n.close();};
  }catch(e){console.debug('Notification unavailable',e);}
}
function urlBase64ToUint8Array(base64String){const padding='='.repeat((4-base64String.length%4)%4);const base64=(base64String+padding).replace(/-/g,'+').replace(/_/g,'/');const raw=atob(base64);return Uint8Array.from([...raw].map(c=>c.charCodeAt(0)));}
async function enableNotifications(){
  if(!user){alert('Сначала войди в NEON.');return;}
  if(window.NeonAndroid && typeof window.NeonAndroid.requestPushPermission==='function'){
    window.NeonAndroid.requestPushPermission();
    return;
  }
  if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){
    alert('Для Android APK требуется обновление приложения. В браузере Web Push настраивается отдельно.');
    return;
  }
  if(/iPhone|iPad|iPod/.test(navigator.userAgent)&&!('standalone'in navigator&&navigator.standalone)&&!window.matchMedia('(display-mode: standalone)').matches){
    alert('На iPhone сначала добавь NEON на экран «Домой» через Safari: Поделиться → На экран Домой. Затем открой NEON с иконки и включи уведомления.');
    return;
  }
  const permission=await Notification.requestPermission();
  if(permission!=='granted'){notificationEnabled=false;safeStorage.setItem('neon-notifications','off');alert('Разрешение на уведомления не выдано.');return;}
  try{
    if(!vapidPublicKey){
      const {data:config,error:configError}=await db.functions.invoke('push-register',{body:{action:'config'}});
      if(configError||!config?.publicKey)throw configError||new Error('VAPID public key is missing');
      vapidPublicKey=config.publicKey;
    }
    const registration=await navigator.serviceWorker.ready;
    let subscription=await registration.pushManager.getSubscription();
    if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:urlBase64ToUint8Array(vapidPublicKey)});
    const {error}=await db.functions.invoke('push-register',{body:{subscription:subscription.toJSON()}});
    if(error)throw error;
    notificationEnabled=true;
    safeStorage.setItem('neon-notifications','on');
    $('#notifyBtn').classList.add('enabled');
    alert('Push-уведомления включены на этом устройстве.');
  }catch(e){
    console.error('Push subscription failed',e);
    alert('Не удалось подключить push-уведомления. Проверь установку приложения и настройки NEON.');
  }
}
window.onNativeFcmToken=async function(token){
  if(!user||!token)return;
  try{
    const {error}=await db.functions.invoke('push-register-android',{body:{token,platform:'android'}});
    if(error)throw error;
    notificationEnabled=true;
    safeStorage.setItem('neon-notifications','on');
    $('#notifyBtn')?.classList.add('enabled');
    alert('Push-уведомления NEON включены на Android.');
  }catch(error){
    console.error('FCM registration failed',error);
    alert('Не удалось зарегистрировать Android-уведомления. Проверь подключение и повтори попытку.');
  }
};
function handleIncomingMessage(row){if(!row||row.recipient_id!==user?.id)return;if(peer?.id===row.sender_id&&currentScreen==='conversation')return;window.playNeonSound?.('incoming');notifyUser('Новое сообщение NEON','Вам пришло новое сообщение.');}
function showAuth(which='register'){window.__neonReady=true;$('#auth').classList.remove('hidden');$('#mainApp').classList.add('hidden');$('#registerForm').classList.toggle('hidden',which!=='register');$('#loginForm').classList.toggle('hidden',which!=='login');$('#resetPasswordForm').classList.add('hidden');$('#resendConfirmation').classList.toggle('hidden',which!=='login');$('#showRegister').classList.toggle('active',which==='register');$('#showLogin').classList.toggle('active',which==='login'); }

function showNeonLaunchSplash(){
  if(window.__neonSplashPlayed)return;
  window.__neonSplashPlayed=true;
  const splash=$('#neonLaunchSplash');
  if(!splash)return;
  splash.classList.remove('hidden','is-leaving');
  const finish=()=>{
    splash.classList.add('is-leaving');
    window.setTimeout(()=>splash.classList.add('hidden'),650);
  };
  $('#neonLaunchSkip')?.addEventListener('click',finish,{once:true});
  window.setTimeout(finish,3300);
}

function screen(name){currentScreen=name;['home','contacts','contactDetail','conversation','profile','music'].forEach(id=>$('#'+id).classList.toggle('hidden',id!==name));$('.tabs').classList.toggle('hidden',['conversation','contactDetail'].includes(name));document.querySelectorAll('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));}
async function getProfile(u){const publicQuery=()=>db.from('profiles').select('id,display_name,neon_id,avatar_url').eq('id',u.id).maybeSingle();const privateQuery=db.from('profile_private').select('status_text,last_seen_at,last_seen_visibility,avatar_visibility').eq('user_id',u.id).maybeSingle();let [{data,error},{data:privateData,error:privateError}]=await Promise.all([publicQuery(),privateQuery]);if(error)throw error;if(privateError)throw privateError;if(!data){for(let i=0;i<5&&!data;i++){await new Promise(r=>setTimeout(r,500));({data,error}=await publicQuery());if(error)throw error;}}if(!data)throw new Error(t('profileLoad'));return {...data,status_text:privateData?.status_text||'',last_seen_at:privateData?.last_seen_at||null,last_seen_visibility:privateData?.last_seen_visibility||'everyone',avatar_visibility:privateData?.avatar_visibility||'everyone'};}



let storyGroups=[],storyViewerItems=[],storyViewerIndex=0;
function storyInitial(person){return (person?.display_name||person?.neon_id||'N').trim().charAt(0).toUpperCase()||'N';}
async function loadStories(){
 if(!user)return;
 const host=$('#storiesList');if(!host)return;
 const {data,error}=await db.from('stories').select('id,user_id,media_path,media_type,caption,created_at,expires_at').gt('expires_at',new Date().toISOString()).order('created_at',{ascending:true}).limit(300);
 if(error){host.innerHTML='<span class="story-muted">Не удалось загрузить истории</span>';console.warn('Stories load:',error.message);return;}
 const rows=data||[];
 const ids=[...new Set(rows.map(x=>x.user_id))];
 let people=[];
 if(ids.length){const res=await db.rpc('neon_get_public_profiles',{p_user_ids:ids});if(res.error){console.warn('Story profiles:',res.error.message);}else people=res.data||[];}
 const map=new Map(people.map(p=>[p.id,p]));
 const grouped=new Map();
 for(const story of rows){
  const person=map.get(story.user_id)||{id:story.user_id,display_name:'NEON'};
  if(!grouped.has(story.user_id))grouped.set(story.user_id,{user_id:story.user_id,person,items:[]});
  grouped.get(story.user_id).items.push(story);
 }
 storyGroups=[...grouped.values()];
 host.innerHTML='';
 const mine=storyGroups.find(g=>g.user_id===user.id);
 const add=document.createElement('button');add.type='button';add.className='story-add';
 add.innerHTML='<span class="story-ring story-add-ring"><span>＋</span></span><small>Моя история</small>';
 add.onclick=()=>$('#storyFile').click();host.append(add);
 for(const group of storyGroups){
  if(group.user_id===user.id)continue;
  const btn=document.createElement('button');btn.type='button';btn.className='story-person';
  const ring=document.createElement('span');ring.className='story-ring';
  if(group.person.avatar_url){const img=document.createElement('img');img.dataset.avatarValue=group.person.avatar_url;img.alt='';ring.append(img);hydrateAvatars(ring);}else{const letter=document.createElement('b');letter.textContent=storyInitial(group.person);ring.append(letter);}
  const label=document.createElement('small');label.textContent=group.person.display_name||group.person.neon_id||'NEON';
  btn.append(ring,label);btn.onclick=()=>openStoryGroup(group.user_id);host.append(btn);
 }
 if(mine){const own=document.createElement('button');own.type='button';own.className='story-own-count';own.textContent='Мои: '+mine.items.length;own.onclick=()=>openStoryGroup(user.id);host.append(own);}
}
async function createStory(file){
 if(!user||!file)return;
 const isImage=file.type.startsWith('image/'),isVideo=file.type.startsWith('video/');
 const allowed=['image/jpeg','image/png','image/webp','image/heic','image/heif','video/mp4','video/quicktime'];
 if((!isImage&&!isVideo)||!allowed.includes(file.type)||file.size>50*1024*1024){
  alert('Для истории выбери JPG, PNG, WebP, HEIC, MP4 или MOV размером до 50 МБ.');return;
 }
 const caption=(prompt('Подпись к истории (необязательно):')||'').trim().slice(0,180);
 const btn=$('#storyAddBtn');if(btn)btn.disabled=true;
 const ext=(file.name.split('.').pop()|| (isImage?'jpg':'mp4')).toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8);
 const path=user.id+'/'+crypto.randomUUID()+'.'+ext;
 try{
  const {error:uploadError}=await db.storage.from('neon-stories').upload(path,file,{upsert:false,contentType:file.type});
  if(uploadError)throw uploadError;
  const {error:insertError}=await db.from('stories').insert({user_id:user.id,media_path:path,media_type:isImage?'image':'video',caption});
  if(insertError){await db.storage.from('neon-stories').remove([path]);throw insertError;}
  await loadStories();alert('История опубликована и будет доступна 24 часа.');
 }catch(e){alert('Не удалось опубликовать историю: '+(e.message||'ошибка'));}
 finally{if(btn)btn.disabled=false;$('#storyFile').value='';}
}
async function openStoryGroup(id){
 const group=storyGroups.find(g=>g.user_id===id);if(!group)return;
 storyViewerItems=[];
 for(const item of group.items){
  const {data,error}=await db.storage.from('neon-stories').createSignedUrl(item.media_path,3600);
  if(!error&&data?.signedUrl)storyViewerItems.push({...item,url:data.signedUrl,person:group.person});
 }
 if(!storyViewerItems.length){alert('Истории не удалось загрузить. Возможно, они уже истекли.');await loadStories();return;}
 storyViewerIndex=0;showStoryAtIndex();
 $('#storyViewer').classList.remove('hidden');document.body.classList.add('story-open');
}
function showStoryAtIndex(){
 const item=storyViewerItems[storyViewerIndex];if(!item)return;
 const media=$('#storyMedia');media.innerHTML='';
 if(item.media_type==='video'){const v=document.createElement('video');v.src=item.url;v.controls=true;v.autoplay=true;v.playsInline=true;v.className='story-media';media.append(v);}
 else{const img=document.createElement('img');img.src=item.url;img.alt='История';img.className='story-media';media.append(img);}
 $('#storyAuthor').textContent=item.person?.display_name||item.person?.neon_id||'NEON';
 $('#storyCaption').textContent=item.caption||'';
 $('#storyTime').textContent=new Date(item.created_at).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'});
 $('#storyDelete').classList.toggle('hidden',item.user_id!==user.id);
 $('#storyPrev').disabled=storyViewerIndex===0;$('#storyNext').disabled=storyViewerIndex>=storyViewerItems.length-1;
}
function closeStoryViewer(){$('#storyViewer').classList.add('hidden');$('#storyMedia').innerHTML='';document.body.classList.remove('story-open');storyViewerItems=[];}
async function deleteCurrentStory(){
 const item=storyViewerItems[storyViewerIndex];if(!item||item.user_id!==user.id)return;
 if(!confirm('Удалить эту историю?'))return;
 const {error}=await db.from('stories').delete().eq('id',item.id);
 if(error){alert('Не удалось удалить историю: '+error.message);return;}
 await db.storage.from('neon-stories').remove([item.media_path]);
 storyViewerItems.splice(storyViewerIndex,1);
 if(!storyViewerItems.length){closeStoryViewer();await loadStories();return;}
 storyViewerIndex=Math.min(storyViewerIndex,storyViewerItems.length-1);showStoryAtIndex();await loadStories();
}
$('#storyFile').onchange=()=>{const f=$('#storyFile').files?.[0];if(f)createStory(f);};
$('#storyClose').onclick=closeStoryViewer;
$('#storyPrev').onclick=()=>{if(storyViewerIndex>0){storyViewerIndex--;showStoryAtIndex();}};
$('#storyNext').onclick=()=>{if(storyViewerIndex<storyViewerItems.length-1){storyViewerIndex++;showStoryAtIndex();}};
$('#storyDelete').onclick=deleteCurrentStory;

// Проверка версии NEON и уведомление об обновлении.
async function checkNeonUpdate(){
  try{
    const response=await fetch('./version.json?check='+Date.now(),{cache:'no-store'});
    if(!response.ok)return;
    const info=await response.json();
    if(!info.version)return;
    const saved=safeStorage.getItem('neon-app-version');
    if(!saved){safeStorage.setItem('neon-app-version',info.version);return;}
    if(saved===info.version)return;
    safeStorage.setItem('neon-app-version',info.version);
    let banner=document.getElementById('neonUpdateNotice');
    if(!banner){
      banner=document.createElement('div');
      banner.id='neonUpdateNotice';
      banner.setAttribute('role','status');
      banner.style.cssText='position:fixed;z-index:9999;left:14px;right:14px;top:calc(env(safe-area-inset-top,0px) + 12px);padding:16px 18px;border:1px solid #26e6ff;border-radius:16px;background:#101827;color:#fff;box-shadow:0 12px 40px #0009;font:14px/1.45 system-ui,sans-serif';
      document.body.appendChild(banner);
    }
    banner.innerHTML='<strong style="display:block;font-size:16px;margin-bottom:4px">✦ '+(language==='ru'?'NEON обновлён':'NEON updated')+'</strong><span>'+(language==='ru'?'Приложение обновлено. Закрой и открой NEON, если изменения ещё не появились.':'The app has been updated. Reopen NEON if changes are not visible yet.')+'</span><button type="button" aria-label="Закрыть" style="float:right;margin-left:12px;background:transparent;border:0;color:#fff;font-size:20px">×</button>';
    banner.querySelector('button').onclick=()=>banner.remove();
    if(notificationEnabled&&'Notification'in window&&Notification.permission==='granted'){
      try{new Notification('NEON обновлён',{body:info.message||'Доступна новая версия приложения.',tag:'neon-update'});}catch(_){}
    }
  }catch(error){console.debug('NEON update check failed:',error);}
}

async function openPendingNeonProfile(){
 if(!user||!pendingNeonId)return;
 const requested=pendingNeonId;
 pendingNeonId=null;
 try{
  const {data,error}=await db.rpc('neon_search_profiles',{p_prefix:requested});
  if(error)throw error;
  const person=(data||[]).find(p=>String(p.neon_id||'').toLowerCase()===requested.toLowerCase());
  if(!person){alert('Пользователь '+requested+' не найден в NEON. Проверь QR-код.');return;}
  showContact(person);
 }catch(error){
  console.error('NEON QR deep link failed:',error);
  alert('Не удалось открыть профиль из QR-кода. Проверь подключение и попробуй ещё раз.');
 }
}
async function enter(u){
 user=u;
 loadBlockedUsers().catch(error=>console.warn('Could not load block list',error));
 checkNeonUpdate();
 $('#adminLink').classList.toggle('hidden',u.id!==ADMIN_USER_ID);
 try{
  profile=await withTimeout(getProfile(u),12000,'Сервер профиля отвечает слишком долго. Проверь интернет и попробуй войти ещё раз.');
 }catch(e){
  console.error('NEON profile bootstrap failed',e);
  showAuth('login');
  msg('Не удалось загрузить профиль. Проверь интернет и нажми «Войти» ещё раз. Ошибка: '+e.message);
  return;
 }
 $('#profileName').textContent=profile.display_name||'NEON';
 $('#profileNeonId').textContent=profile.neon_id||'';
 $('#profileEmail').textContent=u.email||'';
 $('#privacyLastSeen').value=profile.last_seen_visibility||'everyone';
 $('#privacyAvatar').value=profile.avatar_visibility||'everyone';
 $('#phoneNumber').value='';
 $('#phoneDiscoverable').checked=true;
 $('#profileStatus').textContent=profile.status_text||'';
 $('#editName').value=profile.display_name||'';
 $('#editStatus').value=profile.status_text||'';
 paintAvatar($('#profileAvatar'),profile);
 $('#auth').classList.add('hidden');
 $('#mainApp').classList.remove('hidden');
 window.__neonReady=true;
 applyLanguage();
 screen('home');
 showNeonLaunchSplash();
 $('#chatList').innerHTML='<p class="empty">Загружаем чаты…</p>';
 startRealtime();
 startPresence();
 $('#notifyBtn').classList.toggle('enabled',notificationEnabled&&('Notification'in window)&&Notification.permission==='granted');
 db.functions.invoke('push-register',{body:{action:'config'}}).then(({data,error})=>{
  vapidPublicKey=!error?data?.publicKey||null:null;
 }).catch(e=>{vapidPublicKey=null;console.debug('Push config unavailable',e);});
 Promise.allSettled([loadChats(),loadStories(),loadSavedContacts(),openPendingNeonProfile()]).then(results=>{
  results.forEach((result,index)=>{if(result.status==='rejected')console.warn('NEON background startup task '+index+' failed:',result.reason);});
 });
 withTimeout(db.rpc('neon_get_my_phone'),10000,'timeout').then(({data,error})=>{
  if(error)throw error;
  $('#phoneNumber').value=data?.[0]?.phone_e164||'';
  $('#phoneDiscoverable').checked=data?.[0]?.discoverable??true;
 }).catch(e=>console.warn('Optional phone profile data unavailable:',e));
}
function startPolling(){if(poller)return;poller=setInterval(()=>{if(peer)loadMessages();else if(user){loadChats();loadStories();}},5000);}
async function stopRealtime(){realtimeReady=false;if(realtimeChannel){const channel=realtimeChannel;realtimeChannel=null;try{await db.removeChannel(channel);}catch(e){console.warn('Realtime cleanup:',e);}}}
function startRealtime(){if(!user)return;stopRealtime().finally(()=>{if(!user)return;realtimeChannel=db.channel('neon-messages-'+user.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'sender_id=eq.'+user.id},payload=>onMessageChange(payload)).on('postgres_changes',{event:'INSERT',schema:'public',table:'messages',filter:'recipient_id=eq.'+user.id},payload=>onMessageChange(payload)).on('postgres_changes',{event:'*',schema:'public',table:'message_receipts'},payload=>{const row=payload?.new;if(peer&&row?.recipient_id===peer.id)loadMessages();}).on('postgres_changes',{event:'*',schema:'public',table:'message_reactions'},()=>{if(peer)loadMessages();}).on('postgres_changes',{event:'*',schema:'public',table:'message_pins'},()=>{if(peer)loadMessages();}).on('postgres_changes',{event:'*',schema:'public',table:'stories'},()=>loadStories()).subscribe(status=>{if(status==='SUBSCRIBED'){realtimeReady=true;if(poller){clearInterval(poller);poller=null;}}else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status)){realtimeReady=false;startPolling();}});setTimeout(()=>{if(!realtimeReady)startPolling();},7000);});}
async function recordIncomingReceipts(messages,markRead=false){
 if(!user||!Array.isArray(messages))return;
 const ids=[...new Set(messages.filter(m=>m&&m.recipient_id===user.id&&m.sender_id!==user.id).map(m=>m.id).filter(Boolean))];
 if(!ids.length)return;
 try{
  const {data:existing,error:lookupError}=await db.from('message_receipts').select('message_id,read_at').eq('recipient_id',user.id).in('message_id',ids);
  if(lookupError)throw lookupError;
  const receiptMap=new Map((existing||[]).map(r=>[r.message_id,r]));
  const missingIds=ids.filter(id=>!receiptMap.has(id));
  if(missingIds.length){
   const now=new Date().toISOString();
   const rows=missingIds.map(message_id=>({message_id,recipient_id:user.id,...(markRead?{read_at:now}:{})}));
   const {error}=await db.from('message_receipts').upsert(rows,{onConflict:'message_id,recipient_id',ignoreDuplicates:true});
   if(error)throw error;
  }
  if(markRead){
   const unreadIds=ids.filter(id=>receiptMap.has(id)&&!receiptMap.get(id).read_at);
   if(unreadIds.length){
    const {error}=await db.from('message_receipts').update({read_at:new Date().toISOString()}).eq('recipient_id',user.id).in('message_id',unreadIds);
    if(error)throw error;
   }
  }
 }catch(error){console.warn('Message receipt sync:',error.message||error);}
}
function onMessageChange(payload){
 const row=payload?.new;
 if(row){
  handleIncomingMessage(row);
  const isOpen=Boolean(peer?.id===row.sender_id&&currentScreen==='conversation'&&document.visibilityState==='visible');
  if(row.recipient_id===user?.id&&!isOpen)recordIncomingReceipts([row],false);
 }
 if(peer&&row&&(row.sender_id===peer.id||row.recipient_id===peer.id))loadMessages();
 else if(!peer)loadChats();
}
async function loadChats(){if(!user)return;const {data,error}=await db.from('messages').select('id,sender_id,recipient_id,body,created_at').or(`sender_id.eq.${user.id},recipient_id.eq.${user.id}`).order('created_at',{ascending:false}).limit(300);if(error){$('#chatList').innerHTML=`<p class="empty">Не удалось загрузить чаты: ${esc(error.message)}</p>`;return;}recordIncomingReceipts(data||[],false);const latest=new Map();for(const m of data||[]){const other=m.sender_id===user.id?m.recipient_id:m.sender_id;if(!latest.has(other))latest.set(other,m);}const ids=[...latest.keys()];if(!ids.length){$('#chatList').innerHTML=`<p class="empty">${esc(t('emptyChats'))}</p>`;return;}const {data:people,error:pe}=await db.rpc('neon_get_public_profiles',{p_user_ids:ids});if(pe){$('#chatList').innerHTML=`<p class="empty">${esc(pe.message)}</p>`;return;}const map=new Map((people||[]).map(p=>[p.id,p]));const q=$('#search').value.toLowerCase();$('#chatList').innerHTML='';for(const [id,m] of latest){const p=map.get(id);if(!p)continue;const name=p.display_name||p.neon_id||'NEON';if(!name.toLowerCase().includes(q))continue;const el=document.createElement('button');el.className='chat-item';el.innerHTML=`<span class="avatar">${p.avatar_url?`<img class="avatar-image" data-avatar-value="${esc(p.avatar_url)}" alt="">`:esc(name[0].toUpperCase())}</span><span class="chat-meta"><b>${esc(name)}</b><p>${esc(m.body)}</p></span><span class="time">NEON</span>`;el.onclick=()=>openPeer(p);$('#chatList').append(el);hydrateAvatars(el);}if(!$('#chatList').children.length)$('#chatList').innerHTML='<p class="empty">Чаты не найдены</p>';}
async function loadSavedContacts(){if(!user)return;const {data,error}=await db.from('contacts').select('contact_id').eq('user_id',user.id);if(error){console.warn('Contacts load:',error.message);return;}savedContactIds=new Set((data||[]).map(x=>x.contact_id));if(currentScreen==='contacts')renderSavedContacts();}
async function renderSavedContacts(){if(!user)return;const host=$('#contactList');const {data:rows,error}=await db.from('contacts').select('contact_id').eq('user_id',user.id).order('created_at',{ascending:false});if(error){host.innerHTML=`<p class="empty">Не удалось загрузить контакты: ${esc(error.message)}</p>`;return;}savedContactIds=new Set((rows||[]).map(x=>x.contact_id));const ids=[...savedContactIds];let people=[];if(ids.length){const result=await db.rpc('neon_get_public_profiles',{p_user_ids:ids});if(result.error){host.innerHTML=`<p class="empty">Не удалось загрузить профили контактов: ${esc(result.error.message)}</p>`;return;}people=result.data||[];}const map=new Map(people.map(p=>[p.id,p]));host.innerHTML='';for(const row of rows||[]){const person=map.get(row.contact_id);if(!person)continue;const el=document.createElement('button');el.className='chat-item';const name=person.display_name||person.neon_id||'NEON';el.innerHTML=`<span class="avatar">${person.avatar_url?`<img class="avatar-image" data-avatar-value="${esc(person.avatar_url)}" alt="">`:esc(name[0].toUpperCase())}</span><span class="chat-meta"><b>${esc(name)}</b><p>${esc(person.neon_id||'')}</p></span><span class="time">Открыть ›</span>`;el.onclick=()=>showContact(person);host.append(el);hydrateAvatars(el);}if(!host.children.length)host.innerHTML=`<p class="empty">${esc(t('emptyContacts'))}</p>`; }
async function searchPeople(){
 const raw=$('#contactSearch').value.trim(), phone=raw.replace(/[\s().-]/g,'');
 if(phone.startsWith('+')){
  if(!/^\+[1-9][0-9]{7,14}$/.test(phone)){ $('#contactList').innerHTML='<p class="empty">Введи полный номер в формате +79991234567.</p>';return;}
  $('#contactList').innerHTML='<p class="empty">Ищем номер…</p>';
  const {data,error}=await db.rpc('neon_find_by_phone',{p_phone:phone});
  if(error){$('#contactList').innerHTML=`<p class="empty">Ошибка поиска: ${esc(error.message)}</p>`;return;}
  renderPeopleResults(data||[]);return;
 }
 const q=raw.replace(/^@/,'').toLowerCase();
 if(q.length<2||!/^[a-z0-9_]{2,24}$/.test(q)){$('#contactList').innerHTML='<p class="empty">Введи NEON ID или полный номер телефона +79991234567.</p>';return;}
 const {data,error}=await db.rpc('neon_search_profiles',{p_prefix:'@'+q});
 if(error){$('#contactList').innerHTML=`<p class="empty">Ошибка поиска: ${esc(error.message)}</p>`;return;}
 renderPeopleResults(data||[]);
}

function normalizePhoneNumber(value){
 let digits=String(value||'').replace(/[^0-9+]/g,'');
 if(digits.startsWith('00'))digits='+'+digits.slice(2);
 if(digits.startsWith('8')&&digits.length===11)digits='+7'+digits.slice(1);
 else if(digits.length===10&&digits.startsWith('9'))digits='+7'+digits;
 if(!digits.startsWith('+')&&digits.length>=8)digits='+'+digits;
 return /^\+[1-9][0-9]{7,14}$/.test(digits)?digits:null;
}
function invitePhoneContact(name,phone){
 const message='Привет! Давай общаться в NEON Messenger. Присоединяйся: https://grigorijpacukov.github.io/NEON/';
 if(window.NeonAndroid&&typeof window.NeonAndroid.inviteContact==='function'){window.NeonAndroid.inviteContact(phone,message);return;}
 const body=encodeURIComponent(message);
 if(navigator.share){navigator.share({title:'NEON Messenger',text:message,url:'https://grigorijpacukov.github.io/NEON/'}).catch(()=>{});}
 else{location.href='sms:'+encodeURIComponent(phone)+'?body='+body;}
}
async function scanPhoneContacts(raw){
 let list=Array.isArray(raw)?raw:[];const host=$('#phoneContactsList'),status=$('#phoneContactsStatus');
 const unique=new Map();
 for(const c of list){const phone=normalizePhoneNumber(c.phone);if(phone&&!unique.has(phone))unique.set(phone,{name:String(c.name||'Контакт').slice(0,80),phone});}
 const contactsList=[...unique.values()].slice(0,200);
 if(!contactsList.length){status.textContent='В телефонной книге не найдено номеров в поддерживаемом формате.';host.innerHTML='';return;}
 status.textContent='Проверяем '+contactsList.length+' номеров. Сами имена и телефонная книга не сохраняются на сервере.';
 host.innerHTML='<p class="empty">Ищем знакомых в NEON…</p>';
 const results=new Array(contactsList.length);let next=0;
 async function worker(){while(next<contactsList.length){const i=next++;const item=contactsList[i];try{const {data,error}=await db.rpc('neon_find_by_phone',{p_phone:item.phone});if(error)throw error;const match=(data||[])[0]||null;results[i]={...item,match};}catch(e){results[i]={...item,match:null,error:e.message};}}}
 await Promise.all(Array.from({length:Math.min(5,contactsList.length)},worker));
 host.innerHTML='';
 let found=0;
 for(const item of results){const row=document.createElement('div');row.className='chat-item';const name=item.match?.display_name||item.name;const meta=document.createElement('span');meta.className='chat-meta';const b=document.createElement('b');b.textContent=name;const p=document.createElement('p');p.textContent=item.match?(item.match.neon_id||'Уже в NEON'):'Пока не зарегистрирован';meta.append(b,p);const action=document.createElement('button');action.className='phonebook-action';
 if(item.match){found++;action.textContent=savedContactIds.has(item.match.id)?'В друзьях':'Добавить';action.onclick=async()=>{if(savedContactIds.has(item.match.id))return;const {error}=await db.from('contacts').insert({user_id:user.id,contact_id:item.match.id});if(error&&error.code!=='23505'){alert('Не удалось добавить: '+error.message);return;}savedContactIds.add(item.match.id);action.textContent='В друзьях';};}
 else{action.textContent='Пригласить';action.onclick=()=>invitePhoneContact(item.name,item.phone);}
 row.append(meta,action);host.append(row);}
 status.textContent='Найдено в NEON: '+found+' из '+contactsList.length+'. Номера использовались только для проверки совпадений.';
}
window.onNeonContacts=payload=>{try{scanPhoneContacts(JSON.parse(payload));}catch(e){$('#phoneContactsStatus').textContent='Не удалось прочитать контакты.';}};
window.onNeonContactsDenied=()=>{$('#phoneContactsStatus').textContent='Доступ запрещён. Разреши доступ к контактам в настройках Android.';};
function parseVCardContacts(text){
 const unfolded=String(text||'').replace(/\r?\n[ \t]/g,'');
 const cards=unfolded.split(/BEGIN:VCARD/i).slice(1);
 const out=[];
 const decode=value=>String(value||'').replace(/\\n/gi,' ').replace(/\\,/g,',').replace(/\\;/g,';').replace(/\\\\/g,'\\').trim();
 for(const card of cards){
  const block=card.split(/END:VCARD/i)[0]||'';
  const lines=block.split(/\r?\n/);
  let name='';
  const phones=[];
  for(const line of lines){
   const idx=line.indexOf(':');if(idx<0)continue;
   const key=line.slice(0,idx).split(';')[0].toUpperCase(),value=decode(line.slice(idx+1));
   if(key==='FN')name=value;
   else if(key==='N'&&!name)name=value.split(';').filter(Boolean).reverse().join(' ');
   else if(key==='TEL'&&value)phones.push(value);
  }
  for(const phone of phones)out.push({name:name||'Контакт',phone});
 }
 return out;
}
$('#phoneContactsFile').onchange=async e=>{
 const file=e.target.files?.[0];if(!file)return;
 try{const text=await file.text();const parsed=parseVCardContacts(text);if(!parsed.length){$('#phoneContactsStatus').textContent='В файле не найдены номера телефонов. Выбери файл контактов .vcf.';return;}await scanPhoneContacts(parsed);}
 catch(error){$('#phoneContactsStatus').textContent='Не удалось прочитать файл контактов .vcf.';}
 finally{e.target.value='';}
};
$('#phoneContactsBtn').onclick=()=>{
 $('#phoneContactsStatus').textContent='Запрашиваем доступ к контактам…';
 if(window.NeonAndroid&&typeof window.NeonAndroid.requestContacts==='function'){window.NeonAndroid.requestContacts();return;}
 if(navigator.contacts?.select){navigator.contacts.select(['name','tel'],{multiple:true}).then(scanPhoneContacts).catch(()=>{$('#phoneContactsStatus').textContent='Не удалось получить доступ к контактам.';});return;}
 $('#phoneContactsStatus').textContent='На iPhone выбери экспортированный файл контактов .vcf. NEON прочитает его на устройстве и проверит номера.';
 $('#phoneContactsFile').click();
};

function renderPeopleResults(people){
 contacts=people;if(!people.length){$('#contactList').innerHTML='<p class="empty">Пользователи не найдены</p>';return;}
 $('#contactList').innerHTML='';
 for(const p of people){const el=document.createElement('button');el.className='chat-item';el.innerHTML=`<span class="avatar">${p.avatar_url?`<img class="avatar-image" data-avatar-value="${esc(p.avatar_url)}" alt="">`:esc((p.display_name||'N')[0].toUpperCase())}</span><span class="chat-meta"><b>${esc(p.display_name||'NEON')}</b><p>${esc(p.neon_id||'')}</p></span><span class="time">${savedContactIds.has(p.id)?'В контактах':'Добавить ›'}</span>`;el.onclick=()=>showContact(p);$('#contactList').append(el);hydrateAvatars(el);}
}
async function loadBlockedUsers(){
  if(!user)return;
  const {data,error}=await db.from('user_blocks').select('blocked_id').eq('blocker_id',user.id);
  if(error)throw error;
  blockedUserIds=new Set((data||[]).map(row=>row.blocked_id));
}
function updateBlockButton(){
  const btn=$('#blockContactBtn');
  if(btn)btn.textContent=peerBlockedByMe?'Разблокировать':'Заблокировать';
}
async function togglePeerBlock(){
  if(!user||!peer||peer.id===user.id)return;
  const btn=$('#blockContactBtn');if(btn)btn.disabled=true;
  try{
    if(peerBlockedByMe){
      const {error}=await db.from('user_blocks').delete().eq('blocker_id',user.id).eq('blocked_id',peer.id);
      if(error)throw error;
      blockedUserIds.delete(peer.id);peerBlockedByMe=false;
      alert('Пользователь разблокирован.');
    }else{
      const {error}=await db.from('user_blocks').insert({blocker_id:user.id,blocked_id:peer.id});
      if(error)throw error;
      blockedUserIds.add(peer.id);peerBlockedByMe=true;
      alert('Пользователь заблокирован. Новые личные сообщения будут недоступны.');
    }
    updateBlockButton();
  }catch(error){alert('Не удалось изменить блокировку: '+(error.message||'ошибка'));}
  finally{if(btn)btn.disabled=false;}
}
async function reportPeer(){
  if(!user||!peer||peer.id===user.id)return;
  const category=prompt('Причина жалобы: spam, harassment, threats, illegal_content, impersonation или other','other');
  if(!category)return;
  const allowed=['spam','harassment','threats','illegal_content','impersonation','other'];
  if(!allowed.includes(category)){alert('Неизвестная категория жалобы.');return;}
  const description=(prompt('Опиши нарушение (необязательно, до 2000 символов):','')||'').slice(0,2000);
  const {error}=await db.from('user_reports').insert({reporter_id:user.id,reported_user_id:peer.id,category,description});
  if(error){alert('Не удалось отправить жалобу: '+error.message);return;}
  alert('Жалоба отправлена на рассмотрение.');
}
$('#blockContactBtn').onclick=togglePeerBlock;
$('#reportContactBtn').onclick=reportPeer;
function showContact(p,returnTo='contacts'){peer=p;profileReturnScreen=returnTo==='conversation'?'conversation':'contacts';peerBlockedByMe=blockedUserIds.has(p.id);updateBlockButton();$('#toggleContact').textContent=savedContactIds.has(p.id)?t('removeContact'):t('addContact');$('#detailName').textContent=p.display_name||'NEON';$('#detailId').textContent=p.neon_id||'';$('#detailNameLarge').textContent=p.display_name||'NEON';$('#detailIdLarge').textContent=p.neon_id||'';$('#detailStatus').textContent=p.status_text||'';paintAvatar($('#detailAvatarLarge'),p);screen('contactDetail');refreshPeerPresence();}
async function openPeer(p){peer=p;chatAutoFollow=true;forceChatBottomOnNextRender=true;messageRenderVersion++;peerBlockedByMe=blockedUserIds.has(p.id);$('#peerName').textContent=p.display_name||p.neon_id||'NEON';paintAvatar($('#peerAvatar'),p);screen('conversation');$('#conversation').dataset.theme=safeStorage.getItem('neon-theme-'+peer.id)||'default';window.applyNeonChatWallpaper?.(peer.id);refreshPeerPresence();await loadMessages();if(!realtimeReady)startPolling();}
function peerIsOnline(id){return Object.values(presenceState||{}).flat().some(x=>x.user_id===id);}
function refreshPeerPresence(){if(!peer)return;const el=$('#peerPresence');const detail=$('#detailPresence');if(peer.can_view_presence===false){const hidden=language==='ru'?'Статус скрыт':'Status hidden';el.textContent=hidden;el.classList.remove('online');if(detail){detail.textContent=hidden;detail.classList.remove('online');}return;}const online=peerIsOnline(peer.id);if(online){el.textContent=language==='ru'?'в сети':'online';el.classList.add('online');if(detail){detail.textContent=language==='ru'?'● В сети':'● Online';detail.classList.add('online');}}else{const stamp=peer.last_seen_at?new Date(peer.last_seen_at):null;const label=stamp?(language==='ru'?'Был(а) в сети: ':'Last seen: ')+stamp.toLocaleString(language==='ru'?'ru-RU':'en-US',{dateStyle:'short',timeStyle:'short'}):(language==='ru'?'Не в сети':'Offline');el.textContent=label;el.classList.remove('online');if(detail){detail.textContent=label;detail.classList.remove('online');}}}
async function startPresence(){if(!user)return; if(presenceChannel){try{await db.removeChannel(presenceChannel);}catch(_){}}presenceReady=false;presenceChannel=db.channel('neon-global-presence',{config:{presence:{key:user.id}}}).on('presence',{event:'sync'},()=>{presenceState=presenceChannel.presenceState();refreshPeerPresence();}).on('broadcast',{event:'typing'},({payload})=>{if(payload?.to===user.id&&peer?.id===payload.from){$('#peerPresence').textContent=language==='ru'?'печатает…':'typing…';$('#peerPresence').classList.add('online');clearTimeout(typingStopTimer);typingStopTimer=setTimeout(refreshPeerPresence,2500);}}).subscribe(async status=>{if(status==='SUBSCRIBED'){presenceReady=true;await presenceChannel.track({user_id:user.id,display_name:profile?.display_name||'NEON',online_at:new Date().toISOString()});presenceState=presenceChannel.presenceState();refreshPeerPresence();}});if(heartbeat)clearInterval(heartbeat);heartbeat=setInterval(async()=>{if(!user)return;await db.from('profile_private').update({last_seen_at:new Date().toISOString()}).eq('user_id',user.id);},60000);await db.from('profile_private').update({last_seen_at:new Date().toISOString()}).eq('user_id',user.id);}
async function stopPresence(){if(heartbeat){clearInterval(heartbeat);heartbeat=null;}if(presenceChannel){const c=presenceChannel;presenceChannel=null;presenceReady=false;try{await c.untrack();await db.removeChannel(c);}catch(e){console.warn('Presence cleanup:',e);}}}
function sendTyping(){if(!presenceChannel||!presenceReady||!peer)return;clearTimeout(typingTimer);typingTimer=setTimeout(()=>{if(presenceChannel&&presenceReady&&peer)presenceChannel.send({type:'broadcast',event:'typing',payload:{from:user.id,to:peer.id}});},250);}

let nextExpiryMinutes=0, recorder=null, recordingChunks=[];
let videoNoteRecorder=null,videoNoteStream=null,videoNoteChunks=[],videoNoteStopTimer=null,videoNoteStarting=false,videoNoteStopRequested=false,videoNoteCancelled=false,videoNoteFacing='user';
async function sendSticker(emoji){if(!user||!peer)return;const {error}=await db.from('messages').insert({sender_id:user.id,recipient_id:peer.id,body:emoji,message_type:'sticker'});if(error)alert('Не удалось отправить стикер: '+error.message);else await loadMessages();}
async function createPoll(){if(!user||!peer)return;const question=(prompt('Вопрос для опроса:')||'').trim();if(!question)return;const raw=(prompt('Варианты ответа через запятую (2–10):')||'');const opts=raw.split(',').map(x=>x.trim()).filter(Boolean).slice(0,10);if(opts.length<2){alert('Нужно минимум два варианта.');return;}const {data:msgRow,error:me}=await db.from('messages').insert({sender_id:user.id,recipient_id:peer.id,body:'Опрос',message_type:'poll'}).select('id').single();if(me){alert('Не удалось создать опрос: '+me.message);return;}const {data:poll,error:pe}=await db.from('message_polls').insert({message_id:msgRow.id,question}).select('id').single();if(pe){alert('Не удалось сохранить опрос: '+pe.message);return;}const {error:oe}=await db.from('message_poll_options').insert(opts.map((option_text,position)=>({poll_id:poll.id,option_text,position})));if(oe)alert('Опрос создан не полностью: '+oe.message);await loadMessages();}
async function votePoll(pollId,optionId){const {error}=await db.from('message_poll_votes').insert({poll_id:pollId,option_id:optionId,user_id:user.id});if(error)alert(error.code==='23505'?'Ты уже голосовал за этот вариант.':error.message);await loadMessages();}
function syncComposerActions(){const recording=recorder?.state==='recording';const videoRecording=videoNoteRecorder?.state==='recording'||videoNoteStarting;const hasText=!!$('#messageInput')?.value.trim();$('#voiceBtn')?.classList.toggle('hidden',(hasText&&!recording)||videoRecording);$('#videoNoteBtn')?.classList.toggle('hidden',hasText||recording);$('#videoFlipBtn')?.classList.toggle('hidden',hasText||recording||videoRecording);$('#sendMessageBtn')?.classList.toggle('hidden',!hasText||recording||videoRecording);}
async function startVoiceRecord(){if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){alert('Запись голоса не поддерживается этим браузером.');return;}if(!user||!peer){alert('Сначала открой чат.');return;}try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});const activeRecorder=new MediaRecorder(stream);const senderId=user.id;const recipientId=peer.id;const chunks=[];recorder=activeRecorder;recordingChunks=chunks;activeRecorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};activeRecorder.onstop=async()=>{stream.getTracks().forEach(t=>t.stop());try{const mime=activeRecorder.mimeType||chunks[0]?.type||'audio/webm';const blob=new Blob(chunks,{type:mime});if(!blob.size){alert('Запись пустая. Удерживай микрофон чуть дольше.');return;}const ext=blob.type.includes('mp4')?'m4a':blob.type.includes('ogg')?'ogg':'webm';const path=senderId+'/'+crypto.randomUUID()+'.'+ext;const {error:up}=await db.storage.from('neon-chat-files').upload(path,blob,{contentType:blob.type||'audio/webm'});if(up)throw up;const {error}=await db.from('messages').insert({sender_id:senderId,recipient_id:recipientId,body:'Голосовое сообщение',message_type:'audio',file_path:path,file_name:'Голосовое.'+ext,file_mime:blob.type||'audio/webm',file_size:blob.size});if(error){await db.storage.from('neon-chat-files').remove([path]);throw error;}await loadMessages();}catch(e){alert('Не удалось отправить голосовое: '+(e.message||'Неизвестная ошибка'));}finally{if(recorder===activeRecorder)recorder=null;recordingChunks=[];$('#voiceBtn').textContent='🎙';$('#voiceBtn').classList.remove('recording');syncComposerActions();}};activeRecorder.onerror=e=>{stream.getTracks().forEach(t=>t.stop());if(recorder===activeRecorder)recorder=null;$('#voiceBtn').textContent='🎙';$('#voiceBtn').classList.remove('recording');syncComposerActions();alert('Ошибка записи: '+(e.error?.message||'не удалось записать аудио'));};activeRecorder.start();$('#voiceBtn').textContent='■';$('#voiceBtn').classList.add('recording');syncComposerActions();}catch(e){alert('Нет доступа к микрофону: '+e.message);}}
function stopVoiceRecord(){if(recorder&&recorder.state==='recording'){const activeRecorder=recorder;activeRecorder.stop();recorder=null;$('#voiceBtn').textContent='🎙';$('#voiceBtn').classList.remove('recording');syncComposerActions();}}
function openVideoNoteViewer(src){const modal=$('#videoNoteViewer'),video=$('#videoNoteViewerVideo');if(!modal||!video)return;video.src=src;modal.classList.remove('hidden');video.play().catch(()=>{});}
function closeVideoNoteViewer(){const modal=$('#videoNoteViewer'),video=$('#videoNoteViewerVideo');if(video){video.pause();video.removeAttribute('src');video.load();}modal?.classList.add('hidden');}
function chooseVideoNoteMime(){if(!window.MediaRecorder)return '';const choices=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4','video/webm;codecs=vp8,opus','video/webm'];return choices.find(type=>MediaRecorder.isTypeSupported?.(type))||'';}
async function startVideoNoteRecord(){if(videoNoteStarting||videoNoteRecorder||!user||!peer)return;if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){alert('Запись видеокружков не поддерживается этим браузером. Обнови Safari или Chrome.');return;}videoNoteStarting=true;videoNoteStopRequested=false;videoNoteCancelled=false;syncComposerActions();let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:{facingMode:{ideal:videoNoteFacing},width:{ideal:480},height:{ideal:480},frameRate:{ideal:24,max:30}}});const mime=chooseVideoNoteMime();const options={videoBitsPerSecond:650000,audioBitsPerSecond:64000};if(mime)options.mimeType=mime;const activeRecorder=new MediaRecorder(stream,options);const senderId=user.id,recipientId=peer.id,chunks=[];videoNoteStream=stream;videoNoteChunks=chunks;videoNoteRecorder=activeRecorder;const preview=$('#videoNotePreview'),previewVideo=$('#videoNotePreviewVideo');if(preview&&previewVideo){previewVideo.srcObject=stream;preview.classList.remove('hidden');previewVideo.play().catch(()=>{});}activeRecorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};activeRecorder.onerror=e=>{console.warn('NEON video note recorder',e);videoNoteCancelled=true;try{if(activeRecorder.state==='recording')activeRecorder.stop();}catch(_){};};activeRecorder.onstop=async()=>{clearTimeout(videoNoteStopTimer);stream.getTracks().forEach(track=>track.stop());videoNoteStream=null;const preview=$('#videoNotePreview'),previewVideo=$('#videoNotePreviewVideo');if(preview){preview.classList.add('hidden');}if(previewVideo){previewVideo.pause();previewVideo.srcObject=null;}try{if(videoNoteCancelled)return;const type=activeRecorder.mimeType||chunks[0]?.type||'video/mp4';const blob=new Blob(chunks,{type});if(!blob.size){alert('Видео не записалось. Попробуй удерживать кнопку немного дольше.');return;}if(blob.size>15*1024*1024){alert('Видеокружок получился больше 15 МБ. Запиши короче.');return;}const ext=type.includes('webm')?'webm':'mp4';const path=senderId+'/'+crypto.randomUUID()+'.'+ext;const {error:up}=await db.storage.from('neon-chat-files').upload(path,blob,{upsert:false,contentType:type.split(';')[0]||'video/mp4'});if(up)throw up;const {error}=await db.from('messages').insert({sender_id:senderId,recipient_id:recipientId,body:'Видеосообщение',message_type:'video_note',file_path:path,file_name:'Видеокружок.'+ext,file_mime:type.split(';')[0]||'video/mp4',file_size:blob.size});if(error){await db.storage.from('neon-chat-files').remove([path]);throw error;}await loadMessages();}catch(e){alert('Не удалось отправить видеокружок: '+(e.message||'ошибка'));}finally{videoNoteRecorder=null;videoNoteChunks=[];videoNoteStarting=false;videoNoteStopRequested=false;$('#videoNoteBtn')?.classList.remove('recording');syncComposerActions();}};activeRecorder.start(250);videoNoteStarting=false;$('#videoNoteBtn')?.classList.add('recording');syncComposerActions();videoNoteStopTimer=setTimeout(()=>stopVideoNoteRecord(),60000);if(videoNoteStopRequested)stopVideoNoteRecord();}catch(e){stream?.getTracks().forEach(track=>track.stop());const preview=$('#videoNotePreview'),previewVideo=$('#videoNotePreviewVideo');preview?.classList.add('hidden');if(previewVideo){previewVideo.pause();previewVideo.srcObject=null;}videoNoteRecorder=null;videoNoteStream=null;videoNoteStarting=false;videoNoteStopRequested=false;syncComposerActions();alert('Не удалось открыть камеру или микрофон: '+(e.message||'проверь разрешения браузера'));}}
function stopVideoNoteRecord(){if(videoNoteStarting){videoNoteStopRequested=true;return;}if(videoNoteRecorder?.state==='recording'){clearTimeout(videoNoteStopTimer);videoNoteRecorder.stop();}}
function cancelVideoNoteRecord(){videoNoteCancelled=true;stopVideoNoteRecord();}
function flipVideoNoteCamera(){videoNoteFacing=videoNoteFacing==='user'?'environment':'user';const btn=$('#videoFlipBtn');if(btn){btn.textContent=videoNoteFacing==='user'?'🤳':'🔄';btn.title=videoNoteFacing==='user'?'Фронтальная камера':'Основная камера';}}
function setExpiry(){const value=prompt('Исчезновение следующего сообщения: 0 — выкл., 1 — 1 минута, 10 — 10 минут, 60 — 1 час, 1440 — 24 часа','0');if(value===null)return;const n=Number(value);if(![0,1,10,60,1440].includes(n)){alert('Выбери 0, 1, 10, 60 или 1440.');return;}nextExpiryMinutes=n;$('#expiryBtn').textContent=n?'⏳ '+(n===1440?'24ч':n+'м'):'⏳';}
function cycleChatTheme(){if(window.openNeonThemePicker){window.openNeonThemePicker();return;}const themes=['default','violet','emerald','sunset'];const current=safeStorage.getItem('neon-theme-'+peer.id)||'default';const next=themes[(themes.indexOf(current)+1)%themes.length];safeStorage.setItem('neon-theme-'+peer.id,next);$('#conversation').dataset.theme=next;}
function searchInChat(){const q=(prompt('Найти сообщение в этом чате:')||'').trim().toLowerCase();if(!q)return;const nodes=[...$('#messages').querySelectorAll('.bubble')];const found=nodes.find(n=>n.textContent.toLowerCase().includes(q));if(found){found.scrollIntoView({behavior:'smooth',block:'center'});found.classList.add('search-hit');setTimeout(()=>found.classList.remove('search-hit'),1800);}else alert('Совпадений не найдено в загруженных сообщениях.');}
function showProfileQR(){
  const value=profile?.neon_id||'';
  if(!value)return;
  const viewer=$('#qrViewer'),host=$('#profileQrCode');
  if(!viewer||!host)return;
  $('#profileQrValue').textContent=value;
  host.innerHTML='';
  viewer.classList.remove('hidden');
  document.body.classList.add('qr-open');
  const render=()=>{host.innerHTML='';new QRCode(host,{text:new URL('/?neon='+encodeURIComponent(value),window.location.origin).toString(),width:220,height:220,colorDark:'#070a12',colorLight:'#ffffff'});};
  if(window.QRCode){render();return;}
  const existing=document.querySelector('script[data-neon-qrcode]');
  if(existing){existing.addEventListener('load',render,{once:true});existing.addEventListener('error',()=>{host.textContent='Не удалось загрузить QR-код. Проверь интернет.';},{once:true});return;}
  const script=document.createElement('script');
  script.dataset.neonQrcode='true';
  script.src='https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js';
  script.onload=render;
  script.onerror=()=>{host.textContent='Не удалось загрузить QR-код. Проверь интернет.';};
  document.head.appendChild(script);
}
function closeProfileQR(){
  $('#qrViewer')?.classList.add('hidden');
  document.body.classList.remove('qr-open');
}
async function editMessage(m){if(m.sender_id!==user.id||m.message_type!=='text')return;const value=prompt('Изменить сообщение:',m.body||'');if(value===null||!value.trim())return;const {error}=await db.from('messages').update({body:value.trim().slice(0,5000),edited_at:new Date().toISOString()}).eq('id',m.id).eq('sender_id',user.id);if(error)alert('Не удалось изменить: '+error.message);await loadMessages();}
async function loadPollCards(ids){if(!ids.length)return new Map();const {data}=await db.from('message_polls').select('id,message_id,question').in('message_id',ids);const polls=data||[];if(!polls.length)return new Map();const pids=polls.map(p=>p.id);const [opts,votes]=await Promise.all([db.from('message_poll_options').select('id,poll_id,option_text').in('poll_id',pids),db.from('message_poll_votes').select('poll_id,option_id,user_id').in('poll_id',pids)]);return new Map(polls.map(p=>[p.message_id,{...p,options:(opts.data||[]).filter(o=>o.poll_id===p.id),votes:votes.data||[]} ]));}
async function loadMessages(){
 if(!user||!peer)return;
 const box=$('#messages');
 const renderVersion=++messageRenderVersion;
 const previousTop=box.scrollTop;
 const wasNearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<=80;
 const shouldStickToBottom=forceChatBottomOnNextRender||chatAutoFollow||wasNearBottom;
 const {data,error}=await db.from('messages').select('id,sender_id,recipient_id,body,created_at,message_type,file_path,file_name,file_mime,file_size,reply_to_id').or(`and(sender_id.eq.${user.id},recipient_id.eq.${peer.id}),and(sender_id.eq.${peer.id},recipient_id.eq.${user.id})`).order('created_at',{ascending:true}).limit(500);
 if(renderVersion!==messageRenderVersion||!peer||currentScreen!=='conversation')return;
 if(error){box.innerHTML=`<p class="empty">Ошибка загрузки: ${esc(error.message)}</p>`;return;}
 const rows=data||[],ids=rows.map(m=>m.id),replyIds=[...new Set(rows.map(m=>m.reply_to_id).filter(Boolean))];
 recordIncomingReceipts(rows,document.visibilityState==='visible');
 let reactions=[],pins=new Set(),replyMap=new Map(),receiptMap=new Map();
 const extras=Promise.all([ids.length?db.from('message_reactions').select('message_id,user_id,emoji').in('message_id',ids):Promise.resolve({data:[]}),ids.length?db.from('message_pins').select('message_id').in('message_id',ids):Promise.resolve({data:[]}),replyIds.length?db.from('messages').select('id,body,sender_id,message_type,file_name').in('id',replyIds):Promise.resolve({data:[]}),ids.length?db.from('message_receipts').select('message_id,delivered_at,read_at').in('message_id',ids):Promise.resolve({data:[]})]).then(([rr,pr,qr,tr])=>{reactions=rr.data||[];pins=new Set((pr.data||[]).map(x=>x.message_id));replyMap=new Map((qr.data||[]).map(x=>[x.id,x]));receiptMap=new Map((tr.data||[]).map(x=>[x.message_id,x]));}).catch(e=>console.warn('Optional message details:',e.message||e));
 await Promise.race([extras,new Promise(resolve=>setTimeout(resolve,1200))]);
 if(renderVersion!==messageRenderVersion||!peer||currentScreen!=='conversation')return;
 const signedUrls=new Map();
 const attachmentRows=rows.filter(m=>!['text','sticker','poll'].includes(m.message_type)&&m.file_path);
 await Promise.all(attachmentRows.map(async m=>{
  const {data:signed,error:signErr}=await db.storage.from('neon-chat-files').createSignedUrl(m.file_path,3600);
  signedUrls.set(m.id,{signedUrl:signed?.signedUrl,error:signErr});
 }));
 if(renderVersion!==messageRenderVersion||!peer||currentScreen!=='conversation')return;
 const fragment=document.createDocumentFragment();
 let previousMessageDay=null;
 const todayStart=new Date();todayStart.setHours(0,0,0,0);
 const yesterdayStart=new Date(todayStart);yesterdayStart.setDate(yesterdayStart.getDate()-1);
 for(const m of rows){
  const messageDate=new Date(m.created_at),messageDay=[messageDate.getFullYear(),messageDate.getMonth(),messageDate.getDate()].join('-');
  if(messageDay!==previousMessageDay){
   const dayMarker=document.createElement('div');dayMarker.className='message-date-separator';
   const messageDayStart=new Date(messageDate);messageDayStart.setHours(0,0,0,0);
   if(messageDayStart.getTime()===todayStart.getTime())dayMarker.textContent=language==='ru'?'Сегодня':'Today';
   else if(messageDayStart.getTime()===yesterdayStart.getTime())dayMarker.textContent=language==='ru'?'Вчера':'Yesterday';
   else dayMarker.textContent=messageDate.toLocaleDateString(language==='ru'?'ru-RU':'en-US',{day:'numeric',month:'long',year:'numeric'});
   fragment.append(dayMarker);previousMessageDay=messageDay;
  }
  const b=document.createElement('div');b.className='bubble'+(m.sender_id===user.id?' mine':'');
  if(m.reply_to_id&&replyMap.has(m.reply_to_id)){const target=replyMap.get(m.reply_to_id),quote=document.createElement('div');quote.className='reply-quote';quote.textContent=(target.sender_id===user.id?'Вы: ':'Ответ: ')+(target.body||(target.message_type==='image'?'Фото':'Файл'));b.append(quote);}
  if(m.message_type==='text'||m.message_type==='sticker'||m.message_type==='poll'){const body=document.createElement('div');body.textContent=m.body||'';if(m.message_type==='sticker')body.className='message-sticker';b.append(body);}
  else{
   const signed=signedUrls.get(m.id),signErr=signed?.error;
   if(signErr){b.append(document.createTextNode('Не удалось открыть вложение: '+(m.file_name||'файл')));}
   else if(m.message_type==='image'&&m.file_mime?.startsWith('image/')){const a=document.createElement('a');a.href=signed.signedUrl;a.target='_blank';a.rel='noopener';const img=document.createElement('img');img.src=signed.signedUrl;img.alt=m.file_name||'Изображение';img.className='message-image';a.append(img);b.append(a);}
   else if(m.message_type==='audio'){const player=document.createElement('div');player.className='voice-message-player';const audio=document.createElement('audio');audio.className='voice-message-audio';audio.controls=true;audio.preload='metadata';audio.playsInline=true;audio.src=signed.signedUrl;audio.setAttribute('aria-label','Голосовое сообщение');const label=document.createElement('small');label.className='voice-message-label';label.textContent='🎙 Голосовое сообщение';player.append(audio,label);b.append(player);audio.addEventListener('error',()=>{if(!player.isConnected)return;const fallback=document.createElement('a');fallback.href=signed.signedUrl;fallback.target='_blank';fallback.rel='noopener';fallback.className='file-link';fallback.textContent='Не удалось воспроизвести. Открыть аудиофайл';player.replaceChildren(fallback);},{once:true});}
   else if(m.message_type==='video_note'){const player=document.createElement('div');player.className='video-note-player';const video=document.createElement('video');video.className='video-note-video';video.controls=true;video.playsInline=true;video.preload='metadata';video.src=signed.signedUrl;video.setAttribute('aria-label','Открыть видеокружок');video.classList.add('video-note-openable');video.addEventListener('click',()=>openVideoNoteViewer(signed.signedUrl));const label=document.createElement('small');label.className='video-note-label';label.textContent='◉ Видеосообщение';player.append(video,label);b.append(player);video.addEventListener('error',()=>{if(!player.isConnected)return;const fallback=document.createElement('a');fallback.href=signed.signedUrl;fallback.target='_blank';fallback.rel='noopener';fallback.className='file-link';fallback.textContent='Не удалось воспроизвести. Открыть видео';player.replaceChildren(fallback);},{once:true});}else{const a=document.createElement('a');a.href=signed.signedUrl;a.target='_blank';a.rel='noopener';a.download=m.file_name||'download';a.className='file-link';a.textContent='📎 '+(m.file_name||'Файл')+' · '+formatBytes(m.file_size||0);b.append(a);}
  }
  const mineReaction=reactions.find(x=>x.message_id===m.id&&x.user_id===user.id),counts=new Map();
  for(const r of reactions)if(r.message_id===m.id)counts.set(r.emoji,(counts.get(r.emoji)||0)+1);
  if(counts.size){const strip=document.createElement('div');strip.className='reaction-strip';for(const [emoji,count] of counts){const chip=document.createElement('span');chip.className='reaction-chip'+(mineReaction?.emoji===emoji?' mine-reaction':'');chip.textContent=emoji+' '+count;strip.append(chip);}b.append(strip);}
  attachMessageLongPress(b,m,pins.has(m.id));
  const tm=document.createElement('small');tm.className='message-time';tm.textContent=messageDate.toLocaleTimeString(language==='ru'?'ru-RU':'en-US',{hour:'2-digit',minute:'2-digit'});
  if(m.sender_id===user.id){const receipt=receiptMap.get(m.id),status=document.createElement('span');status.className='message-status'+(receipt?.read_at?' read':receipt?.delivered_at?' delivered':'');status.textContent=receipt?.delivered_at?'✓✓':'✓';status.setAttribute('aria-label',receipt?.read_at?'Прочитано':receipt?.delivered_at?'Доставлено':'Отправлено');tm.append(' ',status);}
  b.append(tm);fragment.append(b);
 }
 if(renderVersion!==messageRenderVersion)return;
 box.replaceChildren(fragment);
 requestAnimationFrame(()=>{
  if(renderVersion!==messageRenderVersion)return;
  box.scrollTop=shouldStickToBottom?box.scrollHeight:previousTop;
  if(shouldStickToBottom)chatAutoFollow=true;
  forceChatBottomOnNextRender=false;
 });
 refreshPeerPresence();
}
$('#messages').addEventListener('scroll',()=>{const box=$('#messages');chatAutoFollow=box.scrollHeight-box.scrollTop-box.clientHeight<=80;},{passive:true});
function beginReply(message){replyTarget=message;const bar=$('#replyBar');bar.classList.remove('hidden');$('#replyText').textContent=(message.sender_id===user.id?'Вы: ':'Ответ: ')+(message.body|| (message.message_type==='image'?'Фото':'Файл'));$('#messageInput').focus();}
function clearReply(){replyTarget=null;$('#replyBar').classList.add('hidden');$('#replyText').textContent='';}
function attachMessageLongPress(b,message,isPinned=false){
 let timer=null,opened=false,startX=0,startY=0;
 const cancel=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
 const show=()=>{timer=null;opened=true;openMessageMenu(b,message,isPinned);};
 b.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button!==0)return;if(e.target.closest('button,a,input'))return;opened=false;startX=e.clientX;startY=e.clientY;cancel();timer=setTimeout(show,480);});
 b.addEventListener('pointermove',e=>{if(timer!==null&&(Math.abs(e.clientX-startX)>12||Math.abs(e.clientY-startY)>12))cancel();});
 ['pointerup','pointercancel','pointerleave'].forEach(name=>b.addEventListener(name,cancel));
 b.addEventListener('contextmenu',e=>{e.preventDefault();if(!opened)show();});
 b.addEventListener('click',e=>{if(opened&&!e.target.closest('.message-context-menu')){e.preventDefault();e.stopPropagation();opened=false;}},true);
}
function closeMessageMenu(){document.querySelectorAll('.message-context-menu').forEach(el=>el.remove());}
function openMessageMenu(b,message,isPinned=false){
 closeMessageMenu();
 const menu=document.createElement('div');menu.className='message-context-menu';menu.setAttribute('role','group');menu.setAttribute('aria-label','Действия с сообщением');
 const reactions=document.createElement('div');reactions.className='context-reactions';
 for(const emoji of ['❤️','👍','😂','🔥','😮','😢','👎']){const button=document.createElement('button');button.type='button';button.className='context-emoji';button.textContent=emoji;button.addEventListener('click',e=>{e.stopPropagation();closeMessageMenu();setMessageReaction(message.id,emoji);});reactions.append(button);}
 menu.append(reactions);
 const addAction=(icon,label,handler,extra='')=>{const button=document.createElement('button');button.type='button';button.className='context-action'+(extra?' '+extra:'');button.innerHTML='<span>'+icon+'</span><b>'+label+'</b>';button.addEventListener('click',e=>{e.stopPropagation();closeMessageMenu();handler();});menu.append(button);};
 addAction('↩','Ответить',()=>beginReply(message));
 addAction('📋','Копировать',()=>copyMessageText(message));
 addAction('➦','Переслать',()=>forwardMessage(message));
 addAction('📌',isPinned?'Открепить':'Закрепить',()=>toggleMessagePin(message.id,isPinned));
 if(message.sender_id===user.id)addAction('🗑','Удалить',()=>deleteMessage(message),'danger');
 b.append(menu);
}
async function copyMessageText(message){
 const value=message.body||message.file_name|| (message.message_type==='image'?'Фото':message.message_type==='audio'?'Голосовое сообщение':'Вложение');
 try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(value);else{const area=document.createElement('textarea');area.value=value;document.body.append(area);area.select();document.execCommand('copy');area.remove();}msg('Скопировано.');}catch(e){alert('Не удалось скопировать текст.');}
}
async function forwardMessage(message){
 if(!user||!message)return;
 const existing=document.getElementById('forwardPicker');if(existing)existing.remove();
 const modal=document.createElement('section');modal.id='forwardPicker';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Переслать сообщение');
 modal.style.cssText='position:fixed;inset:0;z-index:10050;background:rgba(2,6,16,.82);backdrop-filter:blur(10px);display:flex;align-items:flex-end;justify-content:center;padding:12px';
 const panel=document.createElement('div');panel.style.cssText='width:min(100%,520px);max-height:82dvh;display:flex;flex-direction:column;background:var(--panel,#101a2b);color:var(--text,#fff);border:1px solid #30415d;border-radius:22px;padding:16px;box-shadow:0 20px 70px #0009';
 const title=document.createElement('h3');title.textContent='Переслать сообщение';title.style.cssText='margin:0 0 12px;font-size:18px';
 const preview=document.createElement('div');preview.textContent=message.body||message.file_name||(message.message_type==='image'?'📷 Фото':'📎 Вложение');preview.style.cssText='padding:10px 12px;margin-bottom:12px;border-radius:12px;background:#17263b;color:#b9c9df;font-size:13px;overflow-wrap:anywhere;max-height:56px;overflow:hidden';
 const tabs=document.createElement('div');tabs.style.cssText='display:flex;gap:8px;margin-bottom:10px';
 const makeTab=(label)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='flex:1;padding:10px;border:1px solid #31445f;border-radius:12px;background:#17263b;color:#dcecff;font-weight:700';return b;};
 const chatsTab=makeTab('Чаты'),friendsTab=makeTab('Друзья');tabs.append(chatsTab,friendsTab);
 const search=document.createElement('input');search.type='search';search.placeholder='Поиск по имени или NEON ID';search.style.cssText='width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1px solid #31445f;background:#0b1423;color:white;margin-bottom:10px;font:inherit';
 const list=document.createElement('div');list.style.cssText='overflow:auto;min-height:120px;max-height:42dvh;display:flex;flex-direction:column;gap:6px;padding:2px';
 const footer=document.createElement('div');footer.style.cssText='display:flex;gap:8px;margin-top:12px';
 const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Отмена';cancel.style.cssText='flex:1;padding:12px;border-radius:12px;background:#1a2940;color:white;border:1px solid #354763';
 const send=document.createElement('button');send.type='button';send.textContent='Переслать';send.disabled=true;send.style.cssText='flex:1;padding:12px;border-radius:12px;background:linear-gradient(110deg,#00cde9,#9b5cff);color:#07111d;border:0;font-weight:800;opacity:.5';
 footer.append(cancel,send);panel.append(title,preview,tabs,search,list,footer);modal.append(panel);document.body.append(modal);
 const selected=new Map();let mode='chats',peopleById=new Map(),busy=false;
 const close=()=>modal.remove();cancel.onclick=close;modal.addEventListener('click',e=>{if(e.target===modal)close();});
 const setMode=next=>{mode=next;chatsTab.style.background=mode==='chats'?'#07516a':'#17263b';friendsTab.style.background=mode==='friends'?'#07516a':'#17263b';render();};
 chatsTab.onclick=()=>setMode('chats');friendsTab.onclick=()=>setMode('friends');
 const updateSend=()=>{send.disabled=selected.size===0||busy;send.style.opacity=send.disabled?'.5':'1';send.textContent=selected.size?'Переслать ('+selected.size+')':'Переслать';};
 function render(){
  list.innerHTML='';const q=search.value.trim().toLowerCase();
  const values=[...peopleById.values()].filter(p=>(mode==='friends'?p.isFriend:p.hasChat)&&((p.display_name||p.neon_id||'').toLowerCase().includes(q)||(p.neon_id||'').toLowerCase().includes(q)));
  if(!values.length){const empty=document.createElement('p');empty.textContent=mode==='friends'?'В списке пока нет друзей.':'Пока нет активных чатов.';empty.style.cssText='text-align:center;color:#91a2ba;padding:22px 8px';list.append(empty);return;}
  for(const p of values){
   const row=document.createElement('button');row.type='button';row.style.cssText='display:flex;align-items:center;gap:10px;text-align:left;padding:10px;border:1px solid '+(selected.has(p.id)?'#00d9f5':'#263750')+';border-radius:13px;background:'+(selected.has(p.id)?'#103044':'#111d30')+';color:white';
   const avatar=document.createElement('span');avatar.textContent=(p.display_name||p.neon_id||'N').trim().charAt(0).toUpperCase();avatar.style.cssText='width:38px;height:38px;display:grid;place-items:center;border-radius:50%;background:#253b59;color:#42e7ff;font-weight:800;flex:none';
   const info=document.createElement('span');info.style.cssText='flex:1;min-width:0';const name=document.createElement('b');name.textContent=p.display_name||p.neon_id||'NEON';const id=document.createElement('small');id.textContent=p.neon_id||'';id.style.cssText='display:block;color:#9aabc1;margin-top:3px';info.append(name,id);
   const check=document.createElement('span');check.textContent=selected.has(p.id)?'✓':'○';check.style.cssText='font-size:20px;color:#39e5ff';row.append(avatar,info,check);
   row.onclick=()=>{if(selected.has(p.id))selected.delete(p.id);else selected.set(p.id,p);render();updateSend();};list.append(row);
  }
 }
 search.oninput=render;
 send.onclick=async()=>{
  if(busy||!selected.size)return;busy=true;updateSend();send.textContent='Отправляем…';
  const targets=[...selected.values()];let sent=0,failures=[];
  for(const target of targets){
   const payload={sender_id:user.id,recipient_id:target.id,body:message.body||'',message_type:message.message_type||'text'};
   if(message.message_type==='image'||message.message_type==='file'||message.message_type==='audio'||message.message_type==='video_note'){
    try{
     if(!message.file_path)throw new Error('У вложения отсутствует путь к файлу.');
     const {data:signed,error:signError}=await db.storage.from('neon-chat-files').createSignedUrl(message.file_path,300);if(signError)throw signError;
     const response=await fetch(signed.signedUrl);if(!response.ok)throw new Error('Не удалось скачать вложение.');
     const blob=await response.blob();const oldName=message.file_name||'forwarded-file';const safe=oldName.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-90)||'file';const path=user.id+'/'+crypto.randomUUID()+'-'+safe;
     const {error:uploadError}=await db.storage.from('neon-chat-files').upload(path,blob,{upsert:false,contentType:message.file_mime||blob.type||'application/octet-stream'});if(uploadError)throw uploadError;
     Object.assign(payload,{file_path:path,file_name:oldName,file_mime:message.file_mime||blob.type,file_size:blob.size});
    }catch(e){failures.push((target.display_name||target.neon_id)+': '+(e.message||'ошибка вложения'));continue;}
   }
   if(message.message_type==='poll'){payload.body='Опрос: '+(message.body||'');payload.message_type='text';}
   const {error}=await db.from('messages').insert(payload);
   if(error){if(payload.file_path)await db.storage.from('neon-chat-files').remove([payload.file_path]);failures.push((target.display_name||target.neon_id)+': '+error.message);continue;}
   sent++;
  }
  close();
  if(failures.length)alert('Переслано: '+sent+' из '+targets.length+'. Ошибки:\n'+failures.join('\n'));
  else alert('Сообщение переслано '+sent+' получателям.');
 };
 try{
  const {data:rows,error}=await db.from('messages').select('sender_id,recipient_id,created_at').or('sender_id.eq.'+user.id+',recipient_id.eq.'+user.id).order('created_at',{ascending:false}).limit(500);
  if(error)throw error;
  const chatIds=new Set();for(const row of rows||[]){const id=row.sender_id===user.id?row.recipient_id:row.sender_id;if(id&&id!==user.id)chatIds.add(id);}
  const {data:contactRows,error:contactError}=await db.from('contacts').select('contact_id').eq('user_id',user.id);
  if(contactError)throw contactError;
  const friendIds=new Set((contactRows||[]).map(x=>x.contact_id).filter(id=>id&&id!==user.id));
  const allIds=[...new Set([...chatIds,...friendIds])];
  if(allIds.length){const {data:people,error:peopleError}=await db.rpc('neon_get_public_profiles',{p_user_ids:allIds});if(peopleError)throw peopleError;for(const p of people||[])peopleById.set(p.id,{...p,hasChat:chatIds.has(p.id),isFriend:friendIds.has(p.id)});}
  setMode('chats');updateSend();
 }catch(e){list.innerHTML='';const error=document.createElement('p');error.textContent='Не удалось загрузить список получателей: '+(e.message||'ошибка');error.style.cssText='color:#ff9b9b;padding:16px';list.append(error);send.disabled=true;}
}

async function deleteMessage(message){
 if(message.sender_id!==user.id)return;
 if(!confirm('Удалить это сообщение у всех участников чата?'))return;
 const {error}=await db.from('messages').delete().eq('id',message.id).eq('sender_id',user.id);
 if(error){alert('Не удалось удалить сообщение: '+error.message);return;}
 await loadMessages();
}
async function setMessageReaction(messageId,emoji){if(!user||!emoji)return;const {data:existing,error:lookupError}=await db.from('message_reactions').select('emoji').eq('message_id',messageId).eq('user_id',user.id).maybeSingle();if(lookupError){alert('Не удалось проверить реакцию: '+lookupError.message);return;}if(existing?.emoji===emoji){const {error}=await db.from('message_reactions').delete().eq('message_id',messageId).eq('user_id',user.id);if(error){alert('Не удалось убрать реакцию: '+error.message);return;}}else{const {error:delError}=await db.from('message_reactions').delete().eq('message_id',messageId).eq('user_id',user.id);if(delError){alert('Не удалось изменить реакцию: '+delError.message);return;}const {error}=await db.from('message_reactions').insert({message_id:messageId,user_id:user.id,emoji});if(error){alert('Не удалось поставить реакцию: '+error.message);return;}}await loadMessages();}
async function toggleMessagePin(messageId,isPinned){const result=isPinned?await db.from('message_pins').delete().eq('message_id',messageId):await db.from('message_pins').insert({message_id:messageId,pinned_by:user.id});if(result.error){alert('Не удалось изменить закрепление: '+result.error.message);return;}await loadMessages();}
function formatBytes(n){if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1)+' KB';return (n/1048576).toFixed(1)+' MB';}
async function uploadChatFile(file){if(!user||!peer||!file)return;const allowed=['image/jpeg','image/png','image/webp','image/heic','image/heif','application/pdf','text/plain','application/zip','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];if(file.size>15*1024*1024||(!allowed.includes(file.type)&&! /\.(docx|xlsx)$/i.test(file.name))){alert(language==='ru'?'Можно отправлять JPG, PNG, WebP, PDF, TXT, ZIP, DOCX и XLSX до 15 МБ.':'Allowed: JPG, PNG, WebP, PDF, TXT, ZIP, DOCX and XLSX up to 15 MB.');return;}const btn=$('#attachBtn');btn.disabled=true;try{const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_').slice(-90)||'file';const path=`${user.id}/${crypto.randomUUID()}-${safe}`;const {error:upErr}=await db.storage.from('neon-chat-files').upload(path,file,{upsert:false,contentType:file.type||'application/octet-stream'});if(upErr)throw upErr;const isImage=file.type.startsWith('image/');const {error:msgErr}=await db.from('messages').insert({sender_id:user.id,recipient_id:peer.id,body:isImage?'Фото':'Файл: '+file.name,message_type:isImage?'image':'file',file_path:path,file_name:file.name,file_mime:file.type||'application/octet-stream',file_size:file.size});if(msgErr){await db.storage.from('neon-chat-files').remove([path]);throw msgErr;}await loadMessages();}catch(e){alert((language==='ru'?'Не удалось отправить файл: ':'File upload failed: ')+(e.message||'Unknown error'));}finally{btn.disabled=false;$('#chatFile').value='';}}
$('#voiceBtn').onclick=()=>{if(recorder&&recorder.state==='recording')stopVoiceRecord();else startVoiceRecord();};
$('#videoNoteViewerClose')?.addEventListener('click',closeVideoNoteViewer);$('#videoNoteViewer')?.addEventListener('click',e=>{if(e.target.id==='videoNoteViewer')closeVideoNoteViewer();});document.addEventListener('keydown',e=>{if(e.key==='Escape')closeVideoNoteViewer();});const videoNoteBtn=$('#videoNoteBtn');videoNoteBtn?.addEventListener('pointerdown',e=>{if(e.button!==undefined&&e.button!==0)return;e.preventDefault();videoNoteBtn.setPointerCapture?.(e.pointerId);startVideoNoteRecord();});videoNoteBtn?.addEventListener('pointerup',e=>{e.preventDefault();stopVideoNoteRecord();});videoNoteBtn?.addEventListener('pointercancel',()=>cancelVideoNoteRecord());videoNoteBtn?.addEventListener('contextmenu',e=>e.preventDefault());$('#videoFlipBtn')?.addEventListener('click',flipVideoNoteCamera);syncComposerActions();
$('#pollBtn').onclick=createPoll;
$('#stickerBtn').onclick=()=>{const choices=['❤️','😂','🔥','👍','😍','🎉','😎','🤝','💯','🥳'];const chosen=prompt('Выбери стикер: '+choices.join(' '),'❤️');if(chosen&&choices.includes(chosen.trim()))sendSticker(chosen.trim());else if(chosen)alert('Такого стикера пока нет в наборе NEON.');};
$('#expiryBtn').onclick=setExpiry;
$('#themeBtn').onclick=cycleChatTheme;
$('#findMessageBtn').onclick=searchInChat;
$('#profileQrBtn').onclick=showProfileQR;
$('#qrCloseBtn').onclick=closeProfileQR;
$('#qrViewer').onclick=e=>{if(e.target.id==='qrViewer')closeProfileQR();};
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeProfileQR();});
async function inviteFriends(){
 const inviteUrl=window.location.origin+window.location.pathname;
 const inviteText=language==='ru'
  ? 'Присоединяйся к NEON! Общайся по своим правилам: '+inviteUrl
  : 'Join me on NEON! Your connection. Your rules: '+inviteUrl;
 try{
  if(typeof navigator.share==='function'){
   await navigator.share({title:'NEON Messenger',text:inviteText,url:inviteUrl});
  }else if(navigator.clipboard?.writeText){
   await navigator.clipboard.writeText(inviteText);
   alert(language==='ru'?'Ссылка-приглашение скопирована. Отправь её друзьям!':'Invite link copied. Send it to your friends!');
  }else{
   const field=document.createElement('textarea');field.value=inviteText;field.setAttribute('readonly','');field.style.position='fixed';field.style.opacity='0';document.body.append(field);field.select();
   const copied=document.execCommand('copy');field.remove();
   alert(copied?(language==='ru'?'Ссылка-приглашение скопирована.':'Invite link copied.'):(language==='ru'?'Не удалось скопировать ссылку.':'Could not copy the invite link.'));
  }
 }catch(error){if(error?.name!=='AbortError')alert(language==='ru'?'Не удалось открыть меню отправки. Скопируй ссылку вручную: '+inviteUrl:'Could not open sharing. Copy this link: '+inviteUrl);}
}
$('#notifyBtn').onclick=enableNotifications;
$('#inviteFriendsBtn').onclick=inviteFriends;
$('#showLogin').onclick=()=>showAuth('login');$('#showRegister').onclick=()=>showAuth('register');
$('#registerForm').onsubmit=async e=>{e.preventDefault();const name=$('#regName').value.trim(),email=$('#regContact').value.trim().toLowerCase(),password=$('#regPassword').value;if(password.length<8){msg('Пароль должен содержать минимум 8 символов.');return;}if(!name){msg('Введи имя, пустое поле не прокатит.');return;}let neonId=$('#regId').value.trim().toLowerCase();if(!neonId.startsWith('@'))neonId='@'+neonId;if(!/^@[a-z0-9_]{3,24}$/.test(neonId)){msg('NEON ID: 3–24 латинских букв, цифр или подчёркиваний после @.');return;}const btn=$('#registerForm button[type=submit]');btn.disabled=true;msg('Создаём аккаунт…');let result;try{result=await db.auth.signUp({email,password,options:{data:{display_name:name,neon_id:neonId},emailRedirectTo:location.origin+location.pathname}});}catch(err){msg('Не удалось связаться с сервером: '+(err?.message||'неизвестная ошибка'));return;}finally{btn.disabled=false;}const {data,error}=result;if(error){msg('Ошибка регистрации: '+error.message);return;}if(data.session&&data.user){msg('Аккаунт создан!');await enter(data.user);}else{showAuth('login');msg('Аккаунт создан. Подтверди почту по ссылке из письма, затем войди.');}};
$('#loginForm').onsubmit=async e=>{e.preventDefault();const btn=$('#loginForm button[type=submit]');btn.disabled=true;msg('Входим…');let result;try{result=await db.auth.signInWithPassword({email:$('#loginContact').value.trim().toLowerCase(),password:$('#loginPassword').value});}catch(err){msg('Не удалось связаться с сервером: '+(err?.message||'неизвестная ошибка'));return;}finally{btn.disabled=false;}const {data,error}=result;if(error){msg('Ошибка входа: '+error.message);return;}await enter(data.user);};
$('#forgotPassword').onclick=async()=>{const email=$('#loginContact').value.trim().toLowerCase();if(!email){msg('Сначала введи свою электронную почту.');$('#loginContact').focus();return;}const btn=$('#forgotPassword');btn.disabled=true;msg('Отправляем письмо для восстановления…');try{const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+window.location.pathname});if(error)throw error;msg('Если аккаунт с этой почтой существует, письмо для восстановления отправлено. Проверь входящие и папку «Спам».');}catch(err){msg('Не удалось отправить письмо: '+(err.message||'неизвестная ошибка'));}finally{btn.disabled=false;}};
$('#resetPasswordForm').onsubmit=async e=>{e.preventDefault();const password=$('#newPassword').value;const btn=$('#resetPasswordForm button[type=submit]');if(password.length<8){msg('Пароль должен содержать не менее 8 символов.');return;}btn.disabled=true;msg('Сохраняем новый пароль…');try{const {data,error}=await db.auth.updateUser({password});if(error)throw error;$('#newPassword').value='';$('#resetPasswordForm').classList.add('hidden');passwordRecoveryPending=false;history.replaceState(null,document.title,location.pathname+location.search);await enter(data.user);msg('Пароль успешно изменён. Ты снова в NEON.');}catch(err){msg('Не удалось изменить пароль: '+(err.message||'ссылка могла истечь. Запроси новую.'));}finally{btn.disabled=false;}};
$('#resendConfirmation').onclick=async()=>{const email=$('#loginContact').value.trim().toLowerCase();if(!email){msg('Сначала введи свою электронную почту.');$('#loginContact').focus();return;}const btn=$('#resendConfirmation');btn.disabled=true;msg('Отправляем письмо подтверждения…');try{const {error}=await db.auth.resend({type:'signup',email,options:{emailRedirectTo:location.origin+location.pathname}});if(error)throw error;msg('Если для этой почты есть неподтверждённый аккаунт, новое письмо отправлено. Проверь входящие и папку «Спам».');}catch(err){msg('Не удалось отправить письмо: '+(err?.message||'неизвестная ошибка'));}finally{btn.disabled=false;}};
$('#savePrivacyBtn').onclick=async()=>{if(!user)return;const btn=$('#savePrivacyBtn');btn.disabled=true;try{const last_seen_visibility=$('#privacyLastSeen').value,avatar_visibility=$('#privacyAvatar').value;if(!['everyone','contacts','nobody'].includes(last_seen_visibility)||!['everyone','contacts','nobody'].includes(avatar_visibility))throw new Error('Недопустимое значение приватности.');const {error}=await db.from('profile_private').update({last_seen_visibility,avatar_visibility}).eq('user_id',user.id);if(error)throw error;profile={...profile,last_seen_visibility,avatar_visibility};avatarUrlCache.clear();alert(language==='ru'?'Настройки приватности сохранены.':'Privacy settings saved.');}catch(err){alert((language==='ru'?'Не удалось сохранить приватность: ':'Could not save privacy: ')+(err.message||'Unknown error'));}finally{btn.disabled=false;}};
$('#profileForm').onsubmit=async e=>{e.preventDefault();if(!user)return;const btn=$('#profileForm button[type=submit]');btn.disabled=true;try{const display_name=$('#editName').value.trim(),status_text=$('#editStatus').value.trim();if(!display_name)throw new Error(language==='ru'?'Имя не может быть пустым.':'Name cannot be empty.');const rawPhone=$('#phoneNumber').value.trim(),normalizedPhone=rawPhone?rawPhone.replace(/[\s().-]/g,''):'';if(normalizedPhone&&!/^\+[1-9][0-9]{7,14}$/.test(normalizedPhone))throw new Error('Укажи номер в международном формате, например +79991234567.');const {error}=await db.from('profiles').update({display_name}).eq('id',user.id);if(error)throw error;const {error:statusError}=await db.from('profile_private').update({status_text}).eq('user_id',user.id);if(statusError)throw statusError;const {error:phoneError}=await db.rpc('neon_set_phone',{p_phone:normalizedPhone||null,p_discoverable:$('#phoneDiscoverable').checked});if(phoneError)throw phoneError;profile={...profile,display_name,status_text};$('#profileName').textContent=display_name;$('#profileStatus').textContent=status_text;paintAvatar($('#profileAvatar'),profile);alert(t('profileSaved'));}catch(err){alert((language==='ru'?'Не удалось сохранить профиль: ':'Could not save profile: ')+(err.message||'Unknown error'));}finally{btn.disabled=false;}};
$('#avatarFile').onchange=async e=>{const file=e.target.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>3*1024*1024){alert(t('badImage'));e.target.value='';return;}const input=e.target;input.disabled=true;try{const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const path=`${user.id}/avatar.${ext}`;const {error:uploadError}=await db.storage.from('neon-avatars').upload(path,file,{upsert:true,contentType:file.type,cacheControl:'3600'});if(uploadError)throw uploadError;const avatar_url=path;avatarUrlCache.clear();const {error}=await db.from('profiles').update({avatar_url}).eq('id',user.id);if(error)throw error;profile={...profile,avatar_url};paintAvatar($('#profileAvatar'),profile);alert(language==='ru'?'Фото профиля обновлено.':'Profile photo updated.');}catch(err){alert((language==='ru'?'Не удалось загрузить фото: ':'Could not upload photo: ')+(err.message||'Unknown error'));}finally{input.disabled=false;input.value='';}};
$('#logoutBtn').onclick=async()=>{if(poller){clearInterval(poller);poller=null;}await stopRealtime();await stopPresence();await db.auth.signOut();user=null;profile=null;peer=null;showAuth('login');};
$('#deleteAccountBtn').onclick=async()=>{
  if(!user)return;
  if(!confirm('Удалить аккаунт NEON без возможности восстановления? Будут удалены профиль, контакты, сообщения, файлы и связанные данные.'))return;
  const confirmation=prompt('Для подтверждения введи DELETE');
  if(confirmation!=='DELETE'){alert('Удаление отменено.');return;}
  const btn=$('#deleteAccountBtn');btn.disabled=true;btn.textContent='Удаляем аккаунт…';
  try{
    const {data,error}=await db.functions.invoke('delete-account',{body:{confirmation:'DELETE'}});
    if(error)throw error;
    if(!data?.ok)throw new Error(data?.error||'Не удалось удалить аккаунт.');
    if(poller){clearInterval(poller);poller=null;}
    await stopRealtime();await stopPresence();
    await db.auth.signOut();user=null;profile=null;peer=null;showAuth('login');
    alert(data.storage_cleanup_pending?'Аккаунт удалён. Часть файлов требует дополнительной очистки.':'Аккаунт и связанные данные удалены.');
  }catch(err){
    alert((err?.message||'Ошибка удаления аккаунта')+' Если недавно не выполнялся повторный вход, выйди и войди снова, затем повтори удаление.');
  }finally{btn.disabled=false;btn.textContent='Удалить аккаунт';}
};
$('#sendForm').onsubmit=async e=>{
 e.preventDefault();
 const input=$('#messageInput'),sendButton=$('#sendMessageBtn'),body=input.value.trim();
 if(!body||!peer||!user)return;
 if(blockedUserIds.has(peer.id)){alert('Ты заблокировал этого пользователя. Сначала разблокируй его.');return;}
 const senderId=user.id,recipientId=peer.id,messageId=crypto.randomUUID();
 const replyId=replyTarget?.id||null;
 const expiry=nextExpiryMinutes?new Date(Date.now()+nextExpiryMinutes*60000).toISOString():null;
 input.disabled=true;if(sendButton)sendButton.disabled=true;
 let saved=false;
 try{
  const {data,error}=await db.from('messages').insert({
   id:messageId,sender_id:senderId,recipient_id:recipientId,body,message_type:'text',
   reply_to_id:replyId,expires_at:expiry
  }).select('id').single();
  if(error)throw error;
  if(!data?.id||data.id!==messageId)throw new Error('Сервер не подтвердил сохранение сообщения. Текст оставлен в поле ввода.');
  saved=true;
 }catch(err){
  console.error('NEON message send failed:',err);
  alert('Не удалось подтвердить отправку: '+(err?.message||'неизвестная ошибка')+'. Сообщение осталось в поле ввода.');
 }finally{
  input.disabled=false;if(sendButton)sendButton.disabled=false;
 }
 if(!saved)return;
 nextExpiryMinutes=0;$('#expiryBtn').textContent='⏳';
 window.playNeonSound?.('outgoing');
 input.value='';syncComposerActions();clearReply();
 await loadMessages();
};
$('#cancelReply').onclick=clearReply;
$('#attachBtn').onclick=()=>$('#chatFile').click();$('#chatFile').onchange=()=>{const f=$('#chatFile').files?.[0];if(f)uploadChatFile(f);};$('#messageInput').addEventListener('input',()=>{sendTyping();syncComposerActions();});
$('#search').oninput=loadChats;const createMenu=$('#createMenu'),createToggle=$('#createMenuToggle');const closeCreateMenu=()=>{createMenu?.classList.add('hidden');createToggle?.setAttribute('aria-expanded','false');};createToggle?.addEventListener('click',()=>{const opening=createMenu.classList.contains('hidden');createMenu.classList.toggle('hidden',!opening);createToggle.setAttribute('aria-expanded',String(opening));});document.addEventListener('click',e=>{if(!e.target.closest('.create-menu-wrap'))closeCreateMenu();});$('#newConversationBtn').onclick=()=>{closeCreateMenu();peer=null;screen('contacts');loadSavedContacts();renderSavedContacts();$('#contactSearch')?.focus();};let searchTimer;$('#contactSearch').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(searchPeople,350);};
$('#messageContact').onclick=()=>openPeer(peer);$('#peerProfileBtn').onclick=()=>{if(peer)showContact(peer,'conversation');};$('#toggleContact').onclick=async()=>{if(!user||!peer)return;const id=peer.id;if(savedContactIds.has(id)){const {error}=await db.from('contacts').delete().eq('user_id',user.id).eq('contact_id',id);if(error){alert('Не удалось удалить контакт: '+error.message);return;}savedContactIds.delete(id);}else{const {error}=await db.from('contacts').insert({user_id:user.id,contact_id:id});if(error){alert('Не удалось добавить контакт: '+error.message);return;}savedContactIds.add(id);}$('#toggleContact').textContent=savedContactIds.has(id)?t('removeContact'):t('addContact');if(currentScreen==='contacts')await renderSavedContacts();};$('#back').onclick=()=>{peer=null;profileReturnScreen='contacts';screen('home');if(!realtimeReady)startPolling();loadChats();};$('#contactBack').onclick=()=>{const destination=profileReturnScreen==='conversation'&&peer?'conversation':'contacts';screen(destination);if(destination==='contacts'){peer=null;loadSavedContacts();renderSavedContacts();}else{refreshPeerPresence();}};
document.querySelectorAll('.tab').forEach(b=>b.onclick=()=>{peer=null;screen(b.dataset.tab);if(b.dataset.tab==='home'){loadChats();loadStories();}if(b.dataset.tab==='contacts'){loadSavedContacts();renderSavedContacts();}if(b.dataset.tab==='music'&&!window.NEONMusicLoaded){window.NEONMusicLoaded=true;const s=document.createElement('script');s.src='./music.js?v=20261227-mywave2';s.onerror=()=>{window.NEONMusicLoaded=false;const root=document.querySelector('#musicRoot');if(root)root.innerHTML='<p class="music-error">Не удалось загрузить музыкальный модуль. Проверь интернет и повтори.</p>';};document.body.appendChild(s);}if(!realtimeReady)startPolling();});
$('#langBtn').onclick=()=>{language=language==='ru'?'en':'ru';safeStorage.setItem('neon-language',language);applyLanguage();};
$('#appThemeBtn').onclick=()=>{
  const next=document.body.dataset.appTheme==='light'?'dark':'light';
  safeStorage.setItem('neon-app-theme',next);
  applyAppTheme();
};
db.auth.onAuthStateChange((event,session)=>{if(event==='PASSWORD_RECOVERY'){passwordRecoveryPending=true;showAuth('login');$('#loginForm').classList.add('hidden');$('#resetPasswordForm').classList.remove('hidden');msg('Ссылка подтверждена. Введи новый пароль.');}if(event==='SIGNED_OUT'){passwordRecoveryPending=false;stopRealtime();stopPresence();if(poller){clearInterval(poller);poller=null;}user=null;profile=null;peer=null;showAuth('login');}});
(async()=>{try{const {data,error}=await withTimeout(db.auth.getSession(),12000,'Сервер авторизации отвечает слишком долго. Проверь интернет и попробуй ещё раз.');if(error)throw error;if(passwordRecoveryPending){showAuth('login');$('#loginForm').classList.add('hidden');$('#resetPasswordForm').classList.remove('hidden');msg(data.session?.user?'Ссылка восстановления активна. Введи новый пароль.':'Проверяем ссылку восстановления…');}else if(data.session?.user)await enter(data.session.user);else showAuth('register');}catch(e){console.error('NEON startup failed',e);showAuth('login');msg('Не удалось запустить NEON: '+(e?.message||'ошибка подключения')+'. Проверь интернет и попробуй войти ещё раз.');}})();
applyLanguage();
applyAppTheme();
document.addEventListener('visibilitychange',()=>{if(!user)return;if(document.visibilityState==='hidden')db.from('profile_private').update({last_seen_at:new Date().toISOString()}).eq('user_id',user.id);else if(peer&&currentScreen==='conversation')loadMessages();});
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));


/* iOS Safari keyboard handling: track the visual viewport, not the layout viewport. */
(function initNeonVisualViewport(){
 const root=document.documentElement;
 const update=()=>{
  const vv=window.visualViewport;
  const height=vv?vv.height:window.innerHeight;
  const top=vv?vv.offsetTop:0;
  root.style.setProperty('--neon-vh',Math.max(1,Math.round(height))+'px');
  root.style.setProperty('--neon-vv-top',Math.max(0,Math.round(top))+'px');
  const keyboardOpen=!!vv&&(window.innerHeight-vv.height)>120;
  document.body.classList.toggle('neon-keyboard-open',keyboardOpen);
 };
 update();
 window.addEventListener('resize',update,{passive:true});
 window.visualViewport?.addEventListener('resize',update,{passive:true});
 window.visualViewport?.addEventListener('scroll',update,{passive:true});
 document.addEventListener('focusin',event=>{
  if(event.target?.id==='messageInput'){
   update();
   requestAnimationFrame(()=>{const box=document.querySelector('#messages');if(box)box.scrollTop=box.scrollHeight;});
  }
 });
 document.addEventListener('focusout',()=>setTimeout(update,80));
})();


/* NEON CALLS v1: WebRTC one-to-one voice/video with Supabase Realtime signaling. */
(function initNeonCalls(){
 if(window.__neonCallsBooted)return;window.__neonCallsBooted=true;
 const state={pc:null,stream:null,session:null,peerId:null,peerName:'NEON',caller:null,callee:null,kind:'audio',incoming:null,channel:null,pendingIce:[],iceQueue:[],remoteReady:false,ending:false,timeout:null};
 const q=s=>document.querySelector(s);
 const style=document.createElement('style');
 style.textContent='.neon-call-actions{display:flex;gap:8px;margin-left:auto}.neon-call-action{width:40px;height:40px;display:grid;place-items:center;border:1px solid #245b70;border-radius:13px;background:linear-gradient(145deg,#101d2b,#171629);color:#31e7ff;box-shadow:0 0 0 1px #31e7ff12,inset 0 0 14px #9b72ff0b;transition:background .18s ease,box-shadow .18s ease,transform .18s ease}.neon-call-action svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}.neon-call-action:active{background:#172d48;box-shadow:0 0 15px #31e7ff55;transform:scale(.94)}.neon-call-overlay[hidden]{display:none!important}.neon-call-overlay{position:fixed;inset:0;z-index:100500;background:radial-gradient(ellipse at 50% 20%,#292044,#080910 70%);display:flex;align-items:flex-start;justify-content:center;overflow-y:auto;overflow-x:hidden;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:22px;color:#fff;font-family:system-ui,sans-serif}.neon-call-card{flex:0 0 auto;margin:auto 0;width:min(100%,390px);border:1px solid #55406d;border-radius:28px;background:#11101bef;box-shadow:0 20px 80px #000b;padding:26px 22px;text-align:center}.neon-call-avatar{width:92px;height:92px;margin:12px auto 18px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(135deg,#a855f7,#299bff);font-size:34px;font-weight:800}.neon-call-title{font-size:24px;font-weight:800;margin:0 0 6px}.neon-call-status{color:#bcb2cb;font-size:14px;min-height:22px}.neon-call-video{width:100%;aspect-ratio:3/4;max-height:42vh;object-fit:cover;border-radius:18px;background:#050509;margin-top:14px}.neon-call-remote{width:100%;aspect-ratio:4/3;max-height:42vh;object-fit:cover;border-radius:18px;background:#050509;margin-top:14px}.neon-call-controls{display:flex;justify-content:center;gap:16px;margin-top:24px;flex-wrap:wrap}.neon-call-control{width:58px;height:58px;border:0;border-radius:50%;background:#302a3d;color:#fff;font-size:23px}.neon-call-control.end{background:#e3445b}.neon-call-control.accept{background:#18a66a}.neon-call-note{font-size:11px;color:#8f879c;line-height:1.45;margin:18px 0 0}';
 document.head.append(style);
 function overlay(){let x=q('#neonCallOverlay');if(x)return x;x=document.createElement('div');x.id='neonCallOverlay';x.className='neon-call-overlay';x.hidden=true;x.innerHTML='<div class="neon-call-card"><div class="neon-call-title" id="neonCallTitle">NEON CALLS</div><div class="neon-call-avatar" id="neonCallAvatar">N</div><div class="neon-call-status" id="neonCallStatus">Подключение…</div><video id="neonCallRemote" class="neon-call-remote" autoplay playsinline></video><video id="neonCallLocal" class="neon-call-video" autoplay muted playsinline></video><div class="neon-call-controls" id="neonCallControls"></div><p class="neon-call-note">WebRTC шифрует медиапоток при передаче. Сквозное шифрование приложения пока не реализовано.</p></div>';document.body.append(x);return x;}
 function show(title,msg,buttons){overlay().hidden=false;q('#neonCallTitle').textContent=title;q('#neonCallStatus').textContent=msg;q('#neonCallAvatar').textContent=(state.peerName||'N').slice(0,1).toUpperCase();q('#neonCallControls').replaceChildren(...buttons);}
 function setStatus(v){if(q('#neonCallStatus'))q('#neonCallStatus').textContent=v;}
 function hide(){if(q('#neonCallOverlay'))q('#neonCallOverlay').hidden=true;}
 function button(label,cls,fn){const b=document.createElement('button');b.type='button';b.className='neon-call-control '+(cls||'');b.textContent=label;b.onclick=fn;return b;}
 function id(){return crypto.randomUUID?crypto.randomUUID():Date.now().toString(36)+Math.random().toString(36).slice(2);}
 async function signal(type,data={}){const {error}=await db.from('call_signals').insert({caller_id:state.caller,callee_id:state.callee,sender_id:user.id,event_type:type,payload:{...data,session_id:state.session}});if(error)throw error;}
 async function media(kind){if(!navigator.mediaDevices?.getUserMedia)throw new Error('Нет доступа к микрофону/камере. Нужен актуальный Safari или Chrome и HTTPS.');return navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:kind==='video'?{facingMode:'user',width:{ideal:720},height:{ideal:960}}:false});}
 async function pcSetup(){const configuredIce=Array.isArray(window.NEON_TURN_SERVERS)&&window.NEON_TURN_SERVERS.length?window.NEON_TURN_SERVERS:[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']}];const pc=new RTCPeerConnection({iceServers:configuredIce,iceCandidatePoolSize:4});state.pc=pc;state.remoteReady=false;state.iceQueue=[];state.stream.getTracks().forEach(t=>pc.addTrack(t,state.stream));pc.onicecandidate=e=>{if(e.candidate)signal('ice',{candidate:e.candidate.toJSON()}).catch(err=>console.warn('NEON ICE',err));};pc.ontrack=e=>{if(e.streams[0]){q('#neonCallRemote').srcObject=e.streams[0];q('#neonCallRemote').hidden=e.streams[0].getVideoTracks().length===0;}};pc.onconnectionstatechange=()=>{if(pc.connectionState==='connected'){setStatus('На связи');clearTimeout(state.timeout);}if(['failed','disconnected'].includes(pc.connectionState))setStatus('Соединение прервано');};return pc;}
 async function ice(c){if(!state.pc||!c)return;const v=new RTCIceCandidate(c);if(state.remoteReady){try{await state.pc.addIceCandidate(v);}catch(e){console.warn('NEON ICE candidate',e);}}else state.iceQueue.push(v);}
 async function flushIce(){state.remoteReady=true;for(const c of state.iceQueue.splice(0)){try{await state.pc.addIceCandidate(c);}catch(e){console.warn(e);}}}
 function controls(kind){return [button('🎙','',()=>{const t=state.stream?.getAudioTracks()[0];if(t){t.enabled=!t.enabled;setStatus(t.enabled?'Микрофон включён':'Микрофон выключен');}}),...(kind==='video'?[button('📷','',()=>{const t=state.stream?.getVideoTracks()[0];if(t){t.enabled=!t.enabled;setStatus(t.enabled?'Камера включена':'Камера выключена');}})]:[]),button('✕','end',end)];}
 async function outgoing(kind){
  if(!user||!peer||state.pc)return;if(peerBlockedByMe){alert('Нельзя позвонить заблокированному пользователю.');return;}
  state.peerId=peer.id;state.peerName=peer.display_name||peer.neon_id||'NEON';state.session=id();state.caller=user.id;state.callee=peer.id;state.kind=kind;
  try{show(state.peerName,'Запрашиваем доступ к устройствам…',[]);state.stream=await media(kind);const pc=await pcSetup();q('#neonCallLocal').srcObject=state.stream;q('#neonCallLocal').hidden=kind!=='video';q('#neonCallRemote').hidden=kind!=='video';show(state.peerName,'Вызов…',controls(kind));const offer=await pc.createOffer();await pc.setLocalDescription(offer);await signal('offer',{description:pc.localDescription.toJSON(),kind});setStatus('Ожидаем ответа…');state.timeout=setTimeout(()=>{if(state.pc&&state.pc.connectionState!=='connected'){end();alert('Нет ответа от собеседника.');}},45000);}catch(e){console.error(e);await cleanup();alert('Не удалось начать звонок: '+(e.message||'ошибка'));}
 }
 async function accept(){
  const row=state.incoming;if(!row)return;const p=row.payload||{};
  try{state.peerId=row.sender_id;state.peerName=state.incomingName||'NEON';state.session=p.session_id;state.caller=row.caller_id;state.callee=row.callee_id;state.kind=p.kind==='video'?'video':'audio';state.stream=await media(state.kind);const pc=await pcSetup();q('#neonCallLocal').srcObject=state.stream;q('#neonCallLocal').hidden=state.kind!=='video';q('#neonCallRemote').hidden=state.kind!=='video';await pc.setRemoteDescription(new RTCSessionDescription(p.description));await flushIce();for(const item of state.pendingIce.splice(0)){if(item.sid===state.session)await ice(item.candidate);}const answer=await pc.createAnswer();await pc.setLocalDescription(answer);await signal('answer',{description:pc.localDescription.toJSON()});show(state.peerName,state.kind==='video'?'Видеозвонок':'Голосовой звонок',controls(state.kind));state.incoming=null;}catch(e){console.error(e);await cleanup();alert('Не удалось принять звонок: '+(e.message||'ошибка'));}
 }
 async function reject(){if(state.incoming){const r=state.incoming;state.peerId=r.sender_id;state.session=r.payload?.session_id;state.caller=r.caller_id;state.callee=r.callee_id;try{await signal('reject');}catch(e){console.warn(e);}state.incoming=null;}hide();}
 async function cleanup(){clearTimeout(state.timeout);try{state.pc?.close();}catch(_){}state.stream?.getTracks().forEach(t=>t.stop());state.pc=null;state.stream=null;state.peerId=null;state.session=null;state.caller=null;state.callee=null;state.incoming=null;state.iceQueue=[];state.pendingIce=[];state.remoteReady=false;state.ending=false;if(q('#neonCallRemote'))q('#neonCallRemote').srcObject=null;if(q('#neonCallLocal'))q('#neonCallLocal').srcObject=null;hide();}
 async function end(){if(state.ending)return;state.ending=true;if(state.pc&&state.session){try{await signal('hangup');}catch(e){console.warn(e);}}await cleanup();}
 async function receive(row){
  if(!row||!user||row.sender_id===user.id)return;const p=row.payload||{},sid=p.session_id;if(!sid)return;
  if(row.event_type==='ice'&&row.callee_id===user.id&&!state.pc){state.pendingIce.push({sid,candidate:p.candidate});return;}
  if(row.event_type==='offer'&&row.callee_id===user.id){
   if(state.pc||state.incoming){try{await db.from('call_signals').insert({caller_id:row.caller_id,callee_id:row.callee_id,sender_id:user.id,event_type:'busy',payload:{session_id:sid}});}catch(_){}return;}
   const {data}=await db.from('profiles').select('display_name,neon_id').eq('id',row.sender_id).maybeSingle();state.incoming=row;state.incomingName=data?.display_name||data?.neon_id||'NEON';state.peerName=state.incomingName;show('Входящий '+(p.kind==='video'?'видеозвонок':'звонок'),state.incomingName,[button('✕','end',reject),button('✓','accept',accept)]);return;
  }
  if(!state.pc||sid!==state.session||row.sender_id!==state.peerId)return;
  if(row.event_type==='answer'&&p.description){await state.pc.setRemoteDescription(new RTCSessionDescription(p.description));await flushIce();setStatus('Соединяем…');clearTimeout(state.timeout);}
  else if(row.event_type==='ice'&&p.candidate)await ice(p.candidate);
  else if(['reject','busy','hangup'].includes(row.event_type)){const msg={reject:'Собеседник отклонил звонок.',busy:'Собеседник уже разговаривает.',hangup:'Собеседник завершил звонок.'}[row.event_type];await cleanup();if(msg)alert(msg);}
 }
 async function subscribe(){
  if(!user)return;if(state.channel)await db.removeChannel(state.channel);
  state.channel=db.channel('neon-call-signals-'+user.id).on('postgres_changes',{event:'INSERT',schema:'public',table:'call_signals',filter:'callee_id=eq.'+user.id},({new:r})=>receive(r).catch(console.error)).on('postgres_changes',{event:'INSERT',schema:'public',table:'call_signals',filter:'caller_id=eq.'+user.id},({new:r})=>receive(r).catch(console.error)).subscribe();
  // Push may open NEON after the original Realtime event has already passed.
  // Recover only a very recent unanswered offer for this signed-in user.
  try{
   const since=new Date(Date.now()-120000).toISOString();
   const {data:offers,error}=await db.from('call_signals').select('*').eq('callee_id',user.id).eq('event_type','offer').gte('created_at',since).order('created_at',{ascending:false}).limit(1);
   if(!error&&offers?.[0]&&!state.incoming&&!state.pc)await receive(offers[0]);
  }catch(e){console.warn('Could not recover pending NEON call',e);}
 }
 function addButtons(){const head=q('#conversation .chat-head');if(!head||head.querySelector('.neon-call-actions'))return;const w=document.createElement('div');w.className='neon-call-actions';[['<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.2 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.8a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.34 1.84.58 2.8.7a2 2 0 0 1 1.73 2.03z"/></svg>','Голосовой звонок','audio'],['<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3z"/></svg>','Видеозвонок','video']].forEach(([glyph,title,kind])=>{const b=document.createElement('button');b.type='button';b.className='neon-call-action';b.innerHTML=glyph;b.title=title;b.setAttribute('aria-label',title);b.onclick=()=>outgoing(kind);w.append(b);});head.append(w);}
 const observer=new MutationObserver(()=>{if(!q('#conversation')?.classList.contains('hidden'))addButtons();});observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
 let previousUser=null;setInterval(()=>{if(typeof db==='undefined'||typeof user==='undefined')return;if(user?.id!==previousUser){previousUser=user?.id||null;if(user)subscribe();else{if(state.channel)db.removeChannel(state.channel);state.channel=null;cleanup();}}if(peer){if(!q('#conversation')?.classList.contains('hidden'))addButtons();}},1200);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&user&&!state.channel)subscribe();});
 window.addEventListener('beforeunload',()=>{state.stream?.getTracks().forEach(t=>t.stop());state.pc?.close();});
})();
