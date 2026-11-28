/* smaller text boxes: growing textareas where the browser cannot do it itself,
   and no zoom-on-focus on iPhone (pinch zoom still works there) */
(function(){
  var ios=/iP(hone|ad|od)/.test(navigator.platform)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(ios){var v=document.querySelector('meta[name=viewport]');if(v&&v.content.indexOf('maximum-scale')<0)v.content+=',maximum-scale=1';}
  if(window.CSS&&CSS.supports&&CSS.supports('field-sizing','content'))return;
  function grow(t){if(!t.offsetParent)return;t.style.height='auto';t.style.height=Math.min(t.scrollHeight+2,Math.round(innerHeight*.45))+'px';}
  function all(){document.querySelectorAll('textarea').forEach(grow);}
  document.addEventListener('input',function(e){if(e.target.tagName==='TEXTAREA')grow(e.target);},true);
  var q=false;
  new MutationObserver(function(){if(!q){q=true;requestAnimationFrame(function(){q=false;all();});}}).observe(document.documentElement,{childList:true,subtree:true});
  all();
})();
/* touch screens: tap a message to show react and delete */
document.addEventListener('click',function(e){
  var t=e.target;if(!t||!t.closest||t.closest('a,button,input,textarea,[data-act],.att,video,audio'))return;
  var m=t.closest('.chat-scroll .msg');
  document.querySelectorAll('.chat-scroll .msg.sd-on').forEach(function(x){if(x!==m)x.classList.remove('sd-on');});
  if(m)m.classList.toggle('sd-on');
});
