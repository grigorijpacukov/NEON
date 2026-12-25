(function(){
 'use strict';
 const safe={get(k){try{return localStorage.getItem(k)}catch(_){return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch(_){return false}}};
 const presets=[
  {id:'neon',label:'NEON',css:'radial-gradient(ellipse at 20% 10%,rgba(49,231,255,.16),transparent 48%),radial-gradient(ellipse at 85% 85%,rgba(155,114,255,.18),transparent 48%),#080b14'},
  {id:'midnight',label:'Полночь',css:'linear-gradient(145deg,#101827,#080b12 70%)'},
  {id:'violet',label:'Фиолетовый',css:'radial-gradient(ellipse at 80% 10%,rgba(151,93,255,.3),transparent 55%),#100b20'},
  {id:'ocean',label:'Океан',css:'radial-gradient(ellipse at 20% 10%,rgba(28,173,205,.25),transparent 55%),#071923'},
  {id:'graphite',label:'Графит',css:'linear-gradient(145deg,#242a34,#10141b)'}
 ];
 let activePeer=null;
 function key(id){return 'neon-chat-wallpaper-'+id}
 function read(id){try{return JSON.parse(safe.get(key(id))||'null')}catch(_){return null}}
 function apply(id){
  activePeer=id||activePeer;
  const host=document.getElementById('messages');if(!host||!activePeer)return;
  const item=read(activePeer);
  host.style.background=item?.image?'center/cover no-repeat fixed url("'+item.image+'")':(presets.find(p=>p.id===(item?.preset||'neon'))||presets[0]).css;
  host.style.borderRadius='16px';
  host.style.paddingLeft='10px';host.style.paddingRight='10px';
 }
 window.applyNeonChatWallpaper=apply;
 function soundEnabled(){return safe.get('neon-chat-sounds')!=='off'}
 let audio=null,lastSoundAt=0;
 function unlockAudio(){try{const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;audio=audio||new Ctx();if(audio.state==='suspended')audio.resume();}catch(_){}}
 document.addEventListener('pointerdown',unlockAudio,{once:true,passive:true});
 document.addEventListener('keydown',unlockAudio,{once:true});
 window.playNeonSound=function(kind){
  if(!soundEnabled()||document.visibilityState==='hidden')return;
  const now=Date.now();if(now-lastSoundAt<250)return;lastSoundAt=now;
  try{
   const Ctx=window.AudioContext||window.webkitAudioContext;if(!Ctx)return;
   audio=audio||new Ctx();if(audio.state==='suspended')audio.resume();
   const notes=kind==='incoming'?[740,980]:[520];
   notes.forEach((hz,i)=>{const osc=audio.createOscillator(),gain=audio.createGain(),start=audio.currentTime+i*.095;
    osc.type='sine';osc.frequency.setValueAtTime(hz,start);
    gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(.055,start+.012);gain.gain.exponentialRampToValueAtTime(.0001,start+.105);
    osc.connect(gain);gain.connect(audio.destination);osc.start(start);osc.stop(start+.12);
   });
  }catch(e){console.debug('NEON sound unavailable',e)}
 };
 function refreshSoundButton(){const b=document.getElementById('chatSoundBtn');if(b){b.textContent=soundEnabled()?'🔔 Звук':'🔕 Без звука';b.setAttribute('aria-pressed',String(soundEnabled()));}}
 function makeModal(){
  if(document.getElementById('neonWallpaperModal'))return;
  const modal=document.createElement('div');modal.id='neonWallpaperModal';modal.className='neon-wallpaper-modal hidden';
  modal.innerHTML='<div class="neon-wallpaper-card" role="dialog" aria-modal="true" aria-labelledby="neonWallpaperTitle"><div class="neon-wallpaper-head"><b id="neonWallpaperTitle">Обои этого чата</b><button type="button" data-close aria-label="Закрыть">×</button></div><div class="neon-wallpaper-grid"></div><label class="neon-wallpaper-upload">＋ Выбрать фото из галереи<input id="neonWallpaperFile" type="file" accept="image/*" hidden></label><button class="neon-wallpaper-reset" type="button" data-reset>Сбросить обои</button><p class="neon-wallpaper-note">Обои сохраняются на этом устройстве отдельно для каждого чата.</p></div>';
  document.body.append(modal);
  modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('[data-close]'))modal.classList.add('hidden');});
  modal.querySelector('[data-reset]').onclick=()=>{if(activePeer){safe.set(key(activePeer),'');apply(activePeer);}modal.classList.add('hidden');};
  const grid=modal.querySelector('.neon-wallpaper-grid');
  presets.forEach(p=>{const b=document.createElement('button');b.type='button';b.className='neon-wallpaper-swatch';b.style.background=p.css;b.textContent=p.label;b.onclick=()=>{if(!activePeer)return;safe.set(key(activePeer),JSON.stringify({preset:p.id}));apply(activePeer);modal.classList.add('hidden');};grid.append(b);});
  modal.querySelector('#neonWallpaperFile').onchange=async e=>{
   const file=e.target.files?.[0];if(!file)return;
   if(!file.type.startsWith('image/')){alert('Выбери изображение.');return;}
   if(file.size>8*1024*1024){alert('Файл слишком большой. Максимум 8 МБ.');return;}
   try{
    const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file)});
    const img=await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=reject;image.src=data});
    const scale=Math.min(1,1400/Math.max(img.width,img.height)),canvas=document.createElement('canvas');canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    const compressed=canvas.toDataURL('image/jpeg',.76);
    if(!safe.set(key(activePeer),JSON.stringify({image:compressed}))){alert('Не удалось сохранить обои. Возможно, в памяти браузера закончилось место.');return;}
    apply(activePeer);modal.classList.add('hidden');
   }catch(err){alert('Не удалось обработать изображение.');}
   e.target.value='';
  };
 }
 function openWallpaper(){if(!activePeer)return;makeModal();document.getElementById('neonWallpaperModal').classList.remove('hidden');}
 document.addEventListener('click',e=>{
  if(e.target.closest('#wallpaperBtn'))openWallpaper();
  if(e.target.closest('#chatSoundBtn')){safe.set('neon-chat-sounds',soundEnabled()?'off':'on');refreshSoundButton();}
 });
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&activePeer)apply(activePeer)});
 const observer=new MutationObserver(()=>{const conv=document.getElementById('conversation');if(conv&&!conv.classList.contains('hidden')){const name=document.getElementById('peerName')?.textContent;if(name)refreshSoundButton();}});
 observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
 refreshSoundButton();
})();
