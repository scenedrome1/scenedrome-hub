/* SCENEDROME Hub · phone bottom bar (28 Nov 2026)
   Staff on phones, icons only: Home · Projects · Chat · ••• · Profile.
   The header keeps Search and Notifications; the header's ••• menu moves here.
   Clients and partners keep their own bar. */
(function(){
  'use strict';
  var open=false;
  var FALLBACK={
    home:'<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
    projects:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M8 4v16M16 4v16M3 9h5M3 15h5M16 9h5M16 15h5"/>',
    messages:'<path d="M21 12a8 8 0 0 1-11.600 7.100L4 20l1-4.600A8 8 0 1 1 21 12z"/>',
    more:'<circle cx="5" cy="12" r="1.600"/><circle cx="12" cy="12" r="1.600"/><circle cx="19" cy="12" r="1.600"/>'
  };
  var ITEMS=[['home','Home'],['projects','Projects'],['messages','Messages'],['more','More'],['profile','My profile']];
  function q(s){return document.querySelector(s);}
  function all(s){return Array.prototype.slice.call(document.querySelectorAll(s));}
  function navLink(k){return q('.side .nav a[data-arg="'+k+'"]');}
  function isStaffNav(){var h=navLink('home');return !!h&&h.textContent.trim().indexOf('Dashboard')===0;}
  function msgUnread(){var b=q('.side .nav a[data-arg="messages"] .nbadge');return b?b.textContent.trim():'';}
  function avatar(){return q('.side .nav a.navme .av')||q('.side-foot .av');}
  function svg(k){return '<svg viewBox="0 0 24 24" aria-hidden="true">'+FALLBACK[k]+'</svg>';}
  function section(){
    var h=location.hash.replace('#/','').split('/')[0]||'home';
    if(h==='home')return 'home';
    if(h==='projects'||h==='project')return 'projects';
    if(h==='messages'||h==='dm'||h==='group')return 'messages';
    if(h==='profile'&&!(location.hash.split('/')[2]))return 'profile';
    return 'more';
  }
  function close(){open=false;var s=q('#sd-sheet');if(s)s.remove();paint();}
  function go(hash){close();location.hash=hash;window.scrollTo(0,0);}
  function sheet(){
    if(open){close();return;}
    open=true;
    var wrap=document.createElement('div');wrap.id='sd-sheet';
    wrap.addEventListener('click',function(e){e.stopPropagation();if(e.target===wrap)close();});
    var box=document.createElement('div');box.className='sd-box';box.setAttribute('role','dialog');box.setAttribute('aria-label','More');
    var src=all('.acctpanel.dots .mi');
    if(!src.length)src=all('.side .nav a[data-arg]').filter(function(a){return !/^(home|projects|messages|profile)$/.test(a.getAttribute('data-arg'));});
    src.forEach(function(a){
      var b=document.createElement('button');b.type='button';b.className='sd-si';
      var ic=a.querySelector('svg');if(ic)b.appendChild(ic.cloneNode(true));
      var t=document.createElement('span');t.textContent=a.textContent.replace(/\s+/g,' ').trim();b.appendChild(t);
      if(a.classList.contains('off'))b.disabled=true;
      b.addEventListener('click',function(){close();setTimeout(function(){a.click();},30);});
      box.appendChild(b);
    });
    wrap.appendChild(box);document.body.appendChild(wrap);paint();
    var first=box.querySelector('button:not([disabled])');if(first)first.focus();
  }
  function build(){
    var nav=document.createElement('nav');nav.id='sd-bnav';nav.setAttribute('aria-label','Phone');
    ITEMS.forEach(function(d){
      var b=document.createElement('button');b.type='button';b.setAttribute('data-k',d[0]);
      b.setAttribute('aria-label',d[1]);b.title=d[1];
      if(d[0]!=='profile')b.innerHTML=svg(d[0]);
      b.addEventListener('click',function(e){e.stopPropagation();
        if(d[0]==='more')sheet();else go('#/'+d[0]);});
      nav.appendChild(b);
    });
    return nav;
  }
  function paint(){
    var nav=q('#sd-bnav');if(!nav)return;
    var cur=open?'more':section();
    nav.querySelectorAll('button').forEach(function(b){
      var on=b.getAttribute('data-k')===cur;
      if(b.classList.contains('on')!==on)b.classList.toggle('on',on);
      if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
    });
    var me=nav.querySelector('[data-k="profile"]'),av=avatar(),has=me.querySelector('.av');
    if(av&&(!has||has.getAttribute('data-src')!==av.outerHTML)){
      var c=av.cloneNode(true);c.setAttribute('data-src',av.outerHTML);
      if(has)me.replaceChild(c,has);else me.appendChild(c);
    }
    var chat=nav.querySelector('[data-k="messages"]'),n=msgUnread(),em=chat.querySelector('em');
    if(n){if(!em){em=document.createElement('em');chat.appendChild(em);}if(em.textContent!==n){em.textContent=n;chat.setAttribute('aria-label','Messages, '+n+' unread');}}
    else if(em){em.remove();chat.setAttribute('aria-label','Messages');}
  }
  function ensure(){
    var use=isStaffNav(),nav=q('#sd-bnav'),root=document.documentElement;
    if(root.classList.contains('sd-has-bnav')!==use)root.classList.toggle('sd-has-bnav',use);
    if(!use){if(nav)nav.remove();var s=q('#sd-sheet');if(s)s.remove();open=false;return;}
    if(!nav)document.body.appendChild(build());
    paint();
  }
  var queued=false;
  new MutationObserver(function(){if(!queued){queued=true;requestAnimationFrame(function(){queued=false;ensure();});}})
    .observe(document.documentElement,{childList:true,subtree:true,characterData:true});
  window.addEventListener('hashchange',function(){if(open)close();else paint();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&open)close();});
  ensure();
})();
