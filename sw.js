const CACHE='neon-pwa-v47';
const FILES=['./','./index.html','./style.css','./ui-v2.css','./app.js','./manifest.json','./icons/neon.svg','./mobile-native.css','./chat-personalization.css'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  const url=new URL(event.request.url);
  const isFreshAsset=event.request.mode==='navigate'||/(?:^|\\/)(?:app|index)\\.js$/.test(url.pathname)||url.pathname.endsWith('/index.html');
  if(isFreshAsset){
    event.respondWith(fetch(event.request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
      return response;
    }).catch(()=>caches.match(event.request).then(cached=>cached||Response.error())));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}
    return response;
  })));
});
self.addEventListener('push',event=>{
  let data={};try{data=event.data?.json()||{};}catch(_){}
  const isCall=data.kind==='incoming_call';
  const isVideo=String(data.title||'').toLowerCase().includes('видеозвонок')||data.callType==='video';
  const title=isCall?(isVideo?'📹 ВХОДЯЩИЙ ВИДЕОЗВОНОК NEON':'📞 ВХОДЯЩИЙ ЗВОНОК NEON'):(data.title||'Новое сообщение NEON');
  const options={
    body:isCall?(isVideo?'Вам поступил видеозвонок. Нажмите, чтобы открыть и ответить.':'Вам звонят. Нажмите, чтобы открыть и ответить.'):(data.body||'Вам пришло новое сообщение.'),
    icon:'./icons/neon.svg',badge:'./icons/neon.svg',
    tag:data.tag||(isCall?'neon-incoming-call':'neon-message'),
    data:{url:data.url||'./',kind:isCall?'incoming_call':'message'},
    renotify:isCall,
    silent:false,
    timestamp:Date.now()
  };
  if(isCall){
    options.requireInteraction=true;
    options.vibrate=[500,250,500,250,800];
    options.actions=[{action:'open-call',title:'Открыть звонок'}];
  }
  event.waitUntil(self.registration.showNotification(title,options));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=event.notification.data?.url||'./';
  event.waitUntil(clients.matchAll({type:'window',includeUncontrolled:true}).then(list=>{
    for(const client of list){if('focus'in client){client.navigate(target);return client.focus();}}
    if(clients.openWindow)return clients.openWindow(target);
  }));
});