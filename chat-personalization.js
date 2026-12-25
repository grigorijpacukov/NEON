(function(){
 'use strict';
 const safe={get(k){try{return localStorage.getItem(k)}catch(_){return null}},set(k,v){try{localStorage.setItem(k,v);return true}catch(_){return false}}};
 const presets=[
  {id:'neon',label:'NEON AURA',css:'radial-gradient(ellipse at 18% 18%,rgba(0,229,255,.32),transparent 42%),radial-gradient(ellipse at 82% 78%,rgba(112,66,255,.28),transparent 46%),linear-gradient(145deg,#050912,#0b1020 58%,#070a12)',theme:'default'},
  {id:'midnight',label:'MIDNIGHT',css:'radial-gradient(ellipse at 50% -10%,rgba(89,125,190,.22),transparent 54%),linear-gradient(160deg,#111b2b,#080d18 65%,#050810)',theme:'default'},
  {id:'violet',label:'ULTRAVIOLET',css:'radial-gradient(ellipse at 82% 18%,rgba(184,92,255,.38),transparent 42%),radial-gradient(ellipse at 12% 88%,rgba(87,45,190,.3),transparent 44%),linear-gradient(145deg,#10091d,#090814)',theme:'violet'},
  {id:'ocean',label:'DEEP OCEAN',css:'radial-gradient(ellipse at 18% 12%,rgba(0,190,220,.3),transparent 45%),radial-gradient(ellipse at 85% 85%,rgba(0,91,150,.32),transparent 48%),linear-gradient(145deg,#04131e,#06101b 62%,#030a12)',theme:'emerald'},
  {id:'graphite',label:'GRAPHITE',css:'repeating-linear-gradient(135deg,rgba(255,255,255,.025) 0 1px,transparent 1px 18px),radial-gradient(ellipse at 80% 0%,rgba(160,180,205,.16),transparent 45%),linear-gradient(145deg,#252c37,#111720 65%,#090d13)',theme:'default'},
  {id:'cyber',label:'CYBER CITY',css:'radial-gradient(ellipse at 15% 80%,rgba(255,42,150,.3),transparent 38%),radial-gradient(ellipse at 88% 18%,rgba(0,218,255,.32),transparent 40%),linear-gradient(145deg,#100b1b,#080b17 60%,#050811)',theme:'violet'},
  {id:'ember',label:'EMBER',css:'radial-gradient(ellipse at 80% 12%,rgba(255,105,35,.32),transparent 42%),radial-gradient(ellipse at 12% 88%,rgba(173,43,35,.24),transparent 45%),linear-gradient(145deg,#1b0d12,#100a10 62%,#08080d)',theme:'sunset'},
  {id:'forest',label:'NIGHT FOREST',css:'radial-gradient(ellipse at 15% 18%,rgba(55,190,130,.26),transparent 44%),radial-gradient(ellipse at 85% 85%,rgba(20,105,85,.28),transparent 48%),linear-gradient(145deg,#071812,#09120f 62%,#050b09)',theme:'emerald'},
  {id:'rose',label:'DARK ROSE',css:'radial-gradient(ellipse at 78% 12%,rgba(255,105,170,.28),transparent 42%),radial-gradient(ellipse at 12% 90%,rgba(145,62,120,.25),transparent 46%),linear-gradient(145deg,#1b0d19,#100a15 65%,#090810)',theme:'violet'},
  {id:'ice',label:'ICE GLASS',css:'radial-gradient(ellipse at 20% 12%,rgba(170,235,255,.32),transparent 42%),radial-gradient(ellipse at 82% 85%,rgba(70,150,230,.25),transparent 48%),linear-gradient(145deg,#0d1b2a,#09121e 64%,#060b13)',theme:'default'},
  {id:'matrix',label:'MATRIX',css:'repeating-linear-gradient(90deg,rgba(65,255,140,.055) 0 1px,transparent 1px 24px),radial-gradient(ellipse at 50% 0%,rgba(30,210,100,.22),transparent 55%),linear-gradient(145deg,#06150e,#07110c 65%,#030a07)',theme:'emerald'},
  {id:'sand',label:'MOON DUST',css:'radial-gradient(ellipse at 78% 18%,rgba(220,180,125,.22),transparent 42%),radial-gradient(ellipse at 10% 85%,rgba(135,104,85,.2),transparent 48%),linear-gradient(145deg,#211b19,#151211 65%,#0b0909)',theme:'sunset'},
 ];
 let activePeer=null;
 function key(id){return 'neon-chat-wallpaper-'+id}
 function read(id){try{return JSON.parse(safe.get(key(id))||'null')}catch(_){return null}}
 function apply(id){
  activePeer=id||activePeer;
  const host=document.getElementById('messages');if(!host||!activePeer)return;
  const item=read(activePeer);
  const selectedPreset=presets.find(p=>p.id===(item?.preset||'neon'))||presets[0];
  if(item?.preset){const theme=selectedPreset.theme||'default';safe.set('neon-theme-'+activePeer,theme);const conversation=document.getElementById('conversation');if(conversation)conversation.dataset.theme=theme;}
  host.style.background=item?.image?'center/cover no-repeat fixed url("'+item.image+'")':selectedPreset.css;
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
  modal.innerHTML='<div class="neon-wallpaper-card" role="dialog" aria-modal="true" aria-labelledby="neonWallpaperTitle"><div class="neon-wallpaper-head"><div><b id="neonWallpaperTitle">Тема и обои чата</b><small>Цвет пузырьков и фон меняются вместе</small></div><button type="button" data-close aria-label="Закрыть">×</button></div><div class="neon-wallpaper-grid"></div><label class="neon-wallpaper-upload">＋ Выбрать фото из галереи<input id="neonWallpaperFile" type="file" accept="image/*" hidden></label><button class="neon-wallpaper-reset" type="button" data-reset>Сбросить обои</button><p class="neon-wallpaper-note">Обои сохраняются на этом устройстве отдельно для каждого чата.</p></div>';
  document.body.append(modal);
  modal.addEventListener('click',e=>{if(e.target===modal||e.target.closest('[data-close]'))modal.classList.add('hidden');});
  modal.querySelector('[data-reset]').onclick=()=>{if(activePeer){safe.set(key(activePeer),'');apply(activePeer);}modal.classList.add('hidden');};
  const grid=modal.querySelector('.neon-wallpaper-grid');
  presets.forEach(p=>{const b=document.createElement('button');b.type='button';b.className='neon-wallpaper-swatch';b.style.background=p.css;b.textContent=p.label;b.setAttribute('aria-label','Выбрать обои '+p.label);b.onclick=()=>{if(!activePeer)return;safe.set(key(activePeer),JSON.stringify({preset:p.id}));apply(activePeer);modal.classList.add('hidden');};grid.append(b);});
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
 window.openNeonThemePicker=openWallpaper;
 document.addEventListener('click',e=>{
  if(e.target.closest('#themeBtn'))openWallpaper();
  if(e.target.closest('#chatSoundBtn')){safe.set('neon-chat-sounds',soundEnabled()?'off':'on');refreshSoundButton();}
 });
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&activePeer)apply(activePeer)});
 const observer=new MutationObserver(()=>{const conv=document.getElementById('conversation');if(conv&&!conv.classList.contains('hidden')){const name=document.getElementById('peerName')?.textContent;if(name)refreshSoundButton();}});
 observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
 refreshSoundButton();
})();