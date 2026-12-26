(function(){
'use strict';
const root=document.getElementById('musicRoot');if(!root)return;
const STORE='neon-music-library-v1';
const state={library:[],playlists:[],activePlaylist:'all',results:[],recommendations:[],current:null,queue:[],queueIndex:-1,advancePending:false,localUrls:[],selectedGenre:null};
const GENRES=[{label:'Популярное на Радио Рекорд',value:'__record_popular__',icon:'📻'},{label:'Популярное в России',value:'__ru_popular__',icon:'🇷🇺'},{label:'Рэп / Хип-хоп',value:'Hip-Hop/Rap',icon:'🎤'},{label:'Поп',value:'Pop',icon:'🎵'},{label:'Рок',value:'Rock',icon:'🎸'},{label:'Электроника',value:'Electronic',icon:'🎧'},{label:'Металл',value:'Metal',icon:'🤘'},{label:'Альтернатива',value:'Alternative',icon:'⚡'},{label:'Джаз',value:'Jazz',icon:'🎷'},{label:'R&B / Soul',value:'R&B/Soul',icon:'💜'},{label:'Lo-Fi',value:'Lo-Fi',icon:'🌙'},{label:'Ambient',value:'Ambient',icon:'🌌'},{label:'House',value:'House',icon:'🏠'},{label:'Techno',value:'Techno',icon:'🔊'},{label:'Классика',value:'Classical',icon:'🎻'},{label:'Регги',value:'Reggae',icon:'🌴'},{label:'Фанк',value:'Funk',icon:'🪩'},{label:'Блюз',value:'Blues',icon:'🎹'},{label:'Country',value:'Country',icon:'🤠'},{label:'Latin',value:'Latin',icon:'💃'},{label:'Punk',value:'Punk',icon:'🧷'},{label:'Folk',value:'Folk',icon:'🪕'}];
const $=id=>root.querySelector('#'+id);
const audioUrl=t=>t.streamUrl||t.url||'';
function fetchWithTimeout(url,options={},timeoutMs=10000){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeoutMs);return fetch(url,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer));}
const activeStoreKey=()=>STORE+':'+(bridge()?.getUser?.()?.id||'guest');
function youtubeIdFromUrl(raw){try{const u=new URL(raw);if(u.hostname==='youtu.be')return u.pathname.slice(1);return u.searchParams.get('v')||(u.pathname.split('/embed/')[1]||'').split(/[/?]/)[0]||null;}catch(_){return null;}}
function load(){try{const x=JSON.parse(localStorage.getItem(activeStoreKey())||'{}');state.library=Array.isArray(x.library)?x.library.filter(t=>!t.local&&t.source!=='apple_music_preview'&&!String(t.streamUrl||'').includes('audio-ssl.itunes.apple.com')):[];state.playlists=Array.isArray(x.playlists)?x.playlists:[];}catch(_){}}
function bridge(){return window.NEONMusicBridge||null;}
async function loadCloud(){const b=bridge(),db=b?.getClient?.(),u=b?.getUser?.();if(!db||!u)return;status('Синхронизируем твою музыку…');try{const [tracks,lists]=await Promise.all([db.from('neon_music_library').select('*').eq('user_id',u.id).order('added_at',{ascending:false}),db.from('neon_music_playlists').select('*').eq('user_id',u.id).order('created_at',{ascending:true})]);if(tracks.error)throw tracks.error;if(lists.error)throw lists.error;const cloudTracks=(tracks.data||[]).filter(row=>row.source!=='apple_music_preview'&&!String(row.stream_url||'').includes('audio-ssl.itunes.apple.com')).map(row=>({id:row.track_key,title:row.title,artist:row.artist,source:row.source,sourceUrl:row.source_url,streamUrl:row.stream_url,youtubeId:row.source==='youtube'?youtubeIdFromUrl(row.source_url):null,licenseUrl:row.license_url,licenseLabel:row.license_label,artworkUrl:row.artwork_url,favorite:row.favorite,local:false}));const oldTracks=(JSON.parse(localStorage.getItem(activeStoreKey())||'{}').library||[]).filter(t=>!t.local&&t.source!=='apple_music_preview'&&!String(t.streamUrl||'').includes('audio-ssl.itunes.apple.com'));state.library=[...cloudTracks,...oldTracks.filter(t=>!cloudTracks.some(x=>x.id===t.id))];state.playlists=(lists.data||[]).map(row=>({id:row.id,name:row.name,trackIds:Array.isArray(row.track_keys)?row.track_keys:[]}));const oldLists=JSON.parse(localStorage.getItem(activeStoreKey())||'{}').playlists||[];for(const p of oldLists){if(!state.playlists.some(x=>x.name===p.name)){state.playlists.push({id:crypto.randomUUID(),name:p.name,trackIds:(p.trackIds||[])});}}await persistCloud();renderPlaylists();renderLibrary();status('Музыка синхронизирована с аккаунтом NEON.');}catch(e){console.warn('NEON Music cloud sync:',e);status('Не удалось синхронизировать медиатеку. Проверь, что обновление базы NEON применено.');}}
async function persistCloud(){const b=bridge(),db=b?.getClient?.(),u=b?.getUser?.();if(!db||!u){status('Войди в NEON, чтобы синхронизировать музыку между устройствами.');return;}try{const rows=state.library.filter(t=>!t.local).map(t=>({user_id:u.id,track_key:t.id,title:t.title,artist:t.artist||'',source:t.source||'internet_archive',source_url:t.sourceUrl||'',stream_url:t.streamUrl||'',license_url:t.licenseUrl||null,license_label:t.licenseLabel||'',artwork_url:t.artworkUrl||null,favorite:!!t.favorite}));const {data:existingTracks,error:tracksReadError}=await db.from('neon_music_library').select('track_key').eq('user_id',u.id);if(tracksReadError)throw tracksReadError;const currentKeys=rows.map(r=>r.track_key);const removed=(existingTracks||[]).map(r=>r.track_key).filter(k=>!currentKeys.includes(k));if(removed.length){const {error}=await db.from('neon_music_library').delete().eq('user_id',u.id).in('track_key',removed);if(error)throw error;}if(rows.length){const {error}=await db.from('neon_music_library').upsert(rows,{onConflict:'user_id,track_key'});if(error)throw error;}const {data:existing,error:readError}=await db.from('neon_music_playlists').select('id').eq('user_id',u.id);if(readError)throw readError;const keep=state.playlists.map(p=>p.id).filter(id=>/^[0-9a-f-]{36}$/i.test(id));const remove=(existing||[]).filter(p=>!keep.includes(p.id)).map(p=>p.id);if(remove.length){const {error}=await db.from('neon_music_playlists').delete().in('id',remove);if(error)throw error;}for(const p of state.playlists){const id=/^[0-9a-f-]{36}$/i.test(p.id)?p.id:null;const row={...(id?{id}:{}),user_id:u.id,name:p.name,track_keys:p.trackIds||[]};const {data,error}=await db.from('neon_music_playlists').upsert(row,{onConflict:'id'}).select('id').single();if(error)throw error;if(!id)p.id=data.id;}localStorage.setItem(activeStoreKey(),JSON.stringify({library:state.library.filter(t=>!t.local),playlists:state.playlists}));}catch(e){console.warn('NEON Music save:',e);status('Не удалось сохранить в аккаунт. Проверь обновление базы данных.');}}
function save(){try{localStorage.setItem(activeStoreKey(),JSON.stringify({library:state.library.filter(t=>!t.local),playlists:state.playlists}));}catch(e){status('Не удалось сохранить коллекцию на устройстве.');}persistCloud();}
function el(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;}
function status(msg){const n=$('musicStatus');if(n)n.textContent=msg;}
function render(){
root.innerHTML='<div class="music-demo neon-player">'+
'<section class="music-hero"><div class="music-kicker">NEON ORIGINAL</div><h2>Твоя музыка. Твой ритм.</h2><p>Ищи музыку в открытом каталоге или добавляй ссылку на аудио из интернета. Коллекция синхронизируется с твоим аккаунтом NEON.</p><span class="music-demo-pill">NEON MUSIC PLAYER</span></section>'+
'<form class="music-search" id="musicSearchForm"><span aria-hidden="true">⌕</span><input id="musicSearchInput" type="search" placeholder="Название, исполнитель или жанр…" autocomplete="off" aria-label="Поиск музыки"><button type="submit">Найти</button></form>'+
'<section class="music-genres"><div class="music-section-title"><div><h3>Выбери жанр</h3><p>Подборка полноформатных треков по направлению</p></div><button type="button" class="music-genre-clear" id="musicGenreClear" disabled>Сбросить</button></div><div class="music-genre-grid" id="musicGenreGrid"></div></section>'+
'<section class="music-recommendations"><div class="music-section-title"><div><h3>Для тебя</h3><p id="musicRecommendCaption">Подборка на основе твоей музыки</p></div><button type="button" id="musicBuildMix" class="music-mix-button">✦ Собрать микс</button></div><div id="musicRecommendations" class="music-list"><div class="music-empty">Сохрани несколько любимых треков, и NEON подберёт похожую музыку.</div></div><button type="button" id="musicSaveMix" class="music-save-mix" disabled>＋ Сохранить подборку в плейлист</button></section>'+
'<div class="music-source-note">NEON ищет по всему интернету: по названию песни, группе или исполнителю. Страница найденного источника открывается во встроенном окне. Некоторые сайты запрещают встраивание или требуют авторизацию, поэтому воспроизведение зависит от правил самого источника.</div>'+
'<section class="music-library-section"><div class="music-section-title"><div><h3>Моя музыка</h3><p>Треки, которые ты сохранил</p></div><span class="music-library-count" id="musicCount">0 треков</span></div>'+
'<div class="music-library-tools"><button type="button" class="active" data-library="all">Все треки</button><button type="button" data-library="favorites">Избранное ♥</button><button type="button" data-library="local">Мои файлы</button><button type="button" id="createPlaylist">＋ Плейлист</button></div>'+
'<div id="musicPlaylists" class="music-playlists"></div><div id="musicLibraryList" class="music-list"><div class="music-empty">Твоя медиатека пока пуста. Найди музыку выше и добавь понравившиеся треки.</div></div></section>'+
'<section class="music-results-section"><div class="music-section-title"><div><h3 id="musicResultsTitle">Открой для себя музыку</h3><p id="musicResultsCaption">Введи название трека или исполнителя</p></div></div><div id="musicResults" class="music-list"><div class="music-empty">Начни поиск, чтобы найти музыку в интернете.</div></div><div id="musicWebViewer" class="music-web-viewer hidden"><div class="music-web-viewer-head"><b id="musicWebTitle">Музыкальный источник</b><a id="musicWebExternal" href="#" target="_blank" rel="noopener noreferrer">Открыть отдельно ↗</a></div><iframe id="musicWebFrame" title="Музыкальная страница внутри NEON" loading="lazy" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"></iframe><p class="music-web-hint">Если страница не отображается, сайт запретил открытие во встроенном окне. Это ограничение источника, а не NEON.</p></div></section>'+
'<section class="music-add-panel"><h3>Добавить музыку из интернета</h3><p class="music-muted">Вставь прямую ссылку на MP3/аудиофайл или ссылку на YouTube. Сохраняется ссылка и информация о треке, а не чужой файл.</p><div class="music-add-row"><input id="musicExternalUrl" type="url" placeholder="Ссылка на аудио или YouTube" autocomplete="url"><button type="button" id="musicAddUrl">Добавить ссылку</button><button type="button" id="musicYoutubeSearch">Искать на YouTube</button></div></section><section class="music-add-panel"><h3>Добавить свой аудиофайл</h3><p class="music-muted">Файл доступен в текущем сеансе браузера. Постоянная загрузка собственных файлов в облако будет отдельной функцией.</p><label class="music-file-label" for="musicLocalFiles">＋ Выбрать аудиофайлы</label><input id="musicLocalFiles" type="file" accept="audio/*" multiple hidden></section>'+
'<div class="music-player" id="musicPlayer"><div class="music-player-top"><span class="music-player-art">♫</span><div class="music-player-meta"><p class="music-player-title" id="musicNowTitle">NEON MUSIC</p><p class="music-muted" id="musicNowArtist">Выбери трек и нажми воспроизвести</p></div><button id="musicPlayerFavorite" class="music-favorite" type="button" aria-label="В избранное" disabled>♡</button></div><div id="musicVideoPlayer" class="music-embed hidden"></div><audio id="musicAudio" controls preload="none"></audio><div class="music-queue-controls"><button type="button" id="musicPrevTrack" class="music-skip-btn" aria-label="Предыдущий трек" title="Предыдущий трек"><span aria-hidden="true">⏮</span></button><span class="music-autonext-label"><i aria-hidden="true"></i>Автопереход включён</span><button type="button" id="musicNextTrack" class="music-skip-btn" aria-label="Следующий трек" title="Следующий трек"><span aria-hidden="true">⏭</span></button></div><div class="music-player-foot"><span id="musicPlaybackStatus">Плеер готов</span><span>NEON</span></div></div>'+
'<p class="music-status" id="musicStatus" role="status" aria-live="polite"></p>'+
'<p class="music-legal-note">NEON сохраняет ссылки и данные треков в твоём аккаунте. Воспроизведение зависит от доступности источника и его правил. Не добавляй ссылки, которыми у тебя нет права пользоваться.</p></div>';
$('musicSearchForm').addEventListener('submit',search);
$('musicBuildMix').addEventListener('click',buildPersonalMix);
$('musicSaveMix').addEventListener('click',savePersonalMix);
$('musicSearchInput').addEventListener('input',()=>{if(state.selectedGenre){state.selectedGenre=null;renderGenres();}});
$('musicGenreClear').addEventListener('click',()=>{state.selectedGenre=null;renderGenres();$('musicResultsTitle').textContent='Открой для себя музыку';$('musicResultsCaption').textContent='Введи название трека или исполнителя';$('musicResults').replaceChildren(el('div','music-empty','Выбери жанр или начни поиск по названию.'));status('Фильтр по жанру сброшен.');});
renderGenres();
$('createPlaylist').addEventListener('click',createPlaylist);
$('musicLocalFiles').addEventListener('change',addLocalFiles);$('musicAddUrl').addEventListener('click',addExternalUrl);$('musicYoutubeSearch').addEventListener('click',()=>{const q=$('musicSearchInput').value.trim();if(q)window.open('https://www.youtube.com/results?search_query='+encodeURIComponent(q),'_blank','noopener');else status('Сначала введи название трека в поиск.');});
$('musicPlayerFavorite').addEventListener('click',toggleCurrentFavorite);$('musicPrevTrack').addEventListener('click',playPrevious);$('musicNextTrack').addEventListener('click',playNext);const playerAudio=$('musicAudio');let lastDebugSecond=-1;const queueDebug=()=>('Очередь '+(state.queueIndex+1)+'/'+state.queue.length);const advanceAfterEnd=(source)=>{if(state.advancePending)return;state.advancePending=true;$('musicPlaybackStatus').textContent='Диагностика: окончание ('+source+'), '+queueDebug();if(state.queueIndex>=0&&state.queueIndex<state.queue.length-1){playNext();}else{$('musicPlaybackStatus').textContent='Диагностика: конец очереди ('+queueDebug()+')';}};playerAudio.addEventListener('ended',()=>advanceAfterEnd('ended'));playerAudio.addEventListener('timeupdate',()=>{const duration=playerAudio.duration;if(Number.isFinite(duration)&&duration>0){const second=Math.floor(playerAudio.currentTime);if(second!==lastDebugSecond&&second%5===0){lastDebugSecond=second;$('musicPlaybackStatus').textContent='Диагностика: '+formatDuration(playerAudio.currentTime)+' / '+formatDuration(duration)+' · '+queueDebug();}if(playerAudio.currentTime>1&&duration-playerAudio.currentTime<=1.5)advanceAfterEnd('timeupdate');}});playerAudio.addEventListener('playing',()=>$('musicPlaybackStatus').textContent='Диагностика: играет · '+queueDebug());playerAudio.addEventListener('waiting',()=>$('musicPlaybackStatus').textContent='Диагностика: ожидание аудио · '+queueDebug());playerAudio.addEventListener('stalled',()=>$('musicPlaybackStatus').textContent='Диагностика: поток остановился · '+queueDebug());playerAudio.addEventListener('error',()=>$('musicPlaybackStatus').textContent='Диагностика: ошибка источника (код '+(playerAudio.error?.code||'неизвестен')+')');
root.querySelectorAll('[data-library]').forEach(b=>b.addEventListener('click',()=>{state.activePlaylist=b.dataset.library;root.querySelectorAll('[data-library]').forEach(x=>x.classList.toggle('active',x===b));renderLibrary();}));
renderPlaylists();renderLibrary();
}
function createPlaylist(){const name=prompt('Название плейлиста');if(!name||!name.trim())return;const p={id:crypto.randomUUID(),name:name.trim().slice(0,40),trackIds:[]};state.playlists.push(p);state.activePlaylist=p.id;save();renderPlaylists();renderLibrary();}
function renderPlaylists(){const box=$('musicPlaylists');if(!box)return;box.replaceChildren();state.playlists.forEach(p=>{const b=el('button','music-playlist-chip'+(state.activePlaylist===p.id?' active':''),p.name+' · '+p.trackIds.length);b.type='button';b.addEventListener('click',()=>{state.activePlaylist=p.id;root.querySelectorAll('.music-playlist-chip').forEach(x=>x.classList.remove('active'));b.classList.add('active');renderLibrary();});box.append(b);});}
function renderLibrary(){const box=$('musicLibraryList');if(!box)return;box.replaceChildren();let items=state.library.filter(t=>{if(state.activePlaylist==='favorites')return t.favorite;if(state.activePlaylist==='local')return t.local;if(state.activePlaylist==='all')return true;const p=state.playlists.find(x=>x.id===state.activePlaylist);return p&&p.trackIds.includes(t.id);});$('musicCount').textContent=items.length+' треков';if(!items.length){box.append(el('div','music-empty',state.activePlaylist==='favorites'?'В избранном пока пусто.':'Здесь пока нет треков. Найди музыку и добавь её в коллекцию.'));return;}items.forEach(t=>box.append(trackRow(t,true)));}
function formatDuration(value){const n=Math.max(0,Math.floor(Number(value)||0));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');}
async function verifyFullTrack(t){
 if(!t||!t.streamUrl||!Number.isFinite(Number(t.duration))||Number(t.duration)<MIN_FULL_TRACK_SECONDS)return null;
 return new Promise(resolve=>{
  const audio=new Audio();let settled=false;
  const finish=value=>{if(settled)return;settled=true;audio.removeAttribute('src');audio.load();resolve(value);};
  const timer=setTimeout(()=>finish(null),10000);
  audio.preload='metadata';
  audio.addEventListener('loadedmetadata',()=>{
   clearTimeout(timer);
   const actual=Number(audio.duration),declared=Number(t.duration);
   const tolerance=Math.max(8,declared*0.03);
   if(Number.isFinite(actual)&&actual>=MIN_FULL_TRACK_SECONDS&&Math.abs(actual-declared)<=tolerance){
    t.duration=actual;t.fullTrackVerified=true;finish(t);
   }else finish(null);
  },{once:true});
  audio.addEventListener('error',()=>{clearTimeout(timer);finish(null);},{once:true});
  audio.src=t.streamUrl;
  audio.load();
 });
}
async function verifyFullTracks(items){
 const output=[];let cursor=0;
 const workers=Array.from({length:5},async()=>{
  while(cursor<items.length){
   const index=cursor++;
   const verified=await verifyFullTrack(items[index]);
   if(verified)output.push(verified);
  }
 });
 await Promise.all(workers);
 return output;
}
function parseDuration(value){if(value==null)return 0;if(typeof value==='number')return value;const s=String(Array.isArray(value)?value[0]||'':value).trim();if(/^\\d+(?:\\.\\d+)?$/.test(s))return Number(s);const parts=s.split(':').map(Number);if(parts.some(x=>!Number.isFinite(x)))return 0;if(parts.length===2)return parts[0]*60+parts[1];if(parts.length===3)return parts[0]*3600+parts[1]*60+parts[2];return 0;}
const MIN_FULL_TRACK_SECONDS=60;
function trackRow(t,inLibrary){
 const row=el('div','music-track');
 const art=el('span','music-cover',t.local?'♫':'♪');
 const info=el('span','music-track-info');
 info.append(el('b','',t.title||'Без названия'),el('small','',(t.artist||'Неизвестный исполнитель')+' · '+(t.duration?formatDuration(t.duration)+' · ':'')+(t.genre?t.genre+' · ':'')+(t.licenseLabel||(t.local?'Файл устройства':'Открытая лицензия'))));
 const play=el('button','music-play-btn','▶');play.type='button';play.setAttribute('aria-label','Воспроизвести '+(t.title||''));play.addEventListener('click',()=>playTrack(t,inLibrary?(state.activePlaylist==='favorites'?state.library.filter(x=>x.favorite):state.activePlaylist==='local'?state.library.filter(x=>x.local):state.activePlaylist==='all'?state.library:state.library.filter(x=>(state.playlists.find(p=>p.id===state.activePlaylist)?.trackIds||[]).includes(x.id))):state.results));
 const saved=state.library.find(x=>x.id===t.id);
 const fav=el('button','music-track-action music-like-btn'+(saved?.favorite?' is-liked':''),saved?.favorite?'♥':'♡');
 fav.type='button';fav.title=saved?.favorite?'Убрать из избранного':'Добавить в избранное';fav.setAttribute('aria-label',fav.title);fav.setAttribute('aria-pressed',String(!!saved?.favorite));
 fav.addEventListener('click',()=>toggleTrackFavorite(t));
 row.append(art,info,play,fav);
 if(inLibrary){
  const more=el('button','music-track-action','⋯');more.type='button';more.title='Действия';more.addEventListener('click',()=>trackMenu(state.library.find(x=>x.id===t.id)||t));row.append(more);
 }else{
  const add=el('button','music-add-track',saved?'✓':'＋');add.type='button';add.title=saved?'Уже в моей музыке':'Добавить в мою музыку';add.disabled=!!saved;add.addEventListener('click',()=>addToLibrary(t));row.append(add);
 }
 return row;
}
function toggleTrackFavorite(track){
 let saved=state.library.find(x=>x.id===track.id);
 if(!saved){saved={...track,local:false,favorite:true};state.library.unshift(saved);}
 else saved.favorite=!saved.favorite;
 const liked=!!saved.favorite;
 save();
 renderLibrary();
 if(state.current?.id===track.id)updatePlayerFavorite();
 status(liked?'Добавлено в избранное ♥':'Удалено из избранного');
 const buttons=root.querySelectorAll('.music-like-btn');
 buttons.forEach(button=>{
  const row=button.closest('.music-track');
  if(!row)return;
  const title=row.querySelector('.music-track-info b')?.textContent;
  const artist=row.querySelector('.music-track-info small')?.textContent||'';
  if(title===(track.title||'Без названия')&&artist.startsWith(track.artist||'Неизвестный исполнитель')){
   button.classList.toggle('is-liked',liked);button.textContent=liked?'♥':'♡';button.title=liked?'Убрать из избранного':'Добавить в избранное';button.setAttribute('aria-label',button.title);button.setAttribute('aria-pressed',String(liked));
  }
 });
}
function updatePlayerFavorite(){
 const button=$('musicPlayerFavorite');if(!button||!state.current)return;
 const saved=state.library.find(x=>x.id===state.current.id);
 button.disabled=false;button.textContent=saved?.favorite?'♥':'♡';
 button.classList.toggle('is-liked',!!saved?.favorite);
 button.setAttribute('aria-pressed',String(!!saved?.favorite));
 button.setAttribute('aria-label',saved?.favorite?'Убрать из избранного':'Добавить в избранное');
}
function trackMenu(t){const action=prompt('Действие:\n1. Добавить в избранное\n2. Добавить в плейлист\n3. Удалить из моей музыки');if(action==='1'){t.favorite=true;}else if(action==='2'){if(!state.playlists.length){createPlaylist();}else{const n=prompt('Номер плейлиста:\n'+state.playlists.map((p,i)=>(i+1)+'. '+p.name).join('\n'));const p=state.playlists[Number(n)-1];if(p&&!p.trackIds.includes(t.id))p.trackIds.push(t.id);}}else if(action==='3'){state.library=state.library.filter(x=>x.id!==t.id);state.playlists.forEach(p=>p.trackIds=p.trackIds.filter(id=>id!==t.id));}save();renderPlaylists();renderLibrary();}
function addToLibrary(t){if(state.library.some(x=>x.id===t.id)){status('Этот трек уже есть в твоей музыке.');return;}const copy={...t,favorite:false};state.library.unshift(copy);save();if(state.current&&state.current.id===t.id)$('musicPlayerFavorite').disabled=false;renderLibrary();status('Добавлено в «Мою музыку».');}
function radioStationsFor(kind){
 const russian=[
  {id:'radio-russian-hits',title:'Russian Hits',artist:'Радио Рекорд · Россия',streamUrl:'https://radiorecord.hostingradio.ru/russianhits96.aacp',fallbackUrls:['https://radiorecord.hostingradio.ru/rus96.aacp'],source:'radio',genre:'Прямой эфир 24/7',licenseLabel:'Прямой эфир · Радио Рекорд'},
  {id:'radio-russian-mix',title:'Russian Mix',artist:'Радио Рекорд · Россия',streamUrl:'https://radiorecord.hostingradio.ru/rus96.aacp',fallbackUrls:['https://radiorecord.hostingradio.ru/russianhits96.aacp'],source:'radio',genre:'Прямой эфир 24/7',licenseLabel:'Прямой эфир · Радио Рекорд'},
  {id:'radio-russian-winter',title:'Русская Зима',artist:'Радио Рекорд · Россия',streamUrl:'https://radiorecord.hostingradio.ru/ruszima96.aacp',fallbackUrls:['https://radiorecord.hostingradio.ru/russianhits96.aacp'],source:'radio',genre:'Прямой эфир 24/7',licenseLabel:'Прямой эфир · Радио Рекорд'}
 ];
 const record=[
  {id:'radio-record-main',title:'Record',artist:'Радио Рекорд · Основной эфир',streamUrl:'https://radiorecord.hostingradio.ru/rr_main96.aacp',fallbackUrls:['https://hls-01-radiorecord.hostingradio.ru/record-msk/playlist.m3u8','https://icecast-record.cdnvideo.ru/record'],source:'radio',genre:'Прямой эфир 24/7',licenseLabel:'Прямой эфир · Радио Рекорд'},
  {id:'radio-record-remix',title:'Record Remix',artist:'Радио Рекорд',streamUrl:'https://radiorecord.hostingradio.ru/rmx96.aacp',fallbackUrls:['https://radiorecord.hostingradio.ru/rr_main96.aacp'],source:'radio',genre:'Прямой эфир 24/7',licenseLabel:'Прямой эфир · Радио Рекорд'},
  {id:'radio-record-big-hits',title:'Record Big Hits',artist:'Радио Рекорд',streamUrl:'https://radiorecord.hostingradio.ru/bighits96.aacp',fallbackUrls:['https://radiorecord.hostingradio.ru/rr_main96.aacp'],source:'radio',genre:'Прямой эфир 24/7',licenseLabel:'Прямой эфир · Радио Рекорд'},
  {id:'radio-record-90s',title:'Супердискотека 90-х',artist:'Радио Рекорд',streamUrl:'https://radiorecord.hostingradio.ru/sd9096.aacp',fallbackUrls:['https://radiorecord.hostingradio.ru/rr_main96.aacp'],source:'radio',genre:'Прямой эфир 24/7',licenseLabel:'Прямой эфир · Радио Рекорд'}
 ];
 return (kind==='__ru_popular__'?russian:record).map(station=>({...station,sourceUrl:'https://radiorecord.ru/',duration:0,radio:true,local:false}));
}
async function search(e){
 e.preventDefault();
 const input=$('musicSearchInput');
 const selected=GENRES.find(g=>g.value===state.selectedGenre)||null;
 const term=selected?selected.value:input.value.trim();
 if(!selected&&term.length<2){status('Введи хотя бы два символа для поиска.');return;}
 const box=$('musicResults');
 box.replaceChildren(el('div','music-empty',selected?'Подбираем треки выбранного жанра…':'Ищем именно аудиозаписи, а не случайные веб-страницы…'));
 $('musicResultsTitle').textContent=selected?'Музыка по жанру':'Найденные аудиотреки';
 $('musicResultsCaption').textContent=selected?'Жанр: '+selected.label:'По запросу: '+term;
 if(selected&&(selected.value==='__ru_popular__'||selected.value==='__record_popular__')){
  const stations=radioStationsFor(selected.value);
  state.results=stations;
  box.replaceChildren();
  stations.forEach(station=>box.append(trackRow(station,false)));
  status(selected.value==='__ru_popular__'?'Российские радиопотоки загружены. Выбери станцию и нажми ▶.':'Станции Радио Рекорд загружены. Выбери эфир и нажми ▶.');
  return;
 }
 status(selected?(selected.value==='__ru_popular__'?'Собираем популярные русскоязычные треки из каталога…':selected.value==='__record_popular__'?'Собираем танцевальные и электронные треки в духе Радио Рекорд…':'Ищем полные аудиотреки в жанре «'+selected.label+'»…'):'Ищем доступные полные аудиотреки…');
 try{
  const russianPopular=selected?.value==='__ru_popular__';
  const recordPopular=selected?.value==='__record_popular__';
  const russianQueries=['Russian pop','Russian rap','Russian rock','Russian music'];
  const recordQueries=['EDM','Dance','Trance','House','Progressive House','Big Room','Techno','Electro House'];
  const settled=await Promise.allSettled(russianPopular?russianQueries.map(q=>searchAudius(q)):recordPopular?recordQueries.map(q=>searchAudius(q)):selected?[searchAudius(term)]:[searchAudius(term),searchInternetArchive(term),searchWikimedia(term)]);
  const candidates=[];
  settled.forEach(result=>{if(result.status==='fulfilled'&&Array.isArray(result.value))candidates.push(...result.value);});
  const unique=[...new Map(candidates.filter(t=>t&&t.streamUrl&&t.duration>=MIN_FULL_TRACK_SECONDS).map(t=>[t.id,t])).values()];
  let verified=await verifyFullTracks(unique.slice(0,(russianPopular||recordPopular)?80:30));
  // Жанровый каталог публичный и не зависит от аккаунта. Если Audius пуст или его потоки
  // недоступны на конкретном устройстве/сети, пробуем независимые открытые каталоги.
  if(!verified.length&&selected){
   const fallbackQueries=russianPopular?['Russian music','Russian pop','Russian rap','Russian rock']:recordPopular?['electronic dance music','trance house techno','EDM']:selected.value==='Hip-Hop/Rap'?['hip hop','rap']:selected.value==='R&B/Soul'?['R&B soul']:selected.value==='Lo-Fi'?['lofi','lo-fi']:selected.value==='Classical'?['classical music']:selected.value==='Electronic'?['electronic music','EDM']:selected.value==='Ambient'?['ambient music']:selected.value==='House'?['house music']:selected.value==='Techno'?['techno music']:[selected.label,selected.value].filter(Boolean);
   const fallbackSettled=await Promise.allSettled([...fallbackQueries.slice(0,4).map(q=>searchAudius(q)),searchInternetArchive(fallbackQueries[0]),searchWikimedia(fallbackQueries[0])]);
   const fallbackTracks=[];
   fallbackSettled.forEach(result=>{if(result.status==='fulfilled'&&Array.isArray(result.value))fallbackTracks.push(...result.value);});
   const fallbackUnique=[...new Map(fallbackTracks.filter(t=>t&&t.streamUrl&&t.duration>=MIN_FULL_TRACK_SECONDS).map(t=>[t.id,t])).values()];
   verified=await verifyFullTracks(fallbackUnique.slice(0,40));
  }
  verified.sort((a,b)=>{
   if(russianPopular||recordPopular)return (b.popularity||0)-(a.popularity||0);
   const q=term.toLowerCase();
   const score=t=>(selected?((t.genre||'').toLowerCase()===q?8:0):0)+((t.title||'').toLowerCase().includes(q)?4:0)+((t.artist||'').toLowerCase().includes(q)?3:0)+((t.genre||'').toLowerCase().includes(q)?2:0);
   return score(b)-score(a);
  });
  state.results=verified;
  box.replaceChildren();
  if(!verified.length){
   box.append(el('div','music-empty',selected?(selected.value==='__ru_popular__'?'В каталоге пока не нашлось доступных полных русскоязычных треков. Попробуй позже.':selected.value==='__record_popular__'?'Пока не нашлось доступных полных треков в этой подборке. Попробуй позже.':'В каталоге пока нет проверенных полных треков в этом жанре. Попробуй соседнее направление или поиск по названию.'):'В музыкальных каталогах не нашлось проверенного полного аудиофайла. Мы не будем выдавать Википедию и обычные сайты за музыку. Попробуй добавить исполнителя к названию или изменить запрос.'));
   status(selected?((selected.value==='__ru_popular__'||selected.value==='__record_popular__')?'Пока нет доступных полных треков в подборке.':'Для выбранного жанра пока нет доступных полных треков.'):'Нет доступных полных аудиотреков по этому запросу.');
   return;
  }
  verified.forEach(track=>box.append(trackRow(track,false)));
  status(selected?(selected.value==='__ru_popular__'?'Подборка: '+verified.length+' полных русскоязычных треков из каталога Audius. Сортировка по популярности внутри источника.':selected.value==='__record_popular__'?'Подборка: '+verified.length+' полных электронных и танцевальных треков в стиле Радио Рекорд. Сортировка по популярности Audius, это не официальный чарт радиостанции.':'Найдено '+verified.length+' проверенных треков жанра «'+selected.label+'». ▶ запускает звук в плеере NEON.'):'Найдено '+verified.length+' проверенных аудиотреков. Кнопка ▶ запускает звук в плеере NEON.');
 }catch(err){
  box.replaceChildren(el('div','music-empty',err.message||'Не удалось найти аудиотреки.'));
  status('Поиск музыки не выполнен. Проверь соединение и повтори попытку.');
 }
}
async function buildPersonalMix(){
 const source=state.library.filter(t=>!t.local);
 state.recommendations=[];
 const liked=source.filter(t=>t.favorite);
 const basis=liked.length?liked:source;
 const box=$('musicRecommendations');
 if(!basis.length){box.replaceChildren(el('div','music-empty','Пока мало данных для рекомендаций. Добавь в «Мою музыку» несколько треков и отметь любимые сердечком.'));$('musicRecommendCaption').textContent='Нужно немного твоих музыкальных предпочтений';$('musicSaveMix').disabled=true;return;}
 const genreCounts=new Map(),artistCounts=new Map();
 basis.forEach(t=>{if(t.genre)genreCounts.set(t.genre,(genreCounts.get(t.genre)||0)+1);if(t.artist)artistCounts.set(t.artist,(artistCounts.get(t.artist)||0)+1);});
 const topGenre=[...genreCounts].sort((a,b)=>b[1]-a[1])[0]?.[0];
 const topArtist=[...artistCounts].sort((a,b)=>b[1]-a[1])[0]?.[0];
 const query=topGenre||topArtist;
 if(!query){box.replaceChildren(el('div','music-empty','Не удалось определить музыкальные предпочтения. Добавь треки с жанром или исполнителем и попробуй снова.'));$('musicSaveMix').disabled=true;return;}
 $('musicRecommendCaption').textContent=topGenre?'На основе любимого жанра: '+topGenre:'На основе исполнителя: '+(topArtist||'твоей медиатеки');
 box.replaceChildren(el('div','music-empty','Подбираем похожие полноформатные треки…'));
 $('musicSaveMix').disabled=true;
 status('NEON анализирует твою медиатеку и ищет похожую музыку…');
 try{
  const found=await searchAudius(query);
  const known=new Set(state.library.map(t=>t.id));
  const candidates=found.filter(t=>!known.has(t.id)).slice(0,24);
  const verified=await verifyFullTracks(candidates);
  state.recommendations=verified.slice(0,12);
  state.results=state.recommendations;
  box.replaceChildren();
  if(!state.recommendations.length){box.append(el('div','music-empty','Пока не нашлось подходящих полных треков. Добавь ещё несколько песен в медиатеку и попробуй снова.'));status('Не удалось собрать рекомендации по этому вкусу.');return;}
  state.recommendations.forEach(t=>box.append(trackRow(t,false)));
  $('musicSaveMix').disabled=false;
  status('Готово: '+state.recommendations.length+' рекомендаций на основе твоей музыки.');
 }catch(err){box.replaceChildren(el('div','music-empty','Не удалось загрузить рекомендации. Попробуй ещё раз позже.'));status('Сервис рекомендаций временно недоступен.');}
}
function savePersonalMix(){
 if(!state.recommendations.length)return;
 const stamp=new Date().toLocaleDateString('ru-RU');
 const name='Мой микс · '+stamp;
 const existing=state.playlists.find(p=>p.name===name);
 const playlist=existing||{id:crypto.randomUUID(),name,trackIds:[]};
 state.recommendations.forEach(t=>{if(!state.library.some(x=>x.id===t.id))state.library.unshift({...t,favorite:false});if(!playlist.trackIds.includes(t.id))playlist.trackIds.push(t.id);});
 if(!existing)state.playlists.unshift(playlist);
 state.activePlaylist=playlist.id;
 save();renderPlaylists();renderLibrary();
 root.querySelectorAll('[data-library]').forEach(b=>b.classList.remove('active'));
 status('Персональный микс сохранён в «Мою музыку» и синхронизируется с аккаунтом NEON.');
}
function renderGenres(){
 const box=$('musicGenreGrid');if(!box)return;box.replaceChildren();
 GENRES.forEach(genre=>{
  const button=el('button','music-genre-card'+(state.selectedGenre===genre.value?' active':''));
  button.type='button';button.setAttribute('aria-pressed',String(state.selectedGenre===genre.value));
  button.append(el('span','music-genre-icon',genre.icon),el('span','music-genre-label',genre.label));
  button.addEventListener('click',()=>{state.selectedGenre=genre.value;$('musicSearchInput').value='';renderGenres();search({preventDefault(){}});});
  box.append(button);
 });
 const clear=$('musicGenreClear');if(clear)clear.disabled=!state.selectedGenre;
}
function webResultRow(item){
 const row=el('article','music-track music-web-result');
 const art=el('span','music-cover','🌐');
 const info=el('span','music-track-info');
 info.append(el('b','',item.title||'Без названия'),el('small','',((item.domain||'Интернет')+' · '+(item.snippet||'Страница найдена поисковиком')).slice(0,240)));
 const open=el('button','music-play-btn','▶');open.type='button';open.title='Открыть страницу внутри NEON';open.setAttribute('aria-label','Открыть '+(item.title||'результат')+' внутри NEON');open.addEventListener('click',()=>openWebResult(item));
 const external=el('button','music-track-action','↗');external.type='button';external.title='Открыть источник отдельно';external.addEventListener('click',()=>window.open(item.url,'_blank','noopener,noreferrer'));
 row.append(art,info,open,external);
 return row;
}
function openWebResult(item){
 const viewer=$('musicWebViewer'),frame=$('musicWebFrame'),title=$('musicWebTitle'),link=$('musicWebExternal');
 if(!viewer||!frame)return;
 title.textContent=item.title||'Музыкальный источник';
 link.href=item.url;
 frame.src='about:blank';
 frame.src=item.url;
 viewer.classList.remove('hidden');
 viewer.scrollIntoView({behavior:'smooth',block:'start'});
 status('Открываем источник внутри NEON. Если сайт запрещает встраивание, он покажет собственное ограничение.');
}
async function searchAudius(term){
 const base='https://api.audius.co/v1';
 const genres=['Electronic','Rock','Metal','Alternative','Hip-Hop/Rap','Experimental','Punk','Folk','Pop','Ambient','Soundtrack','World','Jazz','Acoustic','Funk','R&B/Soul','Devotional','Classical','Reggae','Country','Blues','Latin','Lo-Fi','Techno','Trap','House','Disco','Trance','Dubstep'];
 const genre=genres.find(g=>g.toLowerCase()===term.trim().toLowerCase());
 const params=new URLSearchParams({query:term,limit:'30',sort_method:'relevant'});
 if(genre)params.set('genre',genre);
 const res=await fetchWithTimeout(base+'/tracks/search?'+params.toString(),{headers:{'Accept':'application/json'}},9000);
 if(!res.ok)throw new Error('Audius: HTTP '+res.status);
 const payload=await res.json();
 const rows=Array.isArray(payload.data)?payload.data:[];
 return rows.filter(x=>x&&x.id&&x.is_streamable!==false&&x.isStreamable!==false&&x.isStreamable!=='false').map(x=>{
  const artist=x.user?.name||x.user?.handle||x.artist_name||'Неизвестный исполнитель';
  const duration=Number(x.duration||0);
  const popularity=Number(x.play_count||x.favorite_count||0);
  const art=x.artwork?.['480x480']||x.artwork?.['150x150']||null;
  return{id:'audius-'+x.id,title:x.title||'Без названия',artist,source:'audius',sourceUrl:x.permalink||('https://audius.co/'),streamUrl:base+'/tracks/'+encodeURIComponent(x.id)+'/stream?preview=false',artworkUrl:art,genre:x.genre||'',duration,popularity,licenseUrl:null,licenseLabel:'Полный трек · Audius',local:false};
 }).filter(x=>x.duration>=MIN_FULL_TRACK_SECONDS);
}
function searchTerms(value){return value.toLowerCase().replace(/[^\p{L}\p{N}\s'-]/gu,' ').trim().split(/\s+/).filter(Boolean).slice(0,6);}
async function searchInternetArchive(term){const words=searchTerms(term);const clauses=words.map(w=>'(title:'+luceneWord(w)+' OR creator:'+luceneWord(w)+' OR subject:'+luceneWord(w)+')');const q='mediatype:audio AND ('+clauses.join(' OR ')+')';const params=new URLSearchParams({q,rows:'35',page:'1',output:'json'});['identifier','title','creator','licenseurl','downloads'].forEach(field=>params.append('fl[]',field));const res=await fetchWithTimeout('https://archive.org/advancedsearch.php?'+params.toString(),{},9000);if(!res.ok)throw new Error('Internet Archive: HTTP '+res.status);const data=await res.json();const docs=(data.response&&data.response.docs)||[];const loaded=await Promise.all(docs.slice(0,24).map(loadAudioItem));return loaded.filter(Boolean);}
function luceneWord(value){return '"'+value.replace(/[\\\"\\\\]/g,'')+'"';}
async function searchWikimedia(term){const params=new URLSearchParams({action:'query',generator:'search',gsrsearch:term,gsrnamespace:'6',gsrlimit:'30',prop:'imageinfo',iiprop:'url|extmetadata',format:'json',origin:'*'});const res=await fetchWithTimeout('https://commons.wikimedia.org/w/api.php?'+params.toString(),{},9000);if(!res.ok)throw new Error('Wikimedia Commons: HTTP '+res.status);const data=await res.json();const pages=Object.values(data.query?.pages||{});return pages.map(p=>{const info=p.imageinfo?.[0];if(!info?.url||!(/\.(mp3|ogg|oga|opus|flac|wav)$/i.test(info.url)))return null;const meta=info.extmetadata||{};const plain=x=>String(x?.value||'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();const license=plain(meta.LicenseShortName)||'Лицензия не указана';const duration=parseDuration(meta.Duration?.value||meta.Duration);if(duration<MIN_FULL_TRACK_SECONDS)return null;const artist=plain(meta.Artist)||plain(meta.Credit)||'Wikimedia Commons';return{id:'commons-'+p.pageid,title:p.title.replace(/^File:/,''),artist,source:'wikimedia_commons',sourceUrl:p.fullurl||('https://commons.wikimedia.org/wiki/'+encodeURIComponent(p.title.replace(/ /g,'_'))),streamUrl:info.url,licenseUrl:plain(meta.LicenseUrl)||null,licenseLabel:license+' · проверь условия',duration,local:false};}).filter(Boolean);}
function allowedLicense(value){const s=Array.isArray(value)?value.join(' '):String(value||'');return /creativecommons\.org\/licenses\/(by|by-sa)\/|creativecommons\.org\/publicdomain\/(zero|mark)\//i.test(s);}
function licenseLabel(value){const s=String(value||'');if(/publicdomain\/zero/i.test(s))return 'CC0 · общественное достояние';if(/publicdomain\/mark/i.test(s))return 'Public Domain';if(/by-sa/i.test(s))return 'CC BY-SA · указать автора';if(/creativecommons\.org\/licenses\/by\//i.test(s))return 'CC BY · указать автора';return 'Лицензия не подтверждена · проверь источник';}
async function loadAudioItem(doc){try{const r=await fetchWithTimeout('https://archive.org/metadata/'+encodeURIComponent(doc.identifier),{},9000);if(!r.ok)return null;const m=await r.json();const files=Array.isArray(m.files)?m.files:[];const duration=parseDuration(m.metadata?.runtime||m.metadata?.length||m.metadata?.duration);if(duration<MIN_FULL_TRACK_SECONDS)return null;const candidates=files.filter(f=>/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac)$/i.test(f.name||'')&&!/__ia_thumb|sample|preview|_meta|\b30sec\b/i.test(f.name||'')&&Number(f.size||0)>100000).sort((a,b)=>{const score=f=>/\.mp3$/i.test(f.name)?3:/\.(ogg|oga|opus)$/i.test(f.name)?2:1;return score(b)-score(a)||Number(b.size||0)-Number(a.size||0);});if(!candidates.length)return null;const f=candidates[0];const artist=Array.isArray(doc.creator)?doc.creator.join(', '):(doc.creator||'Неизвестный исполнитель');const lic=Array.isArray(doc.licenseurl)?doc.licenseurl[0]:doc.licenseurl;return{id:'ia-'+doc.identifier+'-'+f.name,title:doc.title||f.name.split('/').pop().replace(/\\.[^.]+$/,''),artist,source:'internet_archive',streamUrl:'https://archive.org/download/'+encodeURIComponent(doc.identifier)+'/'+f.name.split('/').map(encodeURIComponent).join('/'),licenseUrl:lic,licenseLabel:licenseLabel(lic),duration,sourceUrl:'https://archive.org/details/'+encodeURIComponent(doc.identifier),local:false};}catch(_){return null;}}
function playTrack(t,queue){state.advancePending=false;if(Array.isArray(queue)&&queue.length){state.queue=queue.slice();state.queueIndex=state.queue.findIndex(x=>x.id===t.id);if(state.queueIndex<0){state.queue.unshift(t);state.queueIndex=0;}}else if(!state.queue.some(x=>x.id===t.id)){state.queue=[t];state.queueIndex=0;}else{const found=state.queue.findIndex(x=>x.id===t.id);if(found>=0)state.queueIndex=found;}const audio=$('musicAudio'),video=$('musicVideoPlayer');state.current=t;if(t.youtubeId){audio.classList.add('hidden');video.classList.remove('hidden');video.innerHTML='<iframe src="https://www.youtube-nocookie.com/embed/'+t.youtubeId+'?autoplay=1&rel=0" title="YouTube music player" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen loading="lazy"></iframe>';$('musicPlaybackStatus').textContent='YouTube player';$('musicNowTitle').textContent=t.title;$('musicNowArtist').textContent=t.artist||'YouTube';$('musicPlayerFavorite').disabled=false;updatePlayerFavorite();return;}video.classList.add('hidden');video.replaceChildren();audio.classList.remove('hidden');if(!audioUrl(t)){status('Для этого трека нет прямого аудиофайла.');return;}$('musicNowTitle').textContent=t.title;$('musicNowArtist').textContent=t.artist||'Неизвестный исполнитель';$('musicPlaybackStatus').textContent='Загружаем аудио…';$('musicPlayerFavorite').disabled=false;updatePlayerFavorite();let fallbackIndex=0;
 audio.onerror=()=>{
  const fallback=(t.fallbackUrls||[])[fallbackIndex++];
  if(fallback){
   $('musicPlaybackStatus').textContent='Основной поток недоступен. Переключаем резервный…';
   audio.src=fallback;audio.load();audio.play().catch(()=>{$('musicPlaybackStatus').textContent='Не удалось запустить резервный поток. Попробуй другую станцию.';});
  }
 };
 audio.src=audioUrl(t);audio.load();audio.play().then(()=>{$('musicPlaybackStatus').textContent=t.radio?'Прямой эфир · '+t.title:'Воспроизводится';}).catch(()=>{$('musicPlaybackStatus').textContent='Нажми Play в плеере';});}
function playNext(){if(!state.queue.length||state.queueIndex<0){$('musicPlaybackStatus').textContent='Нет следующего трека в очереди';return;}const nextIndex=state.queueIndex+1;if(nextIndex>=state.queue.length){$('musicPlaybackStatus').textContent='Очередь закончилась';return;}const next=state.queue[nextIndex];$('musicPlaybackStatus').textContent='Переключаем на следующий трек…';playTrack(next,state.queue);}
function playPrevious(){if(!state.queue.length||state.queueIndex<0)return;const previousIndex=Math.max(0,state.queueIndex-1);playTrack(state.queue[previousIndex],state.queue);}
function toggleCurrentFavorite(){if(!state.current)return;toggleTrackFavorite(state.current);}
function addExternalUrl(){const input=$('musicExternalUrl'),raw=input.value.trim();if(!raw){status('Вставь ссылку на аудио или YouTube.');return;}let url;try{url=new URL(raw);}catch(_){status('Ссылка выглядит некорректно.');return;}if(!['http:','https:'].includes(url.protocol)){status('Поддерживаются только HTTP/HTTPS ссылки.');return;}const yt=url.hostname==='youtu.be'||url.hostname==='youtube.com'||url.hostname.endsWith('.youtube.com');let t;if(yt){const id=url.hostname==='youtu.be'?url.pathname.slice(1):url.searchParams.get('v')||(url.pathname.match(/\/embed\/([^/?]+)/)||[])[1];if(!id||! /^[A-Za-z0-9_-]{11}$/.test(id)){status('Не удалось распознать ссылку YouTube.');return;}const title=prompt('Название трека или видео');if(!title)return;t={id:'youtube-'+id,title:title.trim(),artist:'YouTube',source:'youtube',sourceUrl:url.href,youtubeId:id,streamUrl:'',licenseLabel:'YouTube · оригинальный плеер'};}else if(/\.(mp3|m4a|aac|ogg|opus|wav|flac)(\?.*)?$/i.test(url.pathname+url.search)){const title=prompt('Название трека');if(!title)return;t={id:'url-'+btoa(unescape(encodeURIComponent(url.href))).replace(/[^a-z0-9]/gi,'').slice(0,80),title:title.trim(),artist:'Интернет-источник',source:'direct_audio',sourceUrl:url.href,streamUrl:url.href,licenseLabel:'Внешняя ссылка'};}else{status('Это не прямая аудиоссылка. Для YouTube вставь ссылку на видео, для других сайтов нужен прямой URL аудиофайла.');return;}addToLibrary(t);input.value='';}
function addLocalFiles(e){[...e.target.files].forEach(file=>{const t={id:'local-'+Date.now()+'-'+Math.random().toString(36).slice(2),title:file.name.replace(/\.[^.]+$/,''),artist:'Файл на устройстве',streamUrl:URL.createObjectURL(file),local:true,licenseLabel:'Личный файл'};state.localUrls.push(t.streamUrl);state.library.unshift(t);});save();state.activePlaylist='local';root.querySelectorAll('[data-library]').forEach(b=>b.classList.toggle('active',b.dataset.library==='local'));renderLibrary();status('Файлы добавлены в твою медиатеку на этом устройстве.');e.target.value='';}
load();render();window.addEventListener('neon:music-auth-ready',loadCloud);window.addEventListener('neon:music-signed-out',()=>{state.library=[];state.playlists=[];state.current=null;renderLibrary();renderPlaylists();status('Войди в NEON, чтобы открыть свою музыкальную коллекцию.');});if(window.NEONMusicBridge?.getUser?.())loadCloud();
})();