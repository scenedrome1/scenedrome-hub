/* SCENEDROME Hub · enhancement layer v1 (28 Nov 2026)
   1. Keyboard: the hub uses <a data-act> without href for most controls, so Tab
      skipped them (53 on the dashboard alone). Make them focusable and let
      Enter / Space activate them like a native button or link.
   2. Sign-in: show/hide password, Caps Lock hint, busy state on submit. */
(function(){
  'use strict';
  var SEL='a:not([href]):not([tabindex]),[data-act]:not(a):not(button):not(input):not(select):not(textarea):not(form):not(label):not(option):not([tabindex])';
  // wrappers and backdrops: not real controls (stop = click guard, closeModalBg = dialog backdrop)
  var SKIP='[data-act=stop],[data-act=closeModalBg],[data-act=openDMClose]';
  function fixFocus(root){
    var list=(root||document).querySelectorAll?(root||document).querySelectorAll(SEL):[];
    for(var i=0;i<list.length;i++){
      var el=list[i];
      if(el.matches(SKIP)||el.closest('[hidden],[aria-hidden=true]'))continue;
      el.setAttribute('tabindex','0');
      if(!el.hasAttribute('role'))el.setAttribute('role',el.closest('nav,.nav,.bnav,.tabs')?'link':'button');
    }
  }
  document.addEventListener('keydown',function(e){
    if(e.key!=='Enter'&&e.key!==' ')return;
    var el=e.target;
    if(!el||!el.getAttribute)return;
    var role=el.getAttribute('role');
    if(el.tagName==='A'&&el.hasAttribute('href'))return;
    if(role!=='button'&&role!=='link')return;
    if(e.key===' '&&role!=='button')return;
    e.preventDefault();el.click();
  },true);

  function enhanceLogin(){
    var form=document.querySelector('form[data-form="login"]');
    if(!form||form.dataset.sdEnh)return;
    form.dataset.sdEnh='1';
    var pw=form.querySelector('input[name="password"]');
    if(pw&&!pw.closest('.sd-pw')){
      var wrap=document.createElement('span');wrap.className='sd-pw';
      pw.parentNode.insertBefore(wrap,pw);wrap.appendChild(pw);
      var t=document.createElement('button');t.type='button';t.className='sd-pw-toggle';
      t.textContent='Show';t.setAttribute('aria-label','Show password');t.setAttribute('aria-pressed','false');
      t.addEventListener('click',function(){
        var show=pw.type==='password';pw.type=show?'text':'password';
        t.textContent=show?'Hide':'Show';t.setAttribute('aria-label',show?'Hide password':'Show password');
        t.setAttribute('aria-pressed',String(show));pw.focus();
      });
      wrap.appendChild(t);
      var caps=document.createElement('div');caps.className='sd-caps';caps.id='sdCaps';caps.setAttribute('role','status');
      caps.textContent='Caps Lock is on';wrap.parentNode.insertBefore(caps,wrap.nextSibling);
      pw.setAttribute('aria-describedby','sdCaps');
      var capsCheck=function(ev){if(ev.getModifierState)caps.classList.toggle('on',ev.getModifierState('CapsLock'))};
      pw.addEventListener('keydown',capsCheck);pw.addEventListener('keyup',capsCheck);
      pw.addEventListener('blur',function(){caps.classList.remove('on')});
    }
    form.addEventListener('submit',function(){
      var b=form.querySelector('button[type="submit"]');if(!b)return;
      var label=b.textContent;b.setAttribute('aria-busy','true');b.textContent='Signing in…';
      var reset=function(){if(b.isConnected&&b.hasAttribute('aria-busy')){b.removeAttribute('aria-busy');b.textContent=label}};
      setTimeout(reset,8000);form.addEventListener('input',reset,{once:true});
    });
  }

  var queued=false;
  function pass(){queued=false;fixFocus(document);enhanceLogin();}
  function schedule(){if(!queued){queued=true;requestAnimationFrame(pass);}}
  // the hub's morph renderer copies attributes from fresh HTML, which drops tabindex/role: watch for that too
  new MutationObserver(schedule).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['tabindex','role']});
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',pass);else pass();
})();
