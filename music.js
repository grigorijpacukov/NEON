(function(){
const root=document.getElementById('musicRoot');if(!root)return;
const KEY='neon-music-demo-state';
const demoTracks=[
 {title:'Ночной город',artist:'NEON Radio',service:'vk',url:'https://vk.com/music',kind:'Плейлист'},
 {title:'Тёплый ветер',artist:'Demo Artist',service:'ym',url:'https://music.yandex.ru/album/123456/track/654321',kind:'Трек'},
 {title:'На повторе',artist:'NEON Radio',service:'vk',url:'https://vk.com/music',kind:'Трек'},
 {title:'После дождя',artist:'Demo Artist',service:'ym',url:'https://music.yandex.ru/album/123456/track/654322',kind:'Трек'}
];
let state={connected:{vk:false,ym:false},tracks:[]};
try{const saved=JSON.parse(localStorage.getItem(KEY)||'null');if(saved&&typeof saved==='object')state={...state,...saved,connected:{...state.connected,...saved.connected},tracks:Array.isArray(saved.tracks)?saved.tracks:[]};}catch(_){}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch(_){}}
function providerName(s){return s==='ym'?'Яндекс Музыка':'VK Музыка';}
function render(){
 const connected=state.connected;
 root.innerHTML=`<div class="music-demo">
 <div class="music-hero"><div class="music-kicker">NEON SOUNDSPACE · PREVIEW</div><h2>Вся музыка. В одном месте.</h2><p>Подключи музыкальные сервисы и собери общую медиатеку прямо внутри NEON.</p><span class="music-demo-pill">ДЕМО-РЕЖИМ</span></div>
 <div class="music-section-title"><div><h3>Музыкальные аккаунты</h3><p>В демо подключение имитируется, без ввода паролей.</p></div></div>
 <div class="music-providers">
 <div class="music-provider"><span class="music-provider-logo">ᴠκ</span><span class="music-provider-info"><strong>VK Музыка</strong><small>${connected.vk?'Аккаунт подключён':'Треки и плейлисты VK'}</small></span><button type="button" data-connect="vk">${connected.vk?'Отключить':'Подключить'}</button></div>
 <div class="music-provider ym"><span class="music-provider-logo">Я</span><span class="music-provider-info"><strong>Яндекс Музыка</strong><small>${connected.ym?'Аккаунт подключён':'Медиатека Яндекс Музыки'}</small></span><button type="button" data-connect="ym">${connected.ym?'Отключить':'Подключить'}</button></div>
 </div>
 <div class="music-library-head"><div><h3>Твоя медиатека</h3><p>${Object.values(connected).filter(Boolean).length} из 2 сервисов подключено</p></div><span class="music-library-count">${demoTracks.filter(t=>connected[t.service]).length+state.tracks.length} треков</span></div>
 <div class="music-filter"><button class="active" type="button" data-filter="all">Все</button><button type="button" data-filter="vk">VK</button><button type="button" data-filter="ym">Яндекс</button></div>
 <div id="musicDemoList" class="music-list"></div>
 <div class="panel music-add-panel"><h3>Добавить по ссылке</h3><div class="music-add-row"><input id="musicUrl" type="url" placeholder="Ссылка на трек или плейлист"><button type="button" id="musicAdd">＋ Добавить</button></div><p class="music-muted">Ссылки и демо-подключения сохраняются только в этом браузере.</p></div>
 <div class="music-player" id="musicPlayer"><p class="music-player-title">Выбери трек</p><p class="music-muted">Плеер появится здесь, если сервис поддерживает встраивание.</p></div>
 <div class="music-note"><b>Важно:</b> это интерактивный макет будущей функции. Подключение здесь демонстрационное, личные аккаунты и реальные библиотеки пока не запрашиваются. Для настоящего входа нужны зарегистрированные OAuth-приложения и разрешённый сервисами доступ к аудиотеке.</div>
 </div>
 <div class="music-modal-backdrop hidden" id="musicConnectModal"><div class="music-connect-modal"><button class="music-modal-close" type="button" data-modal-close>×</button><div class="music-connect-icon" id="musicConnectIcon">♫</div><p class="music-kicker">БЕЗОПАСНОЕ ПОДКЛЮЧЕНИЕ</p><h3 id="musicConnectTitle">Подключить сервис</h3><p id="musicConnectText">В настоящей версии ты перейдёшь на официальный экран авторизации сервиса.</p><div class="music-modal-demo-warning">Сейчас это только демонстрация интерфейса. Пароль и код подтверждения вводить не нужно.</div><button class="music-action music-connect-confirm" type="button" id="musicConnectConfirm">Продолжить демо</button><button class="music-modal-cancel" type="button" data-modal-close>Отмена</button></div></div>`;
 renderTracks('all');
 root.querySelectorAll('[data-connect]').forEach(b=>b.onclick=()=>connectAction(b.dataset.connect));
 root.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{root.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));renderTracks(b.dataset.filter);});
 root.querySelectorAll('[data-modal-close]').forEach(b=>b.onclick=closeModal);
 $('musicConnectConfirm').onclick=()=>{const s=activeService;if(!s)return;state.connected[s]=true;save();closeModal();render();};
 $('musicAdd').onclick=addLink;
}
let activeService=null;
const $=id=>root.querySelector('#'+id);
function connectAction(s){
 if(state.connected[s]){state.connected[s]=false;save();render();return;}
 activeService=s;
 $('musicConnectIcon').textContent=s==='vk'?'ᴠκ':'Я';
 $('musicConnectTitle').textContent='Подключить '+providerName(s);
 $('musicConnectText').textContent='В реальной версии NEON откроет официальный сайт '+providerName(s)+' для подтверждения доступа. После разрешения ты вернёшься в мессенджер.';
 $('musicConnectModal').classList.remove('hidden');
}
function closeModal(){const m=$('musicConnectModal');if(m)m.classList.add('hidden');activeService=null;}
function renderTracks(filter){
 const list=$('musicDemoList');if(!list)return;list.innerHTML='';
 const rows=[...demoTracks.filter(t=>state.connected[t.service]),...state.tracks];
 const visible=rows.filter(t=>filter==='all'||t.service===filter);
 if(!visible.length){list.innerHTML='<div class="music-empty">Подключи VK или Яндекс Музыку, чтобы увидеть здесь свою медиатеку. Для просмотра макета нажми «Подключить» и «Продолжить демо».</div>';return;}
 visible.forEach(t=>{const row=document.createElement('div');row.className='music-track';const art=document.createElement('span');art.className='music-cover '+(t.service==='ym'?'ym':'vk');art.textContent=t.service==='ym'?'Я':'ᴠκ';const info=document.createElement('span');info.className='music-track-info';const title=document.createElement('b');title.textContent=t.title;const sub=document.createElement('small');sub.textContent=(t.artist||providerName(t.service))+' · '+providerName(t.service);info.append(title,sub);const play=document.createElement('button');play.type='button';play.textContent='▶';play.setAttribute('aria-label','Открыть трек');play.onclick=()=>selectTrack(t);const share=document.createElement('button');share.type='button';share.textContent='↗';share.title='Поделиться ссылкой';share.onclick=()=>shareTrack(t);row.append(art,info,play,share);list.append(row);});
}
function parseYandex(url){const m=url.match(/album\/(\d+).*track\/(\d+)|track\/(\d+).*album\/(\d+)/i);return m?{album:m[1]||m[4],track:m[2]||m[3]}:null;}
function selectTrack(t){const p=$('musicPlayer');p.innerHTML='';const h=document.createElement('p');h.className='music-player-title';h.textContent=t.title;p.append(h);const sub=document.createElement('p');sub.className='music-muted';sub.textContent=(t.artist||providerName(t.service))+' · '+providerName(t.service);p.append(sub);const x=t.service==='ym'?parseYandex(t.url):null;if(x){const f=document.createElement('iframe');f.allow='autoplay; encrypted-media; fullscreen';f.loading='lazy';f.title='Плеер Яндекс Музыки';f.src='https://music.yandex.ru/iframe/#track/'+x.track+'/'+x.album;p.append(f);}else{const b=document.createElement('button');b.className='music-action';b.textContent='Открыть в '+providerName(t.service)+' ↗';b.onclick=()=>window.open(t.url,'_blank','noopener');p.append(b);}}
function shareTrack(t){const text='🎵 '+t.title+'\n'+t.url;const inp=document.querySelector('#messageInput'),chat=document.querySelector('#conversation');if(inp&&chat&&!chat.classList.contains('hidden')){inp.value=text;inp.dispatchEvent(new Event('input',{bubbles:true}));inp.focus();return;}if(navigator.clipboard)navigator.clipboard.writeText(text).then(()=>alert('Ссылка скопирована. Открой чат и вставь её.')).catch(()=>alert(text));else alert(text);}
function addLink(){const input=$('musicUrl'),url=input.value.trim();let service=null;if(/music\.yandex\.(ru|com)/i.test(url))service='ym';else if(/vk\.com|vk\.ru/i.test(url))service='vk';if(!service||!/^https:\/\//i.test(url)){alert('Вставь HTTPS-ссылку на трек или плейлист VK/Яндекс Музыки.');return;}if(state.tracks.some(t=>t.url===url)){alert('Эта ссылка уже добавлена.');return;}state.tracks.unshift({url,service,title:'Добавленный трек',artist:'Из твоей ссылки'});save();input.value='';renderTracks('all');}
render();
})();