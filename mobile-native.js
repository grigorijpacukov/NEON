/* Keeps the chat composer above the on-screen keyboard on mobile browsers. */
(function(){
 const root=document.documentElement,body=document.body;
 function syncViewport(){
  const vv=window.visualViewport;
  const height=vv?Math.round(vv.height):window.innerHeight;
  root.style.setProperty('--neon-vh',height+'px');
  const active=document.activeElement;
  const open=!!(active&&active.id==='messageInput'&&vv&&window.innerHeight-vv.height>120);
  body.classList.toggle('neon-keyboard-open',open);
 }
 syncViewport();
 window.addEventListener('resize',syncViewport,{passive:true});
 window.addEventListener('orientationchange',()=>setTimeout(syncViewport,250),{passive:true});
 if(window.visualViewport){
  window.visualViewport.addEventListener('resize',syncViewport,{passive:true});
  window.visualViewport.addEventListener('scroll',syncViewport,{passive:true});
 }
 document.addEventListener('focusin',event=>{
  if(event.target&&event.target.id==='messageInput'){
   syncViewport();
   setTimeout(()=>{
    const list=document.getElementById('messages');
    if(list)list.scrollTop=list.scrollHeight;
   },80);
  }
 });
 document.addEventListener('focusout',()=>setTimeout(syncViewport,120));
})();
